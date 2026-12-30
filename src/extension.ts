// ABOUTME: Activation for Postbox — wires the store, the sidebar and every command.
// ABOUTME: Behaviour lives in commands/ and pipeline/; this file only connects things.

import * as vscode from "vscode";
import { openRequest, refreshTabs, restateTabs } from "./commands/requestTabs";
import { runSidebarAction, sidebarAction } from "./commands/sidebar";
import { openVariables, refreshVariables } from "./commands/variables";
import { welcomeOnce } from "./commands/welcome";
import { GLOBAL_SCOPE, Store } from "./storage/store";
import { showFailure } from "./ui/failure";
import type { SidebarAction } from "./ui/messages";
import { SidebarView } from "./ui/sidebarView";
import { VariablesPanel } from "./ui/variablesPanel";

/** What VS Code gives a command from the menu of a row. The names are those in its `data-vscode-context`. */
interface SidebarRow {
  spaceId?: string;
  requestId?: string;
  entryId?: string;
}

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

  const open = (requestId: string): void => openRequest(store, requestId);
  store.onDidChangeElsewhere((requestIds) => refreshTabs(store, requestIds));
  store.onDidChange(() => {
    refreshVariables(store);
    restateTabs(store);
  });

  /** From the palette there is no row. */
  const command = (id: string, action: SidebarAction): vscode.Disposable =>
    vscode.commands.registerCommand(id, (row?: SidebarRow | string) =>
      runSidebarAction(store, action, typeof row === "string" ? row : (row?.entryId ?? row?.requestId ?? row?.spaceId))
    );

  context.subscriptions.push(
    store.follow(reportLoadFailure),
    vscode.window.registerWebviewViewProvider(
      "postbox.spaces",
      new SidebarView(store, sidebarAction(store))
    ),

    command("postbox.openRequest", "openRequest"),
    command("postbox.openHistory", "openCall"),
    command("postbox.runAgain", "runAgain"),
    command("postbox.newSpace", "newCollection"),
    command("postbox.newRequest", "newRequest"),
    command("postbox.rename", "rename"),
    command("postbox.duplicate", "duplicate"),
    command("postbox.delete", "delete"),
    command("postbox.deleteCall", "deleteCall"),
    command("postbox.editVariables", "variables"),
    command("postbox.clearHistory", "clearHistory"),
    command("postbox.export", "export"),
    command("postbox.exportSpace", "export"),
    command("postbox.import", "import"),

    vscode.commands.registerCommand("postbox.editGlobals", () => openVariables(store, GLOBAL_SCOPE)),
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
      showFailure("couldn't create your first collection.", err)
    );
  }
}

export function deactivate(): void {
  // Nothing to unwind — every disposable is registered on the extension context.
}
