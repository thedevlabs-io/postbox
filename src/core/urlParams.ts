// ABOUTME: Two-way conversion between a URL's query string and the params table.
// ABOUTME: Rows keep what was typed, so {{placeholders}} survive. Only `encodeOnce` writes what is sent.

import { withDescriptions } from "./bulkEdit";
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

function isEncoded(text: string): boolean {
  try {
    return decodeURIComponent(text) !== text;
  } catch {
    return false;
  }
}

/**
 * A row can hold text from a pasted address, such as "two%20words". What is encoded there
 * is sent as it is. Everything else is encoded, above all the values of variables.
 */
export function encodeOnce(text: string, resolve: (text: string) => string): string {
  const encode = (part: string): string =>
    new URLSearchParams([["", resolve(part)]]).toString().slice("=".length);
  return text
    .split(/((?:%[\da-f]{2})+)/i)
    .map((part) => (isEncoded(part) ? part : encode(part)))
    .join("");
}

/** A row that `encodeOnce` turns into this text again: "%20" as such has to be "%2520". */
export function rowText(text: string): string {
  return text.replace(/%(?=[\da-f]{2})/gi, "%25");
}

/**
 * Fold query rows parsed from the URL back into the table, keeping rows the URL
 * cannot represent — disabled ones, and rows still being typed — so editing the
 * URL never silently deletes them. `inUrl` are the rows that the URL had when `existing` was
 * all there was: one of them can be without a name, and it goes when the URL changes.
 */
export function mergeFromUrl(existing: KeyValue[], fromUrl: KeyValue[], inUrl: KeyValue[] = []): KeyValue[] {
  const nameless = inUrl.filter((row) => row.key.trim() === "").map((row) => row.value);
  const isKept = (row: KeyValue): boolean =>
    !row.enabled || (row.key.trim() === "" && !nameless.includes(row.value));
  const kept = existing.filter(isKept);
  const replaced = existing.filter((row) => !kept.includes(row));
  return [...withDescriptions(replaced, fromUrl), ...kept];
}
