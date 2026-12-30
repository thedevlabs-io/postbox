// ABOUTME: The sidebar: collections with their requests, and the history, in one webview view.
// ABOUTME: It shows names, methods, addresses and states. No value of a variable gets here.

import * as vscode from "vscode";
import type { Store } from "../storage/store";
import type { SidebarAction, SidebarPageMessage, SidebarState, ToSidebarPage } from "./messages";
import { RequestPanel } from "./requestPanel";
import { sidebarHtml } from "./sidebarHtml";
import { pageAssets, pageOptions } from "./webview";

export class SidebarView implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  /** What the page shows. Every key in a request tab saves, and most change nothing here. */
  private told = "";

  constructor(
    private readonly store: Store,
    private readonly run: (action: SidebarAction, id: string | undefined) => void
  ) {
    store.onDidChange(() => this.tell());
    RequestPanel.onDidChangeActive(() => this.tell());
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.told = "";
    view.onDidDispose(() => (this.view = undefined));
    view.webview.options = pageOptions();
    view.webview.onDidReceiveMessage((raw: unknown) => {
      const message = raw as SidebarPageMessage;
      if (message?.type === "ready") {
        this.told = "";
        this.tell();
      } else if (message?.type === "do") {
        this.run(message.action, message.id);
      }
    });
    view.webview.html = sidebarHtml(pageAssets(view.webview, "sidebar"));
  }

  private get state(): SidebarState {
    return {
      collections: this.store.spaces.map(({ id, name }) => ({
        id,
        name,
        requests: this.store
          .requestsIn(id)
          .map((request) => ({ id: request.id, name: request.name, method: request.method, url: request.url })),
      })),
      history: this.store.historyEntries.map(({ id, at, method, name, url, response }) => ({
        id,
        at,
        method,
        name,
        url,
        ...(response ? { status: response.status } : {}),
      })),
      activeId: RequestPanel.activeId,
    };
  }

  private tell(): void {
    if (!this.view) {
      return;
    }
    const message: ToSidebarPage = { type: "state", state: this.state };
    const text = JSON.stringify(message);
    if (text !== this.told) {
      this.told = text;
      void this.view.webview.postMessage(message);
    }
  }
}
