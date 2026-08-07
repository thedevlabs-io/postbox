// ABOUTME: Activation for Dispatch — wires the store, the sidebar trees and every command.
// ABOUTME: Behaviour lives in commands/ and pipeline/; this file only connects things.

import * as vscode from "vscode";
import { Store, GLOBAL_SCOPE } from "./storage/store";
import { SpaceNode, SpacesProvider, RequestNode } from "./ui/spacesTree";
import { HistoryNode, HistoryProvider } from "./ui/historyTree";
import { RequestPanel } from "./ui/requestPanel";
import { HistoryView } from "./ui/historyView";
import { VariablesPanel } from "./ui/variablesPanel";
import { runRequest } from "./pipeline/run";
import { copyAsCode, copyResponse } from "./commands/copy";
import { openVariables } from "./commands/variables";
import { exportSpaces, importSpaces } from "./commands/portability";
import { clearHistory, runAgain } from "./commands/history";
import {
  createRequest,
  createSpace,
  deleteRequest,
  deleteSpace,
  pickSpace,
  renameNode,
  seedIfEmpty,
} from "./commands/spaces";

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const store = new Store(context);
  await store.load();
  await seedIfEmpty(store);

  const spaces = new SpacesProvider(store);
  const history = new HistoryProvider(store);

  /** Names only — the webview highlights which variables resolve, never their values. */
  const variableNames = async (spaceId: string): Promise<string[]> => {
    const scope = await store.scopeFor(spaceId);
    return [...scope.space, ...scope.globals].map((v) => v.key);
  };

  const openRequest = (requestId: string): void => {
    const request = store.request(requestId);
    if (!request) {
      return;
    }
    void variableNames(request.spaceId).then((names) =>
      RequestPanel.show(request, {
        onChange: (updated) => void store.updateRequest(updated),
        onSend: (updated) => void runRequest(store, updated),
        onCodegen: (updated) => void copyAsCode(store, updated),
        onCopyResponse: (text) => void copyResponse(text),
        onEditVariables: (spaceId) => void openVariables(store, spaceId),
      }, names)
    );
  };

  const entryFor = (id: string) => store.historyEntries.find((e) => e.id === id);

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider("dispatch.spaces", spaces),
    vscode.window.registerTreeDataProvider("dispatch.history", history),

    vscode.commands.registerCommand("dispatch.openRequest", openRequest),

    vscode.commands.registerCommand("dispatch.openHistory", (arg: string | HistoryNode) => {
      const id = typeof arg === "string" ? arg : arg.entryId;
      const entry = entryFor(id);
      if (entry) {
        HistoryView.show(entry, (target) => void runAgain(store, target, openRequest));
      }
    }),

    vscode.commands.registerCommand("dispatch.runAgain", (node?: HistoryNode) => {
      const entry = node ? entryFor(node.entryId) : store.historyEntries[0];
      if (entry) {
        void runAgain(store, entry, openRequest);
      }
    }),

    vscode.commands.registerCommand("dispatch.newSpace", async () => {
      await createSpace(store);
    }),

    vscode.commands.registerCommand("dispatch.newRequest", async (node?: SpaceNode) => {
      const spaceId = node?.spaceId ?? (await pickSpace(store));
      if (!spaceId) {
        return;
      }
      const requestId = await createRequest(store, spaceId);
      if (requestId) {
        openRequest(requestId);
      }
    }),

    vscode.commands.registerCommand("dispatch.rename", async (node?: SpaceNode | RequestNode) => {
      const id = node instanceof SpaceNode ? node.spaceId : node?.requestId;
      if (id) {
        await renameNode(store, id);
      }
    }),

    vscode.commands.registerCommand("dispatch.delete", async (node?: SpaceNode | RequestNode) => {
      if (node instanceof SpaceNode) {
        for (const request of store.requestsIn(node.spaceId)) {
          RequestPanel.close(request.id);
        }
        await deleteSpace(store, node.spaceId);
      } else if (node instanceof RequestNode) {
        if (await deleteRequest(store, node.requestId)) {
          RequestPanel.close(node.requestId);
        }
      }
    }),

    vscode.commands.registerCommand("dispatch.editVariables", async (node?: SpaceNode) => {
      const spaceId = node?.spaceId ?? (await pickSpace(store));
      if (spaceId) {
        await openVariables(store, spaceId);
      }
    }),

    vscode.commands.registerCommand("dispatch.editGlobals", () =>
      openVariables(store, GLOBAL_SCOPE)
    ),

    vscode.commands.registerCommand("dispatch.clearHistory", () => clearHistory(store)),
    vscode.commands.registerCommand("dispatch.export", () => exportSpaces(store)),
    vscode.commands.registerCommand("dispatch.exportSpace", (node?: SpaceNode) =>
      exportSpaces(store, node?.spaceId)
    ),
    vscode.commands.registerCommand("dispatch.import", () => importSpaces(store)),
    vscode.commands.registerCommand("dispatch.refresh", () => store.load()),

    new vscode.Disposable(() => VariablesPanel.close())
  );
}

export function deactivate(): void {
  // Nothing to unwind — every disposable is registered on the extension context.
}
