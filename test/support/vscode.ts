// ABOUTME: A small stand-in for VS Code, so that tests can run the extension itself.
// ABOUTME: Files are real, secrets stay in memory, and each dialog takes the next answer from a queue.

import * as files from "node:fs/promises";
import { join } from "node:path";
import type { ExtensionContext } from "vscode";

export class Disposable {
  constructor(readonly dispose: () => unknown) {}
}

export class EventEmitter<T> {
  private readonly listeners: ((event: T) => unknown)[] = [];

  readonly event = (listener: (event: T) => unknown): void => {
    this.listeners.push(listener);
  };

  fire(event: T): void {
    this.listeners.forEach((listener) => listener(event));
  }
}

export class Uri {
  private constructor(readonly fsPath: string) {}

  static file(path: string): Uri {
    return new Uri(path);
  }

  static joinPath(base: Uri, ...parts: string[]): Uri {
    return new Uri(join(base.fsPath, ...parts));
  }
}

export class TreeItem {
  constructor(readonly label: string) {}
}
export class ThemeIcon {
  constructor(readonly id: string) {}
}
export class MarkdownString {
  constructor(readonly value: string) {}
}
export const TreeItemCollapsibleState = { None: 0, Expanded: 2 };
export const ViewColumn = { Active: -1 };

/** What the next dialogs get back. With nothing left, a dialog counts as dismissed. */
export const answers: unknown[] = [];
/** The text of every dialog and message, oldest first. */
export const shown: string[] = [];

function ask(text: string): Promise<unknown> {
  shown.push(text);
  return Promise.resolve(answers.shift());
}

export interface Message {
  type: string;
  [field: string]: unknown;
}

export class WebviewTab {
  readonly posted: Message[] = [];
  private readonly received = new EventEmitter<Message>();
  private readonly closed = new EventEmitter<void>();

  readonly webview = {
    html: "",
    postMessage: (message: Message): number => this.posted.push(message),
    onDidReceiveMessage: this.received.event,
  };
  readonly onDidDispose = this.closed.event;

  constructor(public title: string) {}

  reveal(): void {}

  dispose(): void {
    tabs.splice(tabs.indexOf(this), 1);
    this.closed.fire();
  }

  /** A message from the page in the tab to the extension. */
  send(message: Message): void {
    this.received.fire(message);
  }
}

export const tabs: WebviewTab[] = [];
const opened = new EventEmitter<WebviewTab>();

export function nextTab(): Promise<WebviewTab> {
  return new Promise((resolve) => opened.event(resolve));
}

interface TreeProvider {
  getChildren(node?: unknown): TreeItem[];
}

export const trees = new Map<string, TreeProvider>();

export const window = {
  showInformationMessage: ask,
  showWarningMessage: ask,
  showErrorMessage: ask,
  showInputBox: (options: { title: string }) => ask(options.title),
  showQuickPick: (_items: unknown, options: { title: string }) => ask(options.title),
  registerTreeDataProvider: (id: string, provider: TreeProvider) => trees.set(id, provider),
  createWebviewPanel: (_type: string, title: string): WebviewTab => {
    const tab = new WebviewTab(title);
    tabs.push(tab);
    opened.fire(tab);
    return tab;
  },
};

export const env = { clipboard: { writeText: () => Promise.resolve() } };

type Command = (...args: unknown[]) => unknown;

const registered = new Map<string, Command>();

export const commands = {
  registerCommand: (id: string, command: Command) => registered.set(id, command),
  executeCommand: (id: string, ...args: unknown[]) =>
    Promise.resolve(registered.get(id)?.(...args)),
};

export const workspace = {
  fs: {
    readFile: (uri: Uri) => files.readFile(uri.fsPath),
    writeFile: (uri: Uri, content: Uint8Array) => files.writeFile(uri.fsPath, content),
    createDirectory: (uri: Uri) => files.mkdir(uri.fsPath, { recursive: true }),
  },
  getConfiguration: () => ({ get: <T>(_key: string, fallback: T): T => fallback }),
};

/** One install of the extension. Windows that share the folder share the saved requests. */
export function install(folder: string): ExtensionContext {
  const secrets = new Map<string, string>();
  const state = new Map<string, unknown>();
  const context = {
    globalStorageUri: Uri.file(folder),
    secrets: {
      get: (key: string) => Promise.resolve(secrets.get(key)),
      store: (key: string, value: string) => Promise.resolve(void secrets.set(key, value)),
      delete: (key: string) => Promise.resolve(void secrets.delete(key)),
    },
    globalState: {
      get: (key: string) => state.get(key),
      update: (key: string, value: unknown) => Promise.resolve(void state.set(key, value)),
    },
    subscriptions: [],
  };
  return context as unknown as ExtensionContext;
}
