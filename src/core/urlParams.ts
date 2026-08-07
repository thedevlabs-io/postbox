// ABOUTME: Two-way conversion between a URL's query string and the params table.
// ABOUTME: Deliberately does not percent-encode — {{placeholders}} must survive a round trip intact.

import type { KeyValue } from "./types";

export interface SplitUrl {
  /** Everything before the "?". */
  base: string;
  params: KeyValue[];
}

/**
 * Split a typed URL into its base and query rows. Values are taken literally:
 * encoding is the send pipeline's job, and encoding here would turn `{{id}}`
 * into `%7B%7Bid%7D%7D` in front of the user.
 */
export function splitUrl(url: string): SplitUrl {
  const mark = url.indexOf("?");
  if (mark < 0) {
    return { base: url, params: [] };
  }
  const base = url.slice(0, mark);
  const params: KeyValue[] = [];
  for (const pair of url.slice(mark + 1).split("&")) {
    if (pair === "") {
      continue;
    }
    const eq = pair.indexOf("=");
    params.push({
      key: eq < 0 ? pair : pair.slice(0, eq),
      value: eq < 0 ? "" : pair.slice(eq + 1),
      enabled: true,
    });
  }
  return { base, params };
}

/** Rebuild a URL from its base and the enabled rows. Unnamed rows are skipped. */
export function joinUrl(base: string, params: KeyValue[]): string {
  const query = params
    .filter((p) => p.enabled && p.key.trim() !== "")
    .map((p) => (p.value === "" ? p.key : `${p.key}=${p.value}`))
    .join("&");
  return query === "" ? base : `${base}?${query}`;
}

/**
 * Fold query rows parsed from the URL back into the table, keeping rows the URL
 * cannot represent — disabled ones, and rows still being typed — so editing the
 * URL never silently deletes them.
 */
export function mergeFromUrl(existing: KeyValue[], fromUrl: KeyValue[]): KeyValue[] {
  const kept = existing.filter((row) => !row.enabled || row.key.trim() === "");
  return [...fromUrl, ...kept];
}
