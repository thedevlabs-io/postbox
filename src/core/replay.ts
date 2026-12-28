// ABOUTME: Rebuilds a runnable request from a recorded call, for "Run again".
// ABOUTME: History holds the redacted copy, so {{placeholders}} survive and re-resolve on send.

import { emptyAuth, emptyBody, type HistoryEntry, type KeyValue, type RequestDef } from "./types";
import { rowText, splitUrl } from "./urlParams";
import { readablePlaceholders } from "./vars";

/** A recorded URL is percent-encoded, so its query is decoded back into rows. */
function splitRecorded(recorded: string): { url: string; params: KeyValue[] } {
  const { base } = splitUrl(recorded);
  const query = new URLSearchParams(recorded.slice(base.length + 1));
  const params = [...query].map(([key, value]) => ({
    key: rowText(key),
    value: rowText(value),
    enabled: true,
  }));
  return { url: readablePlaceholders(base), params };
}

/**
 * Auth headers are replayed as ordinary headers rather than reconstructed auth:
 * the recorded value already reads `Bearer {{token}}`, which resolves correctly
 * on the next send, and guessing the original auth kind would be lossy.
 */
export function requestFromHistory(entry: HistoryEntry): Omit<RequestDef, "id" | "spaceId"> {
  const { url, params } = splitRecorded(entry.url);
  const contentType = entry.requestHeaders.find(
    ([key]) => key.toLowerCase() === "content-type"
  )?.[1];
  const hasBody = entry.requestBody !== "";
  const isJson = contentType?.includes("json") ?? false;

  return {
    name: entry.name,
    method: entry.method,
    url,
    params,
    headers: entry.requestHeaders.map(([key, value]) => ({ key, value, enabled: true })),
    body: hasBody
      ? { ...emptyBody(), mode: isJson ? "json" : "text", text: entry.requestBody }
      : emptyBody(),
    auth: emptyAuth(),
  };
}
