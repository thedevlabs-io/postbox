// ABOUTME: Turns a RequestDef plus a variable scope into a concrete HTTP call.
// ABOUTME: Pure — no network here, so the exact wire format is unit-testable.

import type { Auth, KeyValue, RequestDef } from "./types";
import { jsonEscape, maskSecrets, readablePlaceholders, substitute, type Scope } from "./vars";

export interface BuiltRequest {
  method: string;
  url: string;
  headers: [string, string][];
  body?: string;
  /** Variables referenced anywhere in the request but never defined. */
  missing: string[];
}

function enabled(rows: KeyValue[]): KeyValue[] {
  return rows.filter((r) => r.enabled && r.key.trim() !== "");
}

function authHeaders(auth: Auth, resolve: (text: string) => string): [string, string][] {
  switch (auth.kind) {
    case "bearer": {
      const token = resolve(auth.token).trim();
      return token ? [["Authorization", `Bearer ${token}`]] : [];
    }
    case "basic": {
      const user = resolve(auth.username);
      const pass = resolve(auth.password);
      if (!user && !pass) {
        return [];
      }
      return [["Authorization", `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`]];
    }
    case "apiKey": {
      const value = resolve(auth.token).trim();
      const header = auth.headerName.trim() || "X-API-Key";
      return value ? [[header, value]] : [];
    }
    default:
      return [];
  }
}

type Query = [string, string][];

/** Throws when the address is no URL, so that nothing is sent somewhere unexpected. */
function encodedUrl(address: string, query: Query): string {
  const url = new URL(address);
  for (const [key, value] of query) {
    url.searchParams.append(key, value);
  }
  return url.toString();
}

/** The address as it is written, because "{{base}}/users" is no URL. */
function writtenUrl(address: string, query: Query): string {
  if (query.length === 0) {
    return address;
  }
  return `${address}${address.includes("?") ? "&" : "?"}${new URLSearchParams(query).toString()}`;
}

export function buildRequest(
  request: RequestDef,
  scope: Scope,
  toUrl: (address: string, query: Query) => string = encodedUrl
): BuiltRequest {
  const missing: string[] = [];
  const collect = (result: { text: string; missing: string[] }): string => {
    for (const key of result.missing) {
      if (!missing.includes(key)) {
        missing.push(key);
      }
    }
    return result.text;
  };
  const resolve = (text: string): string => collect(substitute(text, scope));

  const address = resolve(request.url).trim();
  const query = enabled(request.params).map(
    (param): [string, string] => [resolve(param.key), resolve(param.value)]
  );
  const url = toUrl(address, query);

  const headers: [string, string][] = enabled(request.headers).map((h) => [
    resolve(h.key),
    resolve(h.value),
  ]);
  headers.push(...authHeaders(request.auth, resolve));

  let body: string | undefined;
  const { mode } = request.body;
  // A GET/HEAD body is rejected by fetch outright, so never attach one.
  const bodyAllowed = request.method !== "GET" && request.method !== "HEAD";
  if (!bodyAllowed) {
    body = undefined;
  } else if (mode === "json" || mode === "text") {
    body =
      mode === "json"
        ? collect(substitute(request.body.text, scope, jsonEscape))
        : resolve(request.body.text);
    if (mode === "json" && !headers.some(([k]) => k.toLowerCase() === "content-type")) {
      headers.push(["Content-Type", "application/json"]);
    }
  } else if (mode === "form") {
    const form = new URLSearchParams();
    for (const row of enabled(request.body.form)) {
      form.append(resolve(row.key), resolve(row.value));
    }
    body = form.toString();
    if (!headers.some(([k]) => k.toLowerCase() === "content-type")) {
      headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
    }
  }

  return { method: request.method, url, headers, body, missing };
}

export interface RequestPair {
  /** The call actually sent. Never persisted, copied or rendered. */
  live: BuiltRequest;
  /** The same call built with secrets left as {{name}} — this is what may be stored. */
  safe: BuiltRequest;
  /** The address itself holds a secret, so an error that names the host must not be stored. */
  secretAddress: boolean;
}

/**
 * Build the request twice: once for real, once against a scope where secrets
 * resolve to their own name. Searching the finished bytes for a secret cannot
 * work — percent-encoding, form encoding and base64 all hide the raw value —
 * so the safe copy is constructed rather than derived.
 */
export function buildPair(request: RequestDef, scope: Scope): RequestPair {
  const masked = maskSecrets(scope);
  const secretAddress = substitute(request.url, scope).text !== substitute(request.url, masked).text;
  const safe = buildRequest(request, masked, secretAddress ? writtenUrl : encodedUrl);
  return {
    live: buildRequest(request, scope),
    safe: { ...safe, url: readablePlaceholders(safe.url) },
    secretAddress,
  };
}
