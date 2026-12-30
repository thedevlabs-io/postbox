// ABOUTME: Performs a built request and summarises the response, or says why there is none.
// ABOUTME: The only module in core/ that touches the network.

import { MAX_REDIRECTS, type CallSettings, type ResponseSummary } from "./types";
import { isRedirect, nextCall } from "./redirect";
import type { BuiltRequest, Credentials } from "./request";

export const MAX_STORED_BODY = 512 * 1024;

/** `Headers.entries()` isn't in the DOM lib TypeScript ships for this target. */
function responseHeaders(headers: Headers): [string, string][] {
  const out: [string, string][] = [];
  headers.forEach((value, key) => out.push([key, value]));
  return out;
}

export const NOT_SENT = "You cancelled the call before it was sent.";
export const CANCELLED = "You cancelled the call. The server can have received it.";

export interface Failure {
  /** The reasons in full. They can name the host. */
  message: string;
  /** What is left without any part of the address, for example ECONNREFUSED. */
  code: string;
}

/** `fetch` reports every network failure as "fetch failed" and keeps the reason in its cause. */
export function failureOf(err: unknown, timeoutMs: number, isCancelled = false): Failure {
  if (isCancelled) {
    return { message: CANCELLED, code: CANCELLED };
  }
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

export interface SendOptions {
  timeoutMs: number;
  followRedirects: boolean;
  maxRedirects: number;
  /** Aborts when the user cancels the call. */
  cancelled: AbortSignal;
}

/** A whole number from `least` on, or the default. A file can hold anything. */
const wholeNumber = (value: unknown, least: number, otherwise: number): number =>
  typeof value === "number" && Number.isInteger(value) && value >= least ? value : otherwise;

/** The settings of a request over the defaults. `setTimeout` fires at once above its largest number. */
export function sendOptions(
  settings: CallSettings | undefined,
  timeoutMs: number,
  cancelled: AbortSignal
): SendOptions {
  return {
    timeoutMs: Math.min(wholeNumber(settings?.timeoutMs, 1, timeoutMs), 2 ** 31 - 1),
    followRedirects: settings?.followRedirects !== false,
    maxRedirects: wholeNumber(settings?.maxRedirects, 1, MAX_REDIRECTS),
    cancelled,
  };
}

export interface Received {
  summary: ResponseSummary;
  /** The whole body as it came, for a file. The summary has at most MAX_STORED_BODY of it. */
  bytes: Buffer;
}

interface Answer {
  response: Response;
  notice?: string;
}

/** What was left out once stays out, also when a later redirect leads back. */
async function follow(
  built: BuiltRequest,
  credentials: Credentials,
  { followRedirects, maxRedirects }: SendOptions,
  signal: AbortSignal
): Promise<Answer> {
  let call = built;
  let notice: string | undefined;
  for (let count = 0; count <= maxRedirects; count++) {
    const { url, method, headers, body } = call;
    const response = await fetch(url, { method, headers, body, signal, redirect: "manual" });
    const location = response.headers.get("location");
    if (!followRedirects || !isRedirect(response.status) || location === null) {
      return { response, notice };
    }
    await response.body?.cancel();
    const { request, leftOut } = nextCall(call, credentials, response.status, location);
    if (leftOut.length > 0) {
      notice = `The server redirected the call to ${new URL(request.url).origin}. Not sent there: ${leftOut.join(", ")}.`;
    }
    call = request;
  }
  throw new Error("redirect count exceeded");
}

export async function send(
  built: BuiltRequest,
  credentials: Credentials,
  options: SendOptions
): Promise<Received> {
  const controller = new AbortController();
  const abort = (): void => controller.abort();
  const timer = setTimeout(abort, options.timeoutMs);
  options.cancelled.addEventListener("abort", abort);
  const started = Date.now();
  try {
    const { response, notice } = await follow(built, credentials, options, controller.signal);
    const bytes = Buffer.from(await response.arrayBuffer());
    const durationMs = Date.now() - started;
    const sizeBytes = bytes.length;
    const tooBig = sizeBytes > MAX_STORED_BODY;
    // Like `text()` of a response, this leaves out a byte order mark.
    const body = new TextDecoder().decode(bytes.subarray(0, MAX_STORED_BODY));
    const summary: ResponseSummary = {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders(response.headers),
      body,
      bodyTruncated: tooBig,
      durationMs,
      sizeBytes,
      notice,
    };
    return { summary, bytes };
  } finally {
    clearTimeout(timer);
    options.cancelled.removeEventListener("abort", abort);
  }
}
