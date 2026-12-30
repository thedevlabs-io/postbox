// ABOUTME: The data model shared across Postbox — spaces, requests, variables and history.
// ABOUTME: Pure types plus small constructors; no vscode import so it stays unit-testable.

export const METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
] as const;

export type Method = (typeof METHODS)[number];

/** A row in the params/headers/form tables. Disabled rows are kept but not sent. */
export interface KeyValue {
  key: string;
  value: string;
  enabled: boolean;
  /** A note for people. It is never sent, and missing instead of empty. Since version 0.4.0. */
  description?: string;
}

export type BodyMode = "none" | "json" | "text" | "form";

export interface Body {
  mode: BodyMode;
  /** Used by the json and text modes. */
  text: string;
  form: KeyValue[];
}

export type AuthKind = "none" | "bearer" | "basic" | "apiKey";

export interface Auth {
  kind: AuthKind;
  token: string;
  username: string;
  password: string;
  /** Header the API key is sent in, e.g. "X-API-Key". */
  headerName: string;
}

/** How often a call follows a redirect when its settings don't say it: as many as `fetch` does. */
export const MAX_REDIRECTS = 20;

/** What a call does differently. A missing field stands for the default. Since version 0.4.0. */
export interface CallSettings {
  /** Without it, the setting `postbox.request.timeoutMs` counts. */
  timeoutMs?: number;
  followRedirects?: boolean;
  maxRedirects?: number;
}

export interface RequestDef {
  id: string;
  spaceId: string;
  name: string;
  method: Method;
  url: string;
  params: KeyValue[];
  headers: KeyValue[];
  body: Body;
  auth: Auth;
  /** Missing while everything has its default, so that older versions see the same file. */
  settings?: CallSettings;
}

/**
 * A variable available to requests. `secret` values never touch the workspace
 * file — they live in SecretStorage and are blank in anything we serialise.
 */
export interface Variable {
  key: string;
  value: string;
  secret: boolean;
}

export interface Space {
  id: string;
  name: string;
  variables: Variable[];
}

/** A short mark for the content of each thing in a workspace, by the id of the thing. */
export type Marks = Partial<Record<string, string>>;

export interface Workspace {
  version: 1;
  spaces: Space[];
  requests: RequestDef[];
  globals: Variable[];
  /** What this file holds. A window with version 0.2.0 carries it along, see olderVersion.ts. */
  marks?: Marks;
  /** What windows with version 0.2.0 were known to hold when this file was saved. */
  held?: Marks;
}

export interface ResponseSummary {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: string;
  /** True when the body was dropped or truncated rather than stored whole. */
  bodyTruncated: boolean;
  durationMs: number;
  sizeBytes: number;
  /** Something about the call that explains the answer, in a sentence. */
  notice?: string;
}

export interface HistoryEntry {
  id: string;
  at: number;
  requestId?: string;
  spaceName: string;
  name: string;
  method: Method;
  /** The URL as sent, with any secret variable values written back as {{key}}. */
  url: string;
  requestHeaders: [string, string][];
  requestBody: string;
  response?: ResponseSummary;
  /** Set instead of `response` when the call never completed. */
  error?: string;
}

/** How somebody likes to see answers. It counts for every request tab. */
export interface View {
  /** The answer is beside the request, and not under it. */
  beside: boolean;
  wrap: boolean;
}

export function emptyAuth(): Auth {
  return { kind: "none", token: "", username: "", password: "", headerName: "X-API-Key" };
}

export function emptyBody(): Body {
  return { mode: "none", text: "", form: [] };
}

export function emptyWorkspace(): Workspace {
  return { version: 1, spaces: [], requests: [], globals: [] };
}
