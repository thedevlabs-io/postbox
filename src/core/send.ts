// ABOUTME: Performs a built request and summarises the response, or says why there is none.
// ABOUTME: The only module in core/ that touches the network.

import type { ResponseSummary } from "./types";
import type { BuiltRequest } from "./request";

export const MAX_STORED_BODY = 512 * 1024;

/** `Headers.entries()` isn't in the DOM lib TypeScript ships for this target. */
function responseHeaders(headers: Headers): [string, string][] {
  const out: [string, string][] = [];
  headers.forEach((value, key) => out.push([key, value]));
  return out;
}

export interface Failure {
  /** The reasons in full. They can name the host. */
  message: string;
  /** What is left without any part of the address, for example ECONNREFUSED. */
  code: string;
}

/** `fetch` reports every network failure as "fetch failed" and keeps the reason in its cause. */
export function failureOf(err: unknown, timeoutMs: number): Failure {
  if (err instanceof Error && err.name === "AbortError") {
    const timedOut = `No response within ${timeoutMs} ms.`;
    return { message: timedOut, code: timedOut };
  }
  const cause = err instanceof Error && err.cause instanceof Error ? err.cause : err;
  // A name such as "localhost" has several addresses, and each of them fails for itself.
  const reasons: unknown[] = cause instanceof AggregateError ? cause.errors : [cause];
  return {
    message: reasons.map((r) => (r instanceof Error ? r.message.trim() : String(r))).join(", "),
    code: (cause as NodeJS.ErrnoException).code ?? "Request failed.",
  };
}

export async function send(built: BuiltRequest, timeoutMs: number): Promise<ResponseSummary> {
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
      body: tooBig ? Buffer.from(text, "utf8").subarray(0, MAX_STORED_BODY).toString("utf8") : text,
      bodyTruncated: tooBig,
      durationMs,
      sizeBytes,
    };
  } finally {
    clearTimeout(timer);
  }
}
