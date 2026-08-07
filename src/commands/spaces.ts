// ABOUTME: Space and request commands — create, rename, delete, and the first-run seed.
// ABOUTME: Each takes the store and returns what the caller needs to open next.

import * as vscode from "vscode";
import type { Store } from "../storage/store";
import { starterRequest, STARTER_SPACE, STARTER_VARIABLE } from "../core/seed";

export async function pickSpace(store: Store): Promise<string | undefined> {
  if (store.spaces.length === 0) {
    void vscode.window.showInformationMessage("Dispatch: create a space first.");
    return undefined;
  }
  if (store.spaces.length === 1) {
    return store.spaces[0].id;
  }
  const picked = await vscode.window.showQuickPick(
    store.spaces.map((s) => ({ label: s.name, id: s.id })),
    { title: "Which space?" }
  );
  return picked?.id;
}

export async function createSpace(store: Store): Promise<string | undefined> {
  const name = await vscode.window.showInputBox({
    title: "New space",
    prompt: "A group of requests that share variables — e.g. “thedevlabs API”",
  });
  if (!name?.trim()) {
    return undefined;
  }
  const space = await store.addSpace(name.trim());
  return space.id;
}

export async function createRequest(store: Store, spaceId: string): Promise<string | undefined> {
  const name = await vscode.window.showInputBox({
    title: "New request",
    prompt: "What does this call do?",
    value: "Untitled request",
  });
  if (!name?.trim()) {
    return undefined;
  }
  const request = await store.addRequest(spaceId, name.trim());
  return request.id;
}

export async function renameNode(store: Store, id: string): Promise<void> {
  const current = store.space(id)?.name ?? store.request(id)?.name ?? "";
  const name = await vscode.window.showInputBox({ title: "Rename", value: current });
  if (name?.trim()) {
    await store.rename(id, name.trim());
  }
}

export async function deleteSpace(store: Store, spaceId: string): Promise<boolean> {
  const count = store.requestsIn(spaceId).length;
  const confirm = await vscode.window.showWarningMessage(
    `Delete the space "${store.space(spaceId)?.name ?? ""}"?`,
    {
      modal: true,
      detail: `${count} request${count === 1 ? "" : "s"} will be deleted too. Secret values for this space are removed from the keychain.`,
    },
    "Delete"
  );
  if (confirm !== "Delete") {
    return false;
  }
  // Clearing the variables first is what removes the keychain entries.
  await store.setVariables(spaceId, []);
  await store.deleteSpace(spaceId);
  return true;
}

export async function deleteRequest(store: Store, requestId: string): Promise<boolean> {
  const confirm = await vscode.window.showWarningMessage(
    `Delete "${store.request(requestId)?.name ?? ""}"?`,
    { modal: true },
    "Delete"
  );
  if (confirm !== "Delete") {
    return false;
  }
  await store.deleteRequest(requestId);
  return true;
}

/**
 * First run only: a space with a working example, so the extension opens with
 * something you can press Send on.
 */
export async function seedIfEmpty(store: Store): Promise<void> {
  if (store.spaces.length > 0 || store.historyEntries.length > 0) {
    return;
  }
  const space = await store.addSpace(STARTER_SPACE);
  await store.setVariables(space.id, [STARTER_VARIABLE]);
  await store.addRequestFrom(space.id, starterRequest());
}
