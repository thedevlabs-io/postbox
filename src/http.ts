// ABOUTME: Turns a RequestDef plus a variable scope into a concrete HTTP call, and sends it.
// ABOUTME: buildRequest is pure so the wire format can be tested without a network.

import type { Auth, KeyValue, RequestDef, ResponseSummary } from "./types";
import { redactSecrets, secretValues, substitute, type Scope } from "./vars";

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

export function buildRequest(request: RequestDef, scope: Scope): BuiltRequest {
  const missing: string[] = [];
  const resolve = (text: string): string => {
    const result = substitute(text, scope);
    for (const key of result.missing) {
      if (!missing.includes(key)) {
        missing.push(key);
      }
    }
    return result.text;
  };

  const url = new URL(resolve(request.url).trim());
  for (const param of enabled(request.params)) {
    url.searchParams.append(resolve(param.key), resolve(param.value));
  }

  const headers: [string, string][] = enabled(request.headers).map((h) => [
    resolve(h.key),
    resolve(h.value),
  ]);
  headers.push(...authHeaders(request.auth, resolve));

  let body: string | undefined;
  const { mode } = request.body;
  if (mode === "json" || mode === "text") {
    body = resolve(request.body.text);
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

  return { method: request.method, url: url.toString(), headers, body, missing };
}

/** What we keep of a call once secrets have been written back as {{key}}. */
export function redactBuilt(built: BuiltRequest, scope: Scope): BuiltRequest {
  const secrets = secretValues(scope);
  if (secrets.length === 0) {
    return built;
  }
  const scrub = (text: string) => redactSecrets(text, secrets);
  return {
    ...built,
    url: scrub(built.url),
    headers: built.headers.map(([k, v]) => [scrub(k), scrub(v)] as [string, string]),
    body: built.body === undefined ? undefined : scrub(built.body),
  };
}

export const MAX_STORED_BODY = 512 * 1024;

/** `Headers.entries()` isn't in the DOM lib TypeScript ships for this target. */
function responseHeaders(headers: Headers): [string, string][] {
  const out: [string, string][] = [];
  headers.forEach((value, key) => out.push([key, value]));
  return out;
}

export async function send(
  built: BuiltRequest,
  timeoutMs: number,
  keepBody: boolean
): Promise<ResponseSummary> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(built.url, {
      method: built.method,
      headers: built.headers,
      body: built.body,
      signal: controller.signal,
      redirect: "follow",
    });
    const text = await response.text();
    const durationMs = Date.now() - started;
    const sizeBytes = Buffer.byteLength(text, "utf8");
    const tooBig = sizeBytes > MAX_STORED_BODY;
    return {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders(response.headers),
      body: !keepBody ? "" : tooBig ? text.slice(0, MAX_STORED_BODY) : text,
      bodyTruncated: !keepBody || tooBig,
      durationMs,
      sizeBytes,
    };
  } finally {
    clearTimeout(timer);
  }
}
