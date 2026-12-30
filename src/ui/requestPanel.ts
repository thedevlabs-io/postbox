// ABOUTME: The request tab: lifecycle, message routing and the panel registry.
// ABOUTME: Markup is in requestPanelHtml.ts, and what runs in the page is in src/page/request.

import * as vscode from "vscode";
import type { Target } from "../core/codegen";
import type { Scrub } from "../core/redact";
import type { RequestDef, ResponseSummary, View } from "../core/types";
import type { Place, RequestPageMessage, ToRequestPage } from "./messages";
import { requestPanelHtml } from "./requestPanelHtml";
import { pageAssets, pageOptions } from "./webview";

export interface PanelCallbacks {
  /** The page has started. It starts again when the tab moves to a window of its own. */
  onReady(): void;
  /** The page changed the request. It is in `held`. */
  onChange(): void;
  onSend(request: RequestDef): void;
  onCancel(): void;
  onRename(name: string): void;
  onCodegen(request: RequestDef, target: Target): void;
  /** `scrub` is that of the last answer. */
  onCopyResponse(text: string, scrub: Scrub): void;
  onSaveResponse(answer: ReceivedAnswer): void;
  onEditVariables(spaceId: string): void;
  onView(view: View): void;
}

/** The last answer as it came, for a file. It stays in memory, and only while the tab is open. */
export interface ReceivedAnswer {
  bytes: Buffer;
  /** Writes {{name}} for each secret that the call was sent with. */
  scrub: Scrub;
  headers: [string, string][];
}

export class RequestPanel {
  private static readonly open = new Map<string, RequestPanel>();
  private static readonly activeChanged = new vscode.EventEmitter<string | undefined>();
  /** The id of the request in the tab that is in front, for the sidebar. */
  static readonly onDidChangeActive = RequestPanel.activeChanged.event;

  private answer: ReceivedAnswer | undefined;
  /** The last place that the page was told, so that it is told only changes. */
  private told = "";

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
    panel.onDidDispose(() => {
      RequestPanel.open.delete(request.id);
      RequestPanel.activeChanged.fire(RequestPanel.activeId);
    });
    panel.onDidChangeViewState(() => RequestPanel.activeChanged.fire(RequestPanel.activeId));

    panel.webview.html = requestPanelHtml(pageAssets(panel.webview, "request"));
    panel.webview.onDidReceiveMessage((raw: unknown) => {
      if (raw !== null && typeof raw === "object") {
        wrapper.receive(raw as RequestPageMessage, callbacks);
      }
    });
    RequestPanel.activeChanged.fire(request.id);
    return wrapper;
  }

  private receive(message: RequestPageMessage, callbacks: PanelCallbacks): void {
    switch (message.type) {
      case "ready":
        return callbacks.onReady();
      case "change":
        this.held = message.request;
        return callbacks.onChange();
      case "send":
        this.held = message.request;
        return callbacks.onSend(message.request);
      case "cancel":
        return callbacks.onCancel();
      case "rename":
        return callbacks.onRename(String(message.name));
      case "codegen":
        return callbacks.onCodegen(message.request, message.target);
      case "copyResponse":
        return this.answer && callbacks.onCopyResponse(String(message.text), this.answer.scrub);
      case "saveResponse":
        return this.answer && callbacks.onSaveResponse(this.answer);
      case "variables":
        return callbacks.onEditVariables(this.held.spaceId);
      case "view":
        return callbacks.onView({ beside: message.view.beside, wrap: message.view.wrap });
    }
  }

  static close(requestId: string): void {
    RequestPanel.open.get(requestId)?.panel.dispose();
  }

  static get(requestId: string): RequestPanel | undefined {
    return RequestPanel.open.get(requestId);
  }

  static get activeId(): string | undefined {
    return [...RequestPanel.open].find(([, { panel }]) => panel.active)?.[0];
  }

  static each(work: (panel: RequestPanel) => void): void {
    RequestPanel.open.forEach(work);
  }

  private post(message: ToRequestPage): void {
    void this.panel.webview.postMessage(message);
  }

  retitle(name: string): void {
    this.panel.title = name;
  }

  load(request: RequestDef, place: Place, view: View, timeoutMs: number): void {
    this.held = request;
    this.told = JSON.stringify(place);
    this.post({ type: "load", request, place, view, timeoutMs });
  }

  /** Where the request is, and what its variables stand for by now. */
  restate(place: Place): void {
    const text = JSON.stringify(place);
    if (text !== this.told) {
      this.told = text;
      this.post({ type: "place", place });
    }
  }

  saved(isSaved: boolean): void {
    this.post({ type: "saved", isSaved });
  }

  pending(): void {
    this.answer = undefined;
    this.post({ type: "pending" });
  }

  respond(response: ResponseSummary, missing: string[], file: Omit<ReceivedAnswer, "headers">): void {
    this.answer = { ...file, headers: response.headers };
    this.post({ type: "response", response, missing });
  }

  fail(message: string): void {
    this.answer = undefined;
    this.post({ type: "failed", message });
  }
}
