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
    return new Disposable(() => {
      const at = this.listeners.indexOf(listener);
      return at >= 0 && this.listeners.splice(at, 1);
    });
  };

  fire(event: T): void {
    // A listener can leave while it is told.
    [...this.listeners].forEach((listener) => listener(event));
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

/** A page: a tab, or the view in the sidebar. */
export class WebviewTab {
  readonly posted: Message[] = [];
  private readonly sent = new EventEmitter<Message>();
  private readonly received = new EventEmitter<Message>();
  private readonly closed = new EventEmitter<void>();

  private isClosed = false;
  private readonly page = {
    html: "",
    options: {},
    cspSource: "https://webview.test",
    asWebviewUri: (uri: Uri): string => `https://webview.test${uri.fsPath}`,
    postMessage: (message: Message): void => {
      this.posted.push(message);
      this.sent.fire(message);
    },
    onDidReceiveMessage: this.received.event,
  };
  readonly onDidDispose = this.closed.event;
  readonly onDidChangeViewState = new EventEmitter<void>().event;

  /** The tab that was opened last is in front. */
  get active(): boolean {
    return tabs.at(-1) === this;
  }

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
    tabs.splice(0, tabs.length, ...tabs.filter((tab) => tab !== this));
    this.closed.fire();
  }

  /** The next message from the extension to the page, or the next one of a type. */
  next(type?: string): Promise<Message> {
    return new Promise((resolve) => {
      const waiting = this.sent.event((message) => {
        if (type === undefined || message.type === type) {
          waiting.dispose();
          resolve(message);
        }
      });
    });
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

interface ViewProvider {
  resolveWebviewView(view: WebviewTab): void;
}

const views = new Map<string, ViewProvider>();

/** What happens when someone opens the sidebar. */
export function openView(id: string): WebviewTab {
  const view = new WebviewTab("");
  views.get(id)?.resolveWebviewView(view);
  return view;
}

export const window = {
  showInformationMessage: ask,
  showWarningMessage: ask,
  showErrorMessage: ask,
  showTextDocument: (uri: Uri) => ask(uri.fsPath),
  setStatusBarMessage: () => undefined,
  showInputBox: (options: { title: string }) => ask(options.title),
  showQuickPick: (_items: unknown, options: { title: string }) => ask(options.title),
  showSaveDialog: (options: { title: string }) => ask(options.title),
  registerWebviewViewProvider: (id: string, provider: ViewProvider): Disposable => {
    views.set(id, provider);
    return new Disposable(() => undefined);
  },
  createWebviewPanel: (_type: string, title: string): WebviewTab => {
    const tab = new WebviewTab(title);
    tabs.push(tab);
    opened.fire(tab);
    return tab;
  },
};

/** What was copied last. */
export const clipboard = { text: "" };

export const env = {
  clipboard: {
    writeText: (text: string) => Promise.resolve(void (clipboard.text = text)),
  },
};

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
