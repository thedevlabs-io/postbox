// ABOUTME: The send pipeline — build the request, send it, record a redacted history entry.
// ABOUTME: The one place a live secret exists in memory; everything stored here is the safe twin.

import * as vscode from "vscode";
import { buildPair } from "../core/request";
import { send } from "../core/send";
import { redactSecrets, secretValues } from "../core/vars";
import type { HistoryEntry, RequestDef } from "../core/types";
import type { Store } from "../storage/store";
import { reasonOf, showFailure } from "../ui/failure";
import { RequestPanel } from "../ui/requestPanel";

export async function runRequest(store: Store, request: RequestDef): Promise<void> {
  const panel = RequestPanel.get(request.id);
  const report = (message: string): void => {
    if (panel) {
      panel.fail(message);
    } else {
      void vscode.window.showErrorMessage(`Postbox: ${message}`);
    }
  };

  const space = store.space(request.spaceId);
  let scope;
  try {
    scope = await store.scopeFor(request.spaceId);
  } catch (err) {
    report(`Couldn't read variables from the keychain: ${reasonOf(err)}`);
    return;
  }

  let pair;
  try {
    pair = buildPair(request, scope);
  } catch {
    report("That URL isn't valid once variables are substituted.");
    return;
  }
  const { live, safe } = pair;

  panel?.pending();
  const config = vscode.workspace.getConfiguration();
  const timeoutMs = config.get<number>("postbox.request.timeoutMs", 30000);
  const keepBody = config.get<boolean>("postbox.history.storeResponseBodies", true);

  const entry: HistoryEntry = {
    id: store.newHistoryId(),
    at: Date.now(),
    requestId: request.id,
    spaceName: space?.name ?? "",
    // The name in a tab can be old.
    name: store.request(request.id)?.name ?? request.name,
    method: request.method,
    url: safe.url,
    requestHeaders: safe.headers,
    requestBody: safe.body ?? "",
  };

  try {
    const response = await send(live, timeoutMs);
    // The panel shows the real response; only the stored copy is scrubbed, since
    // a response can echo back a secret we sent.
    panel?.respond(response, live.missing);
    const secrets = secretValues(scope);
    const scrub = (text: string): string => redactSecrets(text, secrets);
    entry.response = {
      ...response,
      headers: response.headers.map(([k, v]) => [k, scrub(v)] as [string, string]),
      body: keepBody ? scrub(response.body) : "",
      bodyTruncated: response.bodyTruncated || !keepBody,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === "AbortError"
          ? `No response within ${timeoutMs} ms.`
          : err.message
        : "Request failed.";
    report(message);
    entry.error = message;
  }
  await store
    .addHistory(entry)
    .catch((err: unknown) => showFailure("couldn't add this call to the history.", err));
}
