// ABOUTME: Opens the tab of a request, and keeps every open tab equal to what is saved.
// ABOUTME: A tab that holds an old version would save it over the newer one.

import * as vscode from "vscode";
import type { RequestDef } from "../core/types";
import { cancelRequest, runRequest } from "../pipeline/run";
import type { Store } from "../storage/store";
import { showFailure } from "../ui/failure";
import type { Place } from "../ui/messages";
import { RequestPanel } from "../ui/requestPanel";
import { copyAsCode, copyResponse } from "./copy";
import { saveResponse } from "./saveResponse";
import { saveRequest } from "./spaces";
import { openVariables } from "./variables";

function placeOf(store: Store, { id, spaceId, name }: RequestDef): Place {
  return {
    collection: store.space(spaceId)?.name ?? "",
    name: store.request(id)?.name ?? name,
    variables: store.variablesFor(spaceId),
  };
}

function load(store: Store, tab: RequestPanel, request: RequestDef): void {
  const timeoutMs = vscode.workspace.getConfiguration().get<number>("postbox.request.timeoutMs", 30000);
  tab.load(request, placeOf(store, request), store.view, timeoutMs);
}

export function openRequest(store: Store, requestId: string): void {
  const request = store.request(requestId);
  if (!request) {
    return;
  }
  const save = async (): Promise<void> => {
    try {
      await saveRequest(store, requestId, () => tab.held);
      RequestPanel.get(requestId)?.saved(true);
    } catch (err) {
      RequestPanel.get(requestId)?.saved(false);
      void showFailure("couldn't save the request.", err);
    }
  };
  const rename = async (name: string): Promise<void> => {
    if (name.trim() !== "") {
      await store.rename(requestId, name.trim());
      RequestPanel.get(requestId)?.retitle(name.trim());
    }
  };
  const tab = RequestPanel.show(request, {
    onReady: () => load(store, tab, tab.held),
    onChange: () => void save(),
    // The history takes the name of the call from what is saved.
    onSend: (updated) => void runRequest(store, updated, save()),
    onCancel: () => cancelRequest(requestId),
    onRename: (name) =>
      void rename(name).catch((err: unknown) => showFailure("couldn't rename the request.", err)),
    onCodegen: (updated, target) => void copyAsCode(store, updated, target),
    onCopyResponse: (text, scrub) => void copyResponse(text, scrub),
    onSaveResponse: (answer) =>
      void saveResponse(answer).catch((err: unknown) => showFailure("couldn't save the file.", err)),
    onEditVariables: (spaceId) => void openVariables(store, spaceId),
    onView: (view) => void store.setView(view),
  });
}

/** Another window changed or deleted these requests. */
export function refreshTabs(store: Store, requestIds: string[]): void {
  for (const id of requestIds) {
    const request = store.request(id);
    const tab = RequestPanel.get(id);
    if (!request) {
      RequestPanel.close(id);
    } else if (tab) {
      load(store, tab, request);
      tab.retitle(request.name);
    }
  }
}

/** Something was saved: a name, or a variable, in this window or in another one. */
export function restateTabs(store: Store): void {
  RequestPanel.each((tab) => tab.restate(placeOf(store, tab.held)));
}
