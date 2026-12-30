// ABOUTME: What the extension and its pages tell each other. Both sides import these types.
// ABOUTME: A secret value has no field in here, except in the Variables tab, which edits them.

import type { Target } from "../core/codegen";
import type { Method, RequestDef, ResponseSummary, Variable, View } from "../core/types";
import type { KnownVariable } from "../core/vars";

/** Where a request is, and what its variables stand for. */
export interface Place {
  collection: string;
  name: string;
  variables: KnownVariable[];
}

export type ToRequestPage =
  | { type: "load"; request: RequestDef; place: Place; view: View; timeoutMs: number }
  | { type: "place"; place: Place }
  | { type: "saved"; isSaved: boolean }
  | { type: "pending" }
  | { type: "response"; response: ResponseSummary; missing: string[] }
  | { type: "failed"; message: string };

export type RequestPageMessage =
  | { type: "ready" }
  | { type: "change"; request: RequestDef }
  | { type: "send"; request: RequestDef }
  | { type: "cancel" }
  | { type: "rename"; name: string }
  | { type: "codegen"; request: RequestDef; target: Target }
  | { type: "copyResponse"; text: string }
  | { type: "saveResponse" }
  | { type: "variables" }
  | { type: "view"; view: View };

export interface SidebarRequest {
  id: string;
  name: string;
  method: Method;
  /** As it was typed, with {{names}}. */
  url: string;
}

export interface SidebarCollection {
  id: string;
  name: string;
  requests: SidebarRequest[];
}

export interface SidebarCall {
  id: string;
  at: number;
  method: Method;
  name: string;
  /** From the history, so without a secret. */
  url: string;
  /** Missing when the call never got an answer. */
  status?: number;
}

export interface SidebarState {
  collections: SidebarCollection[];
  history: SidebarCall[];
  /** The request in the tab that is in front. */
  activeId?: string;
}

export type ToSidebarPage = { type: "state"; state: SidebarState };

/** What the sidebar can do, by itself or through a menu. commands/sidebar.ts does it. */
export type SidebarAction =
  | "openRequest"
  | "newRequest"
  | "newCollection"
  | "import"
  | "rename"
  | "duplicate"
  | "delete"
  | "export"
  | "variables"
  | "openCall"
  | "runAgain"
  | "deleteCall"
  | "clearHistory";

export type SidebarPageMessage = { type: "ready" } | { type: "do"; action: SidebarAction; id?: string };

export interface VariablesPageData {
  scopeId: string;
  scopes: { id: string; name: string }[];
  variables: Variable[];
}
