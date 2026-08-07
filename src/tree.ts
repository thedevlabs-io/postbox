// ABOUTME: The two sidebar trees — spaces with their requests, and the call history.
// ABOUTME: Both are thin views over Store and refresh from its change event.

import * as vscode from "vscode";
import type { HistoryEntry } from "./types";
import type { Store } from "./store";

export class SpaceNode extends vscode.TreeItem {
  constructor(
    public readonly spaceId: string,
    name: string,
    requestCount: number
  ) {
    super(name, vscode.TreeItemCollapsibleState.Expanded);
    this.contextValue = "space";
    this.iconPath = new vscode.ThemeIcon("folder");
    this.description = `${requestCount} request${requestCount === 1 ? "" : "s"}`;
    this.id = spaceId;
  }
}

export class RequestNode extends vscode.TreeItem {
  constructor(
    public readonly requestId: string,
    name: string,
    method: string,
    url: string
  ) {
    super(name, vscode.TreeItemCollapsibleState.None);
    this.contextValue = "request";
    this.description = method;
    this.tooltip = url || "No URL yet";
    this.id = requestId;
    this.iconPath = new vscode.ThemeIcon("symbol-method");
    this.command = {
      command: "dispatch.openRequest",
      title: "Open",
      arguments: [requestId],
    };
  }
}

type SpaceTreeNode = SpaceNode | RequestNode;

export class SpacesProvider implements vscode.TreeDataProvider<SpaceTreeNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;

  constructor(private readonly store: Store) {
    store.onDidChange(() => this.changed.fire());
  }

  getTreeItem(element: SpaceTreeNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: SpaceTreeNode): SpaceTreeNode[] {
    if (!element) {
      return this.store.spaces.map(
        (space) => new SpaceNode(space.id, space.name, this.store.requestsIn(space.id).length)
      );
    }
    if (element instanceof SpaceNode) {
      return this.store
        .requestsIn(element.spaceId)
        .map((r) => new RequestNode(r.id, r.name, r.method, r.url));
    }
    return [];
  }
}

class HistoryNode extends vscode.TreeItem {
  constructor(entry: HistoryEntry) {
    const status = entry.response ? String(entry.response.status) : "ERR";
    super(`${entry.method} ${entry.name}`, vscode.TreeItemCollapsibleState.None);
    this.id = entry.id;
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
