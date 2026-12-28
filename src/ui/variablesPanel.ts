// ABOUTME: The Variables tab — a real editor for a scope's variables, with a scope switcher.
// ABOUTME: A single reused panel; it asks the store for values and hands edits straight back.

import * as vscode from "vscode";
import type { Variable } from "../core/types";
import { showFailure } from "./failure";
import { variablesPanelHtml } from "./variablesPanelHtml";

export interface VariablesHost {
  /** Global first, then every space, for the switcher. */
  scopes(): { id: string; name: string }[];
  load(scopeId: string): Promise<Variable[]>;
  /** `loaded` is what the tab was given, so that only the edits are saved. */
  save(scopeId: string, loaded: Variable[], edited: Variable[]): Promise<void>;
}

export class VariablesPanel {
  private static panel: vscode.WebviewPanel | undefined;

  static async show(host: VariablesHost, scopeId: string): Promise<void> {
    if (!VariablesPanel.panel) {
      const panel = vscode.window.createWebviewPanel(
        "postbox.variables",
        "Variables",
        vscode.ViewColumn.Active,
        { enableScripts: true, retainContextWhenHidden: true }
      );
      VariablesPanel.panel = panel;
      panel.onDidDispose(() => (VariablesPanel.panel = undefined));
      panel.webview.onDidReceiveMessage((raw: unknown) => {
        if (raw === null || typeof raw !== "object") {
          return;
        }
        const msg = raw as { type?: unknown; scopeId?: unknown; loaded?: unknown; variables?: unknown };
        if (msg.type === "save" && Array.isArray(msg.loaded) && Array.isArray(msg.variables)) {
          const { scopeId, variables } = msg;
          const answer = (message: object): void => {
            // The tab can be closed by now, and a closed tab throws.
            if (VariablesPanel.panel === panel) {
              void panel.webview.postMessage({ ...message, scopeId });
            }
          };
          host.save(String(scopeId), msg.loaded as Variable[], variables as Variable[]).then(
            () => {
              answer({ type: "saved", variables });
              vscode.window.setStatusBarMessage("Postbox: variables saved", 2000);
            },
            (err: unknown) => {
              answer({ type: "unsaved" });
              void showFailure("couldn't save the variables.", err);
            }
          );
        } else if (msg.type === "switch") {
          void VariablesPanel.show(host, String(msg.scopeId));
        }
      });
    }

    const panel = VariablesPanel.panel;
    const scopes = host.scopes();
    const active = scopes.some((s) => s.id === scopeId) ? scopeId : scopes[0].id;
    panel.title = `Variables — ${scopes.find((s) => s.id === active)?.name ?? ""}`;
    panel.webview.html = variablesPanelHtml({
      scopeId: active,
      scopes,
      variables: await host.load(active),
    });
    panel.reveal(panel.viewColumn);
  }

  static close(): void {
    VariablesPanel.panel?.dispose();
  }
}
