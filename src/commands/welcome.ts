// ABOUTME: The first-run welcome: says what a space and a request are, and offers to create both.
// ABOUTME: Shown once per install, and never to someone who already has spaces or history.

import * as vscode from "vscode";
import type { Store } from "../storage/store";
import { createRequest, createSpace } from "./spaces";

const WELCOMED = "postbox.welcomed";
const CREATE_SPACE = "Create a collection";

export async function welcomeOnce(
  context: vscode.ExtensionContext,
  store: Store,
  openRequest: (id: string) => void
): Promise<void> {
  if (context.globalState.get(WELCOMED)) {
    return;
  }
  await context.globalState.update(WELCOMED, true);
  if (store.spaces.length > 0 || store.historyEntries.length > 0) {
    return;
  }
  const choice = await vscode.window.showInformationMessage(
    "Welcome to Postbox",
    {
      modal: true,
      detail: [
        "Two things to set up:",
        "",
        "1. A collection. One per project, like a folder: it groups requests and holds their variables.",
        "",
        "2. A request inside it. It opens straight away as Untitled and names itself from the URL path once you type one. Rename it any time from the sidebar.",
        "",
        "Secret variables stay in VS Code's secret storage, which is your OS keychain on a desktop. They never land in exports or history.",
      ].join("\n"),
    },
    CREATE_SPACE
  );
  if (choice !== CREATE_SPACE) {
    return;
  }
  const spaceId = await createSpace(store);
  if (spaceId) {
    openRequest(await createRequest(store, spaceId));
  }
}
