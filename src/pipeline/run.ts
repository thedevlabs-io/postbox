// ABOUTME: The send pipeline — build the request, send it, record a redacted history entry.
// ABOUTME: The one place a live secret exists in memory; everything stored here is the safe twin.

import * as vscode from "vscode";
import { buildPair, namesIn } from "../core/request";
import { blankSecrets } from "../core/vars";
import { failureOf, MAX_STORED_BODY, NOT_SENT, send, sendOptions } from "../core/send";
import { OVERLAP, redactor, type Scrub } from "../core/redact";
import type { HistoryEntry, RequestDef, ResponseSummary } from "../core/types";
import type { Store } from "../storage/store";
import { reasonOf, showFailure } from "../ui/failure";
import { RequestPanel } from "../ui/requestPanel";

/** A server can repeat a secret anywhere, so no text of its answer is left out here. */
function scrubbed(response: ResponseSummary, scrub: (text: string) => string): ResponseSummary {
  return JSON.parse(JSON.stringify(response), (_field, value: unknown) =>
    typeof value === "string" ? scrub(value) : value
  ) as ResponseSummary;
}

/** The first part of a long body for the history. */
function firstPart(bytes: Buffer, scrub: Scrub): string {
  // As a stream, it leaves out half a character at the end.
  const read = (end: number): string => new TextDecoder().decode(bytes.subarray(0, end), { stream: true });
  return scrub.start(read(MAX_STORED_BODY + OVERLAP), read(MAX_STORED_BODY).length).clean;
}

/** The calls that are on their way, by the id of their request. */
const running = new Map<string, Set<AbortController>>();

export function cancelRequest(requestId: string): void {
  running.get(requestId)?.forEach((call) => call.abort());
}

/** Takes the call off the list when it is over. */
function started(requestId: string): { call: AbortController; over: () => void } {
  const calls = running.get(requestId) ?? new Set();
  running.set(requestId, calls);
  const call = new AbortController();
  calls.add(call);
  return {
    call,
    over: () => {
      calls.delete(call);
      if (calls.size === 0) {
        running.delete(requestId);
      }
    },
  };
}

/** `ready` is what has to end before, such as a save. The call can be cancelled from now on. */
export async function runRequest(store: Store, request: RequestDef, ready?: Promise<void>): Promise<void> {
  const { call, over } = started(request.id);
  try {
    await ready;
    await run(store, request, call.signal);
  } finally {
    over();
  }
}

async function run(store: Store, request: RequestDef, cancelled: AbortSignal): Promise<void> {
  // The tab can be closed before the answer comes, and a closed tab throws.
  const openTab = (): RequestPanel | undefined => RequestPanel.get(request.id);
  const report = (message: string): void => {
    const panel = openTab();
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
    report(`Couldn't read the secret variables: ${reasonOf(err)}`);
    return;
  }

  // The secret storage can wait for a person, for example with a question for a password.
  if (cancelled.aborted) {
    report(NOT_SENT);
    return;
  }

  const blank = blankSecrets(namesIn(request), scope).map((name) => `{{${name}}}`);
  if (blank.length > 0) {
    report(
      `Not sent, because there is no value here for the secret ${blank.join(", ")}. Enter it again under Variables. ` +
        "A secret is kept in VS Code's secret storage, and does not come along to another computer or browser."
    );
    return;
  }

  let pair;
  try {
    pair = buildPair(request, scope);
  } catch {
    report("That URL isn't valid once variables are substituted.");
    return;
  }
  const { live, safe, secretAddress, credentials } = pair;

  openTab()?.pending();
  const config = vscode.workspace.getConfiguration();
  const options = sendOptions(
    request.settings,
    config.get<number>("postbox.request.timeoutMs", 30000),
    cancelled
  );
  const keepBody = config.get<boolean>("postbox.history.storeResponseBodies", true);

  const scrub = redactor(scope);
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
    const { summary: response, bytes } = await send(live, credentials, options);
    // The panel shows the real response; only the stored copy is scrubbed, since
    // a response can echo back a secret we sent.
    openTab()?.respond(response, live.missing, { bytes, scrub });
    const kept: ResponseSummary = {
      ...response,
      body: !keepBody ? "" : response.bodyTruncated ? firstPart(bytes, scrub) : response.body,
      bodyTruncated: response.bodyTruncated || !keepBody,
      // It names a host, which can tell a part of a secret address.
      notice: secretAddress ? undefined : response.notice,
    };
    entry.response = scrubbed(kept, scrub);
  } catch (err) {
    const failure = failureOf(err, options.timeoutMs, cancelled.aborted);
    // An error can quote a header with its value.
    const message = scrub(failure.message);
    report(message);
    entry.error = secretAddress ? failure.code : message;
  }
  await store
    .addHistory(entry)
    .catch((err: unknown) => showFailure("couldn't add this call to the history.", err));
}
