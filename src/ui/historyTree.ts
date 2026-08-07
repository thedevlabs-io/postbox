// ABOUTME: The History sidebar tree — one row per recorded call.
// ABOUTME: A thin view over Store; refreshes from its change event.

import * as vscode from "vscode";
import type { HistoryEntry } from "../core/types";
import type { Store } from "../storage/store";

export class HistoryNode extends vscode.TreeItem {
  readonly entryId: string;

  constructor(entry: HistoryEntry) {
    const status = entry.response ? String(entry.response.status) : "ERR";
    super(`${entry.method} ${entry.name}`, vscode.TreeItemCollapsibleState.None);
    this.entryId = entry.id;
    this.id = entry.id;
    this.contextValue = "historyEntry";
    this.description = `${status} · ${new Date(entry.at).toLocaleTimeString()}`;
    this.tooltip = new vscode.MarkdownString(
      [
        `**${entry.method}** ${entry.url}`,
        "",
        entry.response
          ? `${entry.response.status} ${entry.response.statusText} · ${entry.response.durationMs} ms · ${entry.response.sizeBytes} bytes`
          : `Failed: ${entry.error ?? "unknown error"}`,
        "",
        `_${entry.spaceName}_`,
      ].join("\n")
    );
    this.iconPath = new vscode.ThemeIcon(
      entry.error ? "error" : entry.response && entry.response.status < 400 ? "pass" : "warning"
    );
    this.command = { command: "dispatch.openHistory", title: "Open", arguments: [entry.id] };
  }
}

export class HistoryProvider implements vscode.TreeDataProvider<HistoryNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;

  constructor(private readonly store: Store) {
    store.onDidChange(() => this.changed.fire());
  }

  getTreeItem(element: HistoryNode): vscode.TreeItem {
    return element;
  }

  getChildren(): HistoryNode[] {
    return this.store.historyEntries.map((entry) => new HistoryNode(entry));
  }
}
