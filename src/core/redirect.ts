// ABOUTME: The next call when a server redirects one. `fetch` would take nearly every header along to another host.
// ABOUTME: Pure — send.ts performs the calls.

import type { BuiltRequest, Credentials } from "./request";

const REDIRECTS = [301, 302, 303, 307, 308];

export function isRedirect(status: number): boolean {
  return REDIRECTS.includes(status);
}

export interface NextCall {
  request: BuiltRequest;
  /** The names of what the new address does not get. Empty when it is the same host. */
  leftOut: string[];
}

/** Where a credential may go along: to the same host, also by the usual step from http to https. */
function isSameHost(from: URL, to: URL): boolean {
  const isUpgrade =
    from.protocol === "http:" &&
    to.protocol === "https:" &&
    from.hostname === to.hostname &&
    from.port === "" &&
    to.port === "";
  return from.origin === to.origin || isUpgrade;
}

/** `fetch` reads a header byte by byte, but servers also write addresses with letters such as "ü". */
const asWritten = (location: string): string => Buffer.from(location, "latin1").toString();

function withoutBody(request: BuiltRequest): BuiltRequest {
  const headers = request.headers.filter(([name]) => !/^content-/i.test(name));
  return { ...request, headers, body: undefined };
}

/** The rules of `fetch` for the method and the body, and our own for what holds a credential. */
export function nextCall(
  request: BuiltRequest,
  credentials: Credentials,
  status: number,
  location: string
): NextCall {
  const from = new URL(request.url);
  const to = new URL(asWritten(location), from);
  if (to.username || to.password) {
    throw new Error("The server redirected the call to an address with a password in it.");
  }
  const isPlainGet = request.method === "GET" || request.method === "HEAD";
  const becomesGet =
    (status === 303 && !isPlainGet) || (status < 303 && request.method === "POST");
  const next: BuiltRequest = {
    ...(becomesGet ? { ...withoutBody(request), method: "GET" } : request),
    url: to.toString(),
  };
  if (isSameHost(from, to)) {
    return { request: next, leftOut: [] };
  }
  const isCredential = ([name]: [string, string]): boolean =>
    credentials.headers.has(name.toLowerCase());
  const leftOut = next.headers.filter(isCredential).map(([name]) => name);
  const headers = next.headers.filter(
    (header) => !isCredential(header) && header[0].toLowerCase() !== "host"
  );
  const kept = { ...next, headers };
  if (kept.body === undefined || !credentials.body) {
    return { request: kept, leftOut };
  }
  return { request: withoutBody(kept), leftOut: [...leftOut, "the body"] };
}
