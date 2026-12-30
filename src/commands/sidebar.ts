// ABOUTME: What a row or a button of the sidebar does. The commands of the palette use the same functions.
// ABOUTME: A row names a collection, a request or a call by its id, and it can be gone by now.

import type { Store } from "../storage/store";
import { HistoryView } from "../ui/historyView";
import type { SidebarAction } from "../ui/messages";
import { RequestPanel } from "../ui/requestPanel";
import { showFailure } from "../ui/failure";
import { clearHistory, runAgain } from "./history";
import { exportSpaces, importSpaces } from "./portability";
import { openRequest } from "./requestTabs";
import { createRequest, createSpace, deleteRequest, deleteSpace, pickSpace, renameNode } from "./spaces";
import { openVariables } from "./variables";

export async function newRequest(store: Store, spaceId?: string): Promise<void> {
  const target = spaceId ?? (await pickSpace(store));
  if (target) {
    openRequest(store, await createRequest(store, target));
  }
}

export async function editVariables(store: Store, spaceId?: string): Promise<void> {
  const target = spaceId ?? (await pickSpace(store));
  if (target) {
    await openVariables(store, target);
  }
}

/** A collection or a request. */
export async function deleteNode(store: Store, id: string): Promise<void> {
  if (store.space(id)) {
    const requests = store.requestsIn(id);
    if (await deleteSpace(store, id)) {
      requests.forEach((request) => RequestPanel.close(request.id));
    }
  } else if (store.request(id) && (await deleteRequest(store, id))) {
    RequestPanel.close(id);
  }
}

export function openCall(store: Store, id: string): void {
  const entry = store.historyEntries.find((one) => one.id === id);
  if (entry) {
    // The entry itself: it can be gone from the history while its tab is still open.
    const again = (): Promise<void> => runAgain(store, entry, (requestId) => openRequest(store, requestId));
    HistoryView.show(entry, () => void again().catch((err: unknown) => showFailure("couldn't run the call again.", err)));
  }
}

/** Without an id it is the last call. */
export async function runCall(store: Store, id?: string): Promise<void> {
  const entry = id ? store.historyEntries.find((one) => one.id === id) : store.historyEntries[0];
  if (entry) {
    await runAgain(store, entry, (requestId) => openRequest(store, requestId));
  }
}

/** What is done with a collection. Without an id it asks for one, or takes all of them. */
const FOR_COLLECTIONS: SidebarAction[] = ["newRequest", "export", "variables"];

export async function runSidebarAction(store: Store, action: SidebarAction, id?: string): Promise<void> {
  if (id !== undefined && FOR_COLLECTIONS.includes(action) && !store.space(id)) {
    return;
  }
  switch (action) {
    case "newRequest":
      return newRequest(store, id);
    case "newCollection":
      return void (await createSpace(store));
    case "import":
      return importSpaces(store);
    case "clearHistory":
      return clearHistory(store);
    case "export":
      return exportSpaces(store, id);
    case "variables":
      return editVariables(store, id);
    case "runAgain":
      return runCall(store, id);
  }
  if (id === undefined) {
    return;
  }
  switch (action) {
    case "openRequest":
      return openRequest(store, id);
    case "rename":
      return renameNode(store, id);
    case "duplicate": {
      if (store.space(id)) {
        return store.duplicateSpace(id);
      }
      const copy = await store.duplicateRequest(id);
      return copy && openRequest(store, copy.id);
    }
    case "delete":
      return deleteNode(store, id);
    case "openCall":
      return openCall(store, id);
    case "deleteCall":
      return store.deleteHistory(id);
  }
}

/** Nothing waits for the sidebar, so a failure has to be told here. */
export function sidebarAction(store: Store): (action: SidebarAction, id?: string) => void {
  return (action, id) =>
    void runSidebarAction(store, action, id).catch((err: unknown) => showFailure("that didn't work.", err));
}
