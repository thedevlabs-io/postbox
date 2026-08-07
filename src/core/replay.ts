// ABOUTME: Rebuilds a runnable request from a recorded call, for "Run again".
// ABOUTME: History holds the redacted copy, so {{placeholders}} survive and re-resolve on send.

import { emptyAuth, emptyBody, type HistoryEntry, type KeyValue, type RequestDef } from "./types";

function splitUrl(url: string): { url: string; params: KeyValue[] } {
  const mark = url.indexOf("?");
  if (mark < 0) {
    return { url, params: [] };
  }
  const params: KeyValue[] = [];
  for (const pair of url.slice(mark + 1).split("&")) {
    if (!pair) {
      continue;
    }
    const eq = pair.indexOf("=");
    const key = decodeURIComponent(eq < 0 ? pair : pair.slice(0, eq));
    const value = eq < 0 ? "" : decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, " "));
    params.push({ key, value, enabled: true });
  }
  return { url: url.slice(0, mark), params };
}

/**
 * Auth headers are replayed as ordinary headers rather than reconstructed auth:
 * the recorded value already reads `Bearer {{token}}`, which resolves correctly
 * on the next send, and guessing the original auth kind would be lossy.
 */
export function requestFromHistory(entry: HistoryEntry): Omit<RequestDef, "id" | "spaceId"> {
  const { url, params } = splitUrl(entry.url);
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
