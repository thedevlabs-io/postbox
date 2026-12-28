// ABOUTME: Opens the tab of a request, and keeps every open tab equal to what is saved.
// ABOUTME: A tab that holds an old version would save it over the newer one.

import { runRequest } from "../pipeline/run";
import { GLOBAL_SCOPE, type Store } from "../storage/store";
import { showFailure } from "../ui/failure";
import { RequestPanel } from "../ui/requestPanel";
import { copyAsCode, copyResponse } from "./copy";
import { saveRequest } from "./spaces";
import { openVariables, refreshPanels } from "./variables";

export function openRequest(store: Store, requestId: string): void {
  const request = store.request(requestId);
  if (!request) {
    return;
  }
  const save = (): Promise<void> =>
    saveRequest(store, requestId, () => tab.held).catch(
      (err: unknown) => void showFailure("couldn't save the request.", err)
    );
  const tab = RequestPanel.show(request, {
    onReady: () => tab.load(tab.held, store.variableNames(tab.held.spaceId)),
    onChange: () => void save(),
    // The history takes the name of the call from what is saved.
    onSend: (updated) => void save().then(() => runRequest(store, updated)),
    onCodegen: (updated) => void copyAsCode(store, updated),
    onCopyResponse: (text) => void copyResponse(text),
    onEditVariables: (spaceId) => void openVariables(store, spaceId),
  });
}

/** Another window changed or deleted these requests, or some variables. */
export function refreshTabs(store: Store, requestIds: string[]): void {
  for (const id of requestIds) {
    const request = store.request(id);
    if (request) {
      RequestPanel.get(id)?.load(request, store.variableNames(request.spaceId));
      RequestPanel.get(id)?.retitle(request.name);
    } else {
      RequestPanel.close(id);
    }
  }
  refreshPanels(store, GLOBAL_SCOPE);
}
