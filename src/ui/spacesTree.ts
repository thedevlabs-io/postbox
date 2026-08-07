// ABOUTME: The Spaces sidebar tree — spaces and the requests inside them.
// ABOUTME: A thin view over Store; refreshes from its change event.

import * as vscode from "vscode";
import type { Store } from "../storage/store";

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
