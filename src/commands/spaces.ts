// ABOUTME: Space and request commands: create, save, rename and delete.
// ABOUTME: Each takes the store and returns what the caller needs to open next.

import * as vscode from "vscode";
import type { Store } from "../storage/store";
import { nameAfterEdit, UNTITLED } from "../core/naming";
import type { RequestDef } from "../core/types";
import { RequestPanel } from "../ui/requestPanel";

export async function pickSpace(store: Store): Promise<string | undefined> {
  if (store.spaces.length === 0) {
    return createSpace(store);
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
    prompt: "One per project. Requests in a space share its variables.",
    placeHolder: "e.g. thedevlabs API",
  });
  if (!name?.trim()) {
    return undefined;
  }
  const space = await store.addSpace(name.trim());
  return space.id;
}

export async function createRequest(store: Store, spaceId: string): Promise<string> {
  const request = await store.addRequest(spaceId, UNTITLED);
  return request.id;
}

/** Save what the tab holds. The name comes from the store, because the tab never edits it. */
export function saveRequest(store: Store, request: RequestDef): Promise<void> {
  const saved = store.request(request.id);
  if (!saved) {
    return Promise.resolve();
  }
  request.name = nameAfterEdit(saved.name, saved.url, request.url);
  if (request.name !== saved.name) {
    RequestPanel.get(request.id)?.retitle(request.name);
  }
  return store.updateRequest(request);
}

export async function renameNode(store: Store, id: string): Promise<void> {
  const current = store.space(id)?.name ?? store.request(id)?.name ?? "";
  const name = await vscode.window.showInputBox({ title: "Rename", value: current });
  if (name?.trim()) {
    await store.rename(id, name.trim());
    RequestPanel.get(id)?.retitle(name.trim());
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
