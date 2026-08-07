// ABOUTME: Performs a built request and summarises the response.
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
