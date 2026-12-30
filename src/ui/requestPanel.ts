// ABOUTME: The request tab: lifecycle, message routing and the panel registry.
// ABOUTME: Markup lives in requestPanelHtml.ts so this file stays about behaviour.

import * as vscode from "vscode";
import type { RequestDef, ResponseSummary } from "../core/types";
import { METHODS } from "../core/types";
import { requestPanelHtml } from "./requestPanelHtml";
import { pageAssets, pageOptions } from "./webview";

export interface PanelCallbacks {
  /** The page has started. It starts again when the tab moves to a window of its own. */
  onReady(): void;
  /** The page changed the request. It is in `held`. */
  onChange(): void;
  onSend(request: RequestDef): void;
  /** The target is chosen after the click, in a quick pick. */
  onCodegen(request: RequestDef): void;
  onCopyResponse(text: string): void;
  onEditVariables(spaceId: string): void;
}

export class RequestPanel {
  private static readonly open = new Map<string, RequestPanel>();

  private constructor(
    private readonly panel: vscode.WebviewPanel,
    /** What the page holds: the request that it was given, or the one that it sent last. */
    public held: RequestDef
  ) {}

  static show(request: RequestDef, callbacks: PanelCallbacks): RequestPanel {
    const existing = RequestPanel.open.get(request.id);
    if (existing) {
      existing.panel.reveal(existing.panel.viewColumn);
      return existing;
    }

    const panel = vscode.window.createWebviewPanel(
      "postbox.request",
      request.name,
      vscode.ViewColumn.Active,
      { ...pageOptions(), retainContextWhenHidden: true }
    );
    const wrapper = new RequestPanel(panel, request);
    RequestPanel.open.set(request.id, wrapper);
    panel.onDidDispose(() => RequestPanel.open.delete(request.id));

    panel.webview.html = requestPanelHtml(pageAssets(panel.webview));
    panel.webview.onDidReceiveMessage((raw: unknown) => {
      if (raw === null || typeof raw !== "object") {
        return;
      }
      const msg = raw as {
        type?: unknown;
        request?: unknown;
        spaceId?: unknown;
        text?: unknown;
      };
      const incoming = msg.request as RequestDef | undefined;
      if (msg.type === "ready") {
        callbacks.onReady();
      } else if (msg.type === "change" && incoming) {
        wrapper.held = incoming;
        callbacks.onChange();
      } else if (msg.type === "send" && incoming) {
        wrapper.held = incoming;
        callbacks.onSend(incoming);
      } else if (msg.type === "codegen" && incoming) {
        callbacks.onCodegen(incoming);
      } else if (msg.type === "copyResponse") {
        callbacks.onCopyResponse(String(msg.text));
      } else if (msg.type === "variables") {
        callbacks.onEditVariables(String(msg.spaceId));
      }
    });
    return wrapper;
  }

  static close(requestId: string): void {
    RequestPanel.open.get(requestId)?.panel.dispose();
  }

  retitle(name: string): void {
    this.panel.title = name;
  }

  /** `variables` is names only — a value must never reach a webview. */
  load(request: RequestDef, variables: string[]): void {
    this.held = request;
    void this.panel.webview.postMessage({ type: "load", request, methods: METHODS, variables });
  }

  /** Push a fresh variable list after the user edits them, so the chips restate. */
  static updateVariables(spaceId: string, variables: string[]): void {
    for (const panel of RequestPanel.open.values()) {
      if (panel.held.spaceId === spaceId) {
        void panel.panel.webview.postMessage({ type: "variables", variables });
      }
    }
  }

  pending(): void {
    void this.panel.webview.postMessage({ type: "pending" });
  }

  respond(response: ResponseSummary, missing: string[]): void {
    void this.panel.webview.postMessage({ type: "response", response, missing });
  }

  fail(message: string): void {
    void this.panel.webview.postMessage({ type: "failed", message });
  }

  static get(requestId: string): RequestPanel | undefined {
    return RequestPanel.open.get(requestId);
  }
}
