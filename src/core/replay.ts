// ABOUTME: Rebuilds a runnable request from a recorded call, for "Run again".
// ABOUTME: History holds the redacted copy, so {{placeholders}} survive and re-resolve on send.

import {
  emptyAuth,
  emptyBody,
  type Auth,
  type HistoryEntry,
  type KeyValue,
  type RequestDef,
} from "./types";
import { rowText, splitUrl } from "./urlParams";
import { basicWithPlaceholder, readablePlaceholders } from "./vars";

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

function basicAuthIn(headers: [string, string][]): Auth {
  const basic = headers.map(basicWithPlaceholder).find((text) => text !== undefined);
  if (basic === undefined) {
    return emptyAuth();
  }
  const [username, ...password] = basic.split(":");
  return { ...emptyAuth(), kind: "basic", username, password: password.join(":") };
}

/**
 * Auth headers are replayed as ordinary headers rather than reconstructed auth:
 * the recorded value already reads `Bearer {{token}}`, which resolves correctly
 * on the next send, and guessing the original auth kind would be lossy. Only
 * Basic auth is reconstructed when base64 hides a placeholder from the next send.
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
    headers: entry.requestHeaders
      .filter((header) => !basicWithPlaceholder(header))
      .map(([key, value]) => ({ key, value, enabled: true })),
    body: hasBody
      ? { ...emptyBody(), mode: isJson ? "json" : "text", text: entry.requestBody }
      : emptyBody(),
    auth: basicAuthIn(entry.requestHeaders),
  };
}
