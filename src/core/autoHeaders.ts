// ABOUTME: The headers that a call gets without being typed, for the "hidden" part of the Headers table.
// ABOUTME: Names and harmless values only. What the Authorization tab makes is named, never written out.

import type { RequestDef } from "./types";

export interface AutoHeader {
  name: string;
  value: string;
  /** Where it comes from, in a few words. */
  why: string;
}

/** What `fetch` in VS Code adds to every call. test/autoHeaders.test.ts compares this with a real one. */
const ALWAYS: AutoHeader[] = [
  { name: "Host", value: "", why: "The host of the address" },
  { name: "Accept", value: "*/*", why: "Any kind of answer" },
  { name: "Accept-Language", value: "*", why: "Any language" },
  { name: "Sec-Fetch-Mode", value: "cors", why: "Sent with every call" },
  { name: "User-Agent", value: "node", why: "The program that calls" },
];

export function autoHeaders({ method, url, headers, body, auth }: RequestDef): AutoHeader[] {
  const typed = new Set(
    headers.filter((row) => row.enabled).map((row) => row.key.trim().toLowerCase())
  );
  const all: AutoHeader[] = [];
  const why = "Made from the Authorization tab";
  if (auth.kind === "apiKey" && auth.token.trim() !== "") {
    all.push({ name: auth.headerName.trim() || "X-API-Key", value: "", why });
  } else if (
    (auth.kind === "bearer" && auth.token.trim() !== "") ||
    (auth.kind === "basic" && auth.username + auth.password !== "")
  ) {
    all.push({ name: "Authorization", value: "", why });
  }
  const takesBody = method !== "GET" && method !== "HEAD";
  const type = { json: "application/json", form: "application/x-www-form-urlencoded", text: "text/plain;charset=UTF-8", none: "" }[
    body.mode
  ];
  if (takesBody && type) {
    all.push({ name: "Content-Type", value: type, why: "The kind of the body" });
  }
  // Without a body, only these say that it is empty.
  if (takesBody && (type || ["POST", "PUT", "PATCH"].includes(method))) {
    all.push({ name: "Content-Length", value: "", why: "The size of the body" });
  }
  all.push({ name: "Connection", value: method === "HEAD" ? "close" : "keep-alive", why: "Sent with every call" });
  // Over https there are more of them, and which ones depends on the version of VS Code.
  const encodings = /^\s*http:/i.test(url) ? "gzip, deflate" : "";
  all.push({ name: "Accept-Encoding", value: encodings, why: "The answer can be compressed" });
  // A header from the Authorization tab is sent beside a typed one. All others give way to it.
  return [...all, ...ALWAYS].filter((one) => one.why === why || !typed.has(one.name.toLowerCase()));
}
