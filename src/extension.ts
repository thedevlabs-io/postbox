// ABOUTME: Activation for Postbox — wires the store, the sidebar trees and every command.
// ABOUTME: Behaviour lives in commands/ and pipeline/; this file only connects things.

import * as vscode from "vscode";
import { Store, GLOBAL_SCOPE } from "./storage/store";
import { SpaceNode, SpacesProvider, RequestNode } from "./ui/spacesTree";
import { HistoryNode, HistoryProvider } from "./ui/historyTree";
import { RequestPanel } from "./ui/requestPanel";
import { HistoryView } from "./ui/historyView";
import { VariablesPanel } from "./ui/variablesPanel";
import { showFailure } from "./ui/failure";
import { openRequest, refreshTabs } from "./commands/requestTabs";
import { openVariables, refreshVariables } from "./commands/variables";
import { exportSpaces, importSpaces } from "./commands/portability";
import { clearHistory, runAgain } from "./commands/history";
import {
  createRequest,
  createSpace,
  deleteRequest,
  deleteSpace,
  pickSpace,
  renameNode,
} from "./commands/spaces";
import { welcomeOnce } from "./commands/welcome";

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const store = new Store(context);
  const reportLoadFailure = (err: unknown): void =>
    void showFailure("couldn't load what you saved.", err);
  const load = async (): Promise<boolean> => {
    try {
      await store.load();
      return true;
    } catch (err) {
      reportLoadFailure(err);
      return false;
    }
  };
  const loaded = await load();

  const spaces = new SpacesProvider(store);
  const history = new HistoryProvider(store);

  const open = (requestId: string): void => openRequest(store, requestId);
  store.onDidChangeElsewhere((requestIds) => refreshTabs(store, requestIds));
  store.onDidChange(() => refreshVariables(store));

  const entryFor = (id: string) => store.historyEntries.find((e) => e.id === id);

  context.subscriptions.push(
    store.follow(reportLoadFailure),
    vscode.window.registerTreeDataProvider("postbox.spaces", spaces),
    vscode.window.registerTreeDataProvider("postbox.history", history),

    vscode.commands.registerCommand("postbox.openRequest", open),

    vscode.commands.registerCommand("postbox.openHistory", (arg: string | HistoryNode) => {
      const id = typeof arg === "string" ? arg : arg.entryId;
      const entry = entryFor(id);
      if (entry) {
        HistoryView.show(entry, (target) => void runAgain(store, target, open));
      }
    }),

    vscode.commands.registerCommand("postbox.runAgain", (node?: HistoryNode) => {
      const entry = node ? entryFor(node.entryId) : store.historyEntries[0];
      if (entry) {
        void runAgain(store, entry, open);
      }
    }),

    vscode.commands.registerCommand("postbox.newSpace", async () => {
      await createSpace(store);
    }),

    vscode.commands.registerCommand("postbox.newRequest", async (node?: SpaceNode) => {
      const spaceId = node?.spaceId ?? (await pickSpace(store));
      if (spaceId) {
        open(await createRequest(store, spaceId));
      }
    }),

    vscode.commands.registerCommand("postbox.rename", async (node?: SpaceNode | RequestNode) => {
      const id = node instanceof SpaceNode ? node.spaceId : node?.requestId;
      if (id) {
        await renameNode(store, id);
      }
    }),

    vscode.commands.registerCommand("postbox.delete", async (node?: SpaceNode | RequestNode) => {
      if (node instanceof SpaceNode) {
        const requests = store.requestsIn(node.spaceId);
        if (await deleteSpace(store, node.spaceId)) {
          requests.forEach((request) => RequestPanel.close(request.id));
        }
      } else if (node instanceof RequestNode) {
        if (await deleteRequest(store, node.requestId)) {
          RequestPanel.close(node.requestId);
        }
      }
    }),

    vscode.commands.registerCommand("postbox.editVariables", async (node?: SpaceNode) => {
      const spaceId = node?.spaceId ?? (await pickSpace(store));
      if (spaceId) {
        await openVariables(store, spaceId);
      }
    }),

    vscode.commands.registerCommand("postbox.editGlobals", () =>
      openVariables(store, GLOBAL_SCOPE)
    ),

    vscode.commands.registerCommand("postbox.clearHistory", () => clearHistory(store)),
    vscode.commands.registerCommand("postbox.export", () => exportSpaces(store)),
    vscode.commands.registerCommand("postbox.exportSpace", (node?: SpaceNode) =>
      exportSpaces(store, node?.spaceId)
    ),
    vscode.commands.registerCommand("postbox.import", () => importSpaces(store)),
    vscode.commands.registerCommand("postbox.refresh", load),

    new vscode.Disposable(() => VariablesPanel.close())
  );

  try {
    store.removeOldDrafts();
  } catch (err) {
    void showFailure("couldn't remove an old copy of what you saved.", err);
  }

  if (loaded) {
    // Not awaited: the sidebar must work while the welcome waits for an answer.
    void welcomeOnce(context, store, open).catch((err: unknown) =>
      showFailure("couldn't create your first space.", err)
    );
  }
}

export function deactivate(): void {
  // Nothing to unwind — every disposable is registered on the extension context.
}
