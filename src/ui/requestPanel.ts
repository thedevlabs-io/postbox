// ABOUTME: The request tab: lifecycle, message routing and the panel registry.
// ABOUTME: Markup lives in requestPanelHtml.ts so this file stays about behaviour.

import * as vscode from "vscode";
import type { RequestDef, ResponseSummary } from "../core/types";
import { METHODS } from "../core/types";
import { requestPanelHtml } from "./requestPanelHtml";

export interface PanelCallbacks {
  onChange(request: RequestDef): void;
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
    readonly spaceId: string
  ) {}

  /** `variables` is names only — a value must never reach a webview. */
  static show(request: RequestDef, callbacks: PanelCallbacks, variables: string[]): RequestPanel {
    const existing = RequestPanel.open.get(request.id);
    if (existing) {
      existing.panel.reveal(existing.panel.viewColumn);
      existing.load(request, variables);
      return existing;
    }

    const panel = vscode.window.createWebviewPanel(
      "postbox.request",
      request.name,
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: true }
    );
    const wrapper = new RequestPanel(panel, request.spaceId);
    RequestPanel.open.set(request.id, wrapper);
    panel.onDidDispose(() => RequestPanel.open.delete(request.id));

    panel.webview.html = requestPanelHtml();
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
        wrapper.load(request, variables);
      } else if (msg.type === "change" && incoming) {
        callbacks.onChange(incoming);
      } else if (msg.type === "send" && incoming) {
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

  load(request: RequestDef, variables: string[]): void {
    this.panel.title = request.name;
    void this.panel.webview.postMessage({ type: "load", request, methods: METHODS, variables });
  }

  /** Push a fresh variable list after the user edits them, so the chips restate. */
  static updateVariables(spaceId: string, variables: string[]): void {
    for (const panel of RequestPanel.open.values()) {
      if (panel.spaceId === spaceId) {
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

  static isOpen(requestId: string): boolean {
    return RequestPanel.open.has(requestId);
  }

  static get(requestId: string): RequestPanel | undefined {
    return RequestPanel.open.get(requestId);
  }

}
