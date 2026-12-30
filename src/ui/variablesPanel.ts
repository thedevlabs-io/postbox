// ABOUTME: The Variables tab — a real editor for a scope's variables, with a scope switcher.
// ABOUTME: A single reused panel; it asks the store for values and hands edits straight back.

import * as vscode from "vscode";
import type { Variable } from "../core/types";
import { showFailure } from "./failure";
import { variablesPanelHtml } from "./variablesPanelHtml";
import { pageAssets, pageOptions } from "./webview";

export interface VariablesHost {
  /** Global first, then every space, for the switcher. */
  scopes(): { id: string; name: string }[];
  load(scopeId: string): Promise<Variable[]>;
  /** `loaded` is what the tab was given, so that only the edits are saved. */
  save(scopeId: string, loaded: Variable[], edited: Variable[]): Promise<void>;
}

export class VariablesPanel {
  private static panel: vscode.WebviewPanel | undefined;
  private static scopeId = "";
  private static refreshes = 0;

  static async show(host: VariablesHost, scopeId: string): Promise<void> {
    const open = VariablesPanel.panel;
    if (open) {
      if (scopeId !== VariablesPanel.scopeId) {
        // The page saves what was typed before it asks for the other scope.
        const message = { type: "leave", scopeId: VariablesPanel.scopeId, to: scopeId };
        void open.webview.postMessage(message);
      }
      open.reveal(open.viewColumn);
      return;
    }
    await VariablesPanel.fill(host, scopeId);
  }

  private static async fill(host: VariablesHost, scopeId: string): Promise<void> {
    if (!VariablesPanel.panel) {
      const panel = vscode.window.createWebviewPanel(
        "postbox.variables",
        "Variables",
        vscode.ViewColumn.Active,
        { ...pageOptions(), retainContextWhenHidden: true }
      );
      VariablesPanel.panel = panel;
      panel.onDidDispose(() => (VariablesPanel.panel = undefined));
      panel.webview.onDidReceiveMessage((raw: unknown) => {
        if (raw === null || typeof raw !== "object") {
          return;
        }
        const msg = raw as { type?: unknown; scopeId?: unknown; loaded?: unknown; variables?: unknown };
        if (msg.type === "save" && Array.isArray(msg.loaded) && Array.isArray(msg.variables)) {
          const { scopeId } = msg;
          host.save(String(scopeId), msg.loaded as Variable[], msg.variables as Variable[]).then(
            () => void vscode.window.setStatusBarMessage("Postbox: variables saved", 2000),
            (err: unknown) => {
              // The tab can be closed by now, and a closed tab throws.
              if (VariablesPanel.panel === panel) {
                void panel.webview.postMessage({ type: "unsaved", scopeId });
              }
              void showFailure("couldn't save the variables.", err);
            }
          );
        } else if (msg.type === "switch") {
          void VariablesPanel.fill(host, String(msg.scopeId));
        } else if (msg.type === "ready") {
          // The page starts again, with what it held at first, when the tab moves to a window of its own.
          VariablesPanel.refresh(host);
        }
      });
    }

    const panel = VariablesPanel.panel;
    const scopes = host.scopes();
    const active = scopes.some((s) => s.id === scopeId) ? scopeId : scopes[0].id;
    VariablesPanel.scopeId = active;
    panel.title = `Variables — ${scopes.find((s) => s.id === active)?.name ?? ""}`;
    panel.webview.html = variablesPanelHtml(pageAssets(panel.webview, "variables"), {
      scopeId: active,
      scopes,
      variables: await host.load(active),
    });
    panel.reveal(panel.viewColumn);
  }

  /** Tells the page what is saved now. What was typed there and is not saved yet stays. */
  static refresh(host: VariablesHost): void {
    const { panel, scopeId } = VariablesPanel;
    if (!panel || !host.scopes().some((s) => s.id === scopeId)) {
      return;
    }
    const refresh = ++VariablesPanel.refreshes;
    host.load(scopeId).then(
      (variables) => {
        // A later refresh can overtake this one, and the tab can be closed by now.
        if (refresh === VariablesPanel.refreshes && VariablesPanel.panel === panel) {
          void panel.webview.postMessage({ type: "saved", scopeId, variables });
        }
      },
      (err: unknown) => void showFailure("couldn't read the variables.", err)
    );
  }

  static close(): void {
    VariablesPanel.panel?.dispose();
  }
}
