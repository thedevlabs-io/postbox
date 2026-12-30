// ABOUTME: A small stand-in for VS Code, so that tests can run the extension itself.
// ABOUTME: Files are real, secrets stay in memory, and each dialog takes the next answer from a queue.

import * as files from "node:fs/promises";
import { join } from "node:path";
import type { ExtensionContext } from "vscode";

export class Disposable {
  constructor(readonly dispose: () => unknown) {}

  static from(...all: { dispose(): unknown }[]): Disposable {
    return new Disposable(() => all.forEach((one) => one.dispose()));
  }
}

export class EventEmitter<T> {
  private readonly listeners: ((event: T) => unknown)[] = [];

  readonly event = (listener: (event: T) => unknown): Disposable => {
    this.listeners.push(listener);
    return new Disposable(() => this.listeners.splice(this.listeners.indexOf(listener), 1));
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

  toString(): string {
    return `file://${this.fsPath}`;
  }

  static joinPath(base: Uri, ...parts: string[]): Uri {
    return new Uri(join(base.fsPath, ...parts));
  }
}

export class RelativePattern {
  constructor(
    readonly folder: Uri,
    readonly pattern: string
  ) {}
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
  private readonly sent = new EventEmitter<Message>();
  private readonly received = new EventEmitter<Message>();
  private readonly closed = new EventEmitter<void>();

  private isClosed = false;
  private readonly page = {
    html: "",
    cspSource: "https://webview.test",
    asWebviewUri: (uri: Uri): string => `https://webview.test${uri.fsPath}`,
    postMessage: (message: Message): void => {
      this.posted.push(message);
      this.sent.fire(message);
    },
    onDidReceiveMessage: this.received.event,
  };
  readonly onDidDispose = this.closed.event;

  constructor(public title: string) {}

  get webview() {
    if (this.isClosed) {
      throw new Error("Webview is disposed");
    }
    return this.page;
  }

  reveal(): void {}

  dispose(): void {
    this.isClosed = true;
    tabs.splice(tabs.indexOf(this), 1);
    this.closed.fire();
  }

  /** The next message from the extension to the page in the tab. */
  next(): Promise<Message> {
    return new Promise((resolve) => this.sent.event(resolve));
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
  onDidChangeTreeData: EventEmitter<void>["event"];
}

export const trees = new Map<string, TreeProvider>();

export const window = {
  showInformationMessage: ask,
  showWarningMessage: ask,
  showErrorMessage: ask,
  showTextDocument: (uri: Uri) => ask(uri.fsPath),
  setStatusBarMessage: () => undefined,
  showInputBox: (options: { title: string }) => ask(options.title),
  showQuickPick: (_items: unknown, options: { title: string }) => ask(options.title),
  showSaveDialog: (options: { title: string }) => ask(options.title),
  registerTreeDataProvider: (id: string, provider: TreeProvider): Disposable => {
    trees.set(id, provider);
    return new Disposable(() => undefined);
  },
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
  registerCommand: (id: string, command: Command): Disposable => {
    registered.set(id, command);
    return new Disposable(() => undefined);
  },
  executeCommand: (id: string, ...args: unknown[]) =>
    Promise.resolve(registered.get(id)?.(...args)),
};

interface Watcher {
  file: string;
  changed: EventEmitter<void>;
}

const watchers: Watcher[] = [];

/** What VS Code tells every window when one of them, or another program, writes a file. */
export function fileChanged(file: string): void {
  watchers.filter((watcher) => watcher.file === file).forEach((watcher) => watcher.changed.fire());
}

/** What a person has set. Everything else has its default. */
export const settings = new Map<string, unknown>();

export const workspace = {
  createFileSystemWatcher: ({ folder, pattern }: RelativePattern) => {
    const watcher = { file: join(folder.fsPath, pattern), changed: new EventEmitter<void>() };
    watchers.push(watcher);
    const { event } = watcher.changed;
    return { onDidCreate: event, onDidChange: event, onDidDelete: event, dispose: () => undefined };
  },
  fs: {
    readFile: (uri: Uri) => files.readFile(uri.fsPath),
    writeFile: (uri: Uri, content: Uint8Array) => files.writeFile(uri.fsPath, content),
    createDirectory: (uri: Uri) => files.mkdir(uri.fsPath, { recursive: true }),
  },
  getConfiguration: () => ({
    get: <T>(key: string, fallback: T): T => (settings.has(key) ? (settings.get(key) as T) : fallback),
  }),
};

/** One install of the extension. Windows that share the folder share the saved requests. */
export function install(folder: string): ExtensionContext {
  const secrets = new Map<string, string>();
  const secretChanged = new EventEmitter<{ key: string }>();
  const state = new Map<string, unknown>();
  const context = {
    globalStorageUri: Uri.file(folder),
    secrets: {
      get: (key: string) => Promise.resolve(secrets.get(key)),
      store: (key: string, value: string) => {
        secrets.set(key, value);
        return Promise.resolve(secretChanged.fire({ key }));
      },
      delete: (key: string) =>
        Promise.resolve(secrets.delete(key) && secretChanged.fire({ key })),
      onDidChange: secretChanged.event,
    },
    globalState: {
      get: (key: string) => state.get(key),
      update: (key: string, value: unknown) => Promise.resolve(void state.set(key, value)),
    },
    subscriptions: [],
  };
  return context as unknown as ExtensionContext;
}
