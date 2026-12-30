// ABOUTME: Commands for spaces, which people see as collections, and for requests: create, save, rename and delete.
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
    { title: "Which collection?" }
  );
  return picked?.id;
}

export async function createSpace(store: Store): Promise<string | undefined> {
  const name = await vscode.window.showInputBox({
    title: "New collection",
    prompt: "One per project. Requests in a collection share its variables.",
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

/**
 * Save what a tab holds, except for the name. The tab never edits it, so its copy can
 * be old. `held` is asked when the save has its turn, so that one save takes along
 * every key that was typed until then.
 */
export async function saveRequest(
  store: Store,
  requestId: string,
  held: () => RequestDef
): Promise<void> {
  await store.updateRequest(requestId, (saved) => {
    const request = held();
    return { ...request, name: nameAfterEdit(saved.name, saved.url, request.url) };
  });
  const name = store.request(requestId)?.name;
  if (name !== undefined) {
    RequestPanel.get(requestId)?.retitle(name);
  }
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
    `Delete the collection "${store.space(spaceId)?.name ?? ""}"?`,
    {
      modal: true,
      detail: `${count} request${count === 1 ? "" : "s"} will be deleted too. Secret values for this collection are removed from the keychain.`,
    },
    "Delete"
  );
  if (confirm !== "Delete") {
    return false;
  }
  // Clearing the variables first is what removes the keychain entries.
  await store.setVariables(spaceId, () => []);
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
