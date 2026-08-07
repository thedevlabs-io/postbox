// ABOUTME: History commands — clearing, and re-running a recorded call.
// ABOUTME: Replay prefers the original request so secrets re-resolve from the keychain.

import * as vscode from "vscode";
import { requestFromHistory } from "../core/replay";
import type { HistoryEntry } from "../core/types";
import type { Store } from "../storage/store";
import { runRequest } from "../pipeline/run";
import { pickSpace } from "./spaces";

export async function clearHistory(store: Store): Promise<void> {
  const confirm = await vscode.window.showWarningMessage(
    "Clear all recorded calls?",
    { modal: true, detail: "This cannot be undone." },
    "Clear"
  );
  if (confirm === "Clear") {
    await store.clearHistory();
  }
}

/**
 * Run a recorded call again. If the request it came from still exists we run
 * that, so `{{token}}` resolves from the keychain as it did originally. If it
 * was deleted, the stored copy is offered as a new request instead — it already
 * holds placeholders rather than values, so it is safe to recreate from.
 */
export async function runAgain(
  store: Store,
  entry: HistoryEntry,
  openRequest: (id: string) => void
): Promise<void> {
  const original = entry.requestId ? store.request(entry.requestId) : undefined;
  if (original) {
    openRequest(original.id);
    await runRequest(store, original);
    return;
  }

  const choice = await vscode.window.showWarningMessage(
    `The request behind "${entry.name}" no longer exists.`,
    { modal: true, detail: "Recreate it from this recorded call?" },
    "Recreate"
  );
  if (choice !== "Recreate") {
    return;
  }
  const spaceId = await pickSpace(store);
  if (!spaceId) {
    return;
  }
  const created = await store.addRequestFrom(spaceId, requestFromHistory(entry));
  openRequest(created.id);
  void vscode.window.showInformationMessage(
    "Dispatch: recreated from history. Check any {{variables}} before sending."
  );
}
