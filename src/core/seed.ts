// ABOUTME: The starter space and request created on first run, so the extension opens with
// ABOUTME: something runnable rather than an empty tree. Pure — the store does the writing.

import { emptyAuth, emptyBody, type RequestDef } from "./types";

export const STARTER_SPACE = "My API";
export const STARTER_VARIABLE = { key: "base", value: "https://httpbin.org", secret: false };

/**
 * A request that works the moment it's opened: httpbin echoes what it receives,
 * so Send produces a real response without any setup.
 */
export function starterRequest(): Omit<RequestDef, "id" | "spaceId"> {
  return {
    name: "Example — GET",
    method: "GET",
    url: "{{base}}/get",
    params: [{ key: "hello", value: "dispatch", enabled: true }],
    headers: [],
    body: emptyBody(),
    auth: emptyAuth(),
  };
}
