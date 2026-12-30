// ABOUTME: Turns a RequestDef plus a variable scope into a concrete HTTP call.
// ABOUTME: Pure — no network here, so the exact wire format is unit-testable.

import type { Auth, KeyValue, RequestDef } from "./types";
import { holds } from "./redact";
import { encodeOnce } from "./urlParams";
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
      const header = resolve(auth.headerName).trim() || "X-API-Key";
      return value ? [[header, value]] : [];
    }
    default:
      return [];
  }
}

/** Throws when the address is no URL, so that nothing is sent somewhere unexpected. */
function encodedUrl(address: string, query: string): string {
  const url = new URL(address);
  url.search = [url.search, query].filter(Boolean).join("&");
  return url.toString();
}

/** The address as it is written, because "{{base}}/users" is no URL. */
function writtenUrl(address: string, query: string): string {
  if (query === "") {
    return address;
  }
  return `${address}${address.includes("?") ? "&" : "?"}${query}`;
}

export function buildRequest(
  request: RequestDef,
  scope: Scope,
  toUrl: (address: string, query: string) => string = encodedUrl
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
  const query = enabled(request.params)
    .map(({ key, value }) => `${encodeOnce(key, resolve)}=${encodeOnce(value, resolve)}`)
    .join("&");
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

/** What another host must not get when a server redirects the call. */
export interface Credentials {
  /** Names of headers, in small letters. */
  headers: Set<string>;
  body: boolean;
}

/** Whatever stands in such a header. The names differ from one API to the next. */
const CREDENTIAL_NAME = /auth|cookie|credential|token|secret|session|passw|key|signature/i;

function credentialsIn(request: RequestDef, scope: Scope, live: BuiltRequest, safe: BuiltRequest): Credentials {
  const resolve = (text: string): string => substitute(text, scope).text;
  const { kind, token, password } = request.auth;
  const typed = { none: "", bearer: token, apiKey: token, basic: password }[kind];
  // The safe twin differs exactly where a secret stands, in whatever encoding.
  const isCredential = (text: string, twin: string | undefined): boolean =>
    text !== twin || holds(text, resolve(typed));

  const rows = live.headers
    .slice(0, enabled(request.headers).length)
    .filter(([name, value], i) => {
      const [safeName, safeValue] = safe.headers[i];
      return CREDENTIAL_NAME.test(name) || isCredential(name, safeName) || isCredential(value, safeValue);
    });
  const names = [...rows, ...authHeaders(request.auth, resolve)].map(([name]) => name.toLowerCase());
  return {
    headers: new Set(names),
    body: live.body !== undefined && isCredential(live.body, safe.body),
  };
}

/** Every variable that this call uses. What is turned off is not in it. */
export function namesIn(request: RequestDef): string[] {
  return buildRequest(request, { space: [], globals: [] }, writtenUrl).missing;
}

export interface RequestPair {
  /** The call actually sent. Never persisted, copied or rendered. */
  live: BuiltRequest;
  /** The same call built with secrets left as {{name}} — this is what may be stored. */
  safe: BuiltRequest;
  /** The address itself holds a secret, so an error that names the host must not be stored. */
  secretAddress: boolean;
  credentials: Credentials;
}

/** The copy for everything that is stored, copied or shown. No secret needs a value for it. */
export function safeRequest(request: RequestDef, scope: Scope): Pick<RequestPair, "safe" | "secretAddress"> {
  const masked = maskSecrets(scope);
  const secretAddress = substitute(request.url, scope).text !== substitute(request.url, masked).text;
  const safe = buildRequest(request, masked, secretAddress ? writtenUrl : encodedUrl);
  return { safe: { ...safe, url: readablePlaceholders(safe.url) }, secretAddress };
}

/**
 * Build the request twice: once for real, once against a scope where secrets
 * resolve to their own name. Searching the finished bytes for a secret cannot
 * work — percent-encoding, form encoding and base64 all hide the raw value —
 * so the safe copy is constructed rather than derived.
 */
export function buildPair(request: RequestDef, scope: Scope): RequestPair {
  const live = buildRequest(request, scope);
  const { safe, secretAddress } = safeRequest(request, scope);
  return { live, safe, secretAddress, credentials: credentialsIn(request, scope, live, safe) };
}
