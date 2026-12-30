// ABOUTME: Read-only view of one recorded call: request and response, as stored.
// ABOUTME: Everything shown here has already been redacted by the send pipeline.

import * as vscode from "vscode";
import type { HistoryEntry } from "../core/types";
import { historyViewHtml } from "./historyViewHtml";
import { pageAssets, pageOptions } from "./webview";

/** Read-only view of a stored history entry, with a one-click re-run. */
export class HistoryView {
  static show(entry: HistoryEntry, onRunAgain: (entry: HistoryEntry) => void): void {
    const panel = vscode.window.createWebviewPanel(
      "postbox.history",
      `${entry.method} ${entry.name}`,
      vscode.ViewColumn.Active,
      pageOptions()
    );
    panel.webview.onDidReceiveMessage((raw: unknown) => {
      if (raw !== null && typeof raw === "object" && (raw as { type?: unknown }).type === "again") {
        onRunAgain(entry);
      }
    });
    panel.webview.html = historyViewHtml(pageAssets(panel.webview), entry);
  }
}
