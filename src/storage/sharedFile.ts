// ABOUTME: One JSON file in the global storage, shared by every open VS Code window.
// ABOUTME: Each change starts from what is on disk, and a file that can't be read is never written over.

import { randomUUID } from "node:crypto";
import { readFileSync, renameSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import * as vscode from "vscode";

export class UnreadableFile extends Error {
  constructor(
    readonly file: vscode.Uri,
    cause: unknown
  ) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(
      `The file can't be read, so it was left as it is. Repair or remove it, then refresh the Spaces view: ${file.fsPath} (${reason})`
    );
  }
}

/** Only a file that does not exist is empty. Every other failure is an error. */
function readText(uri: vscode.Uri): string | undefined {
  try {
    return new TextDecoder().decode(readFileSync(uri.fsPath));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw err;
  }
}

/**
 * Windows refuses a rename while another program reads the file, and version 0.2.0
 * in another window writes in place. Both are over within milliseconds.
 */
async function patiently<T>(work: () => T): Promise<T> {
  for (const pause of [20, 80, 300]) {
    try {
      return work();
    } catch {
      await wait(pause);
    }
  }
  return work();
}

type Edit<T> = (saved: T, before: T) => T | Promise<T>;

export class SharedFile<T> {
  private readonly uri: vscode.Uri;
  /** Each save is written here first. No two windows may share it. */
  private readonly draft: vscode.Uri;
  private current: T;
  /** The text behind `current`. Another text on disk means that another window saved. */
  private text: string | undefined;
  private queue: Promise<unknown> = Promise.resolve();

  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;

  private readonly changedElsewhere = new vscode.EventEmitter<T>();
  /** Another window saved. The event holds what this window had until then. */
  readonly onDidChangeElsewhere = this.changedElsewhere.event;

  /** `revive` turns parsed JSON into a value, and `undefined` into an empty one. */
  constructor(
    private readonly folder: vscode.Uri,
    private readonly name: string,
    private readonly revive: (saved: unknown) => T
  ) {
    this.uri = vscode.Uri.joinPath(folder, name);
    this.draft = vscode.Uri.joinPath(folder, `${name}.${randomUUID()}.tmp`);
    this.current = revive(undefined);
  }

  get value(): T {
    return this.current;
  }

  read(): Promise<void> {
    return this.inTurn(async () => {
      await this.catchUp();
    });
  }

  /** `edit` gets the value as it is saved now, and the one that this window had before. */
  change(edit: Edit<T>): Promise<void> {
    return this.inTurn(() => this.apply(edit));
  }

  /** Start over, also when the file can't be read. */
  replace(value: T): Promise<void> {
    return this.inTurn(async () => {
      const text = await this.writeDraft(value);
      await patiently(() => this.swapIn());
      this.accept(value, text);
    });
  }

  /** Read again whenever another window saves. */
  follow(onFailure: (err: unknown) => void): vscode.Disposable {
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(this.folder, this.name)
    );
    const read = (): void => void this.read().catch(onFailure);
    watcher.onDidCreate(read);
    watcher.onDidChange(read);
    watcher.onDidDelete(read);
    return watcher;
  }

  /**
   * Requests save on every keystroke. Two writes of the whole file at once could
   * land out of order and keep the older state.
   */
  private inTurn(work: () => Promise<void>): Promise<void> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async catchUp(): Promise<T> {
    const before = this.current;
    try {
      await patiently(() => this.load());
    } catch (err) {
      throw new UnreadableFile(this.uri, err);
    }
    if (this.current !== before) {
      this.changedElsewhere.fire(before);
      this.changed.fire();
    }
    return before;
  }

  private load(): void {
    const text = readText(this.uri);
    if (text !== this.text) {
      this.current = this.revive(text === undefined ? undefined : JSON.parse(text));
      this.text = text;
    }
  }

  private async apply(edit: Edit<T>): Promise<void> {
    const before = await this.catchUp();
    const next = await edit(this.current, before);
    if (next === this.current) {
      return;
    }
    const text = await this.writeDraft(next);
    if (!(await patiently(() => this.swapInUnlessOutdated()))) {
      return this.apply(edit);
    }
    this.accept(next, text);
  }

  /**
   * Another window can have saved while this one was writing its draft. The look and
   * the swap are one synchronous step, which leaves it only microseconds to come between.
   */
  private swapInUnlessOutdated(): boolean {
    if (readText(this.uri) !== this.text) {
      return false;
    }
    this.swapIn();
    return true;
  }

  private async writeDraft(value: T): Promise<string> {
    const text = JSON.stringify(value, null, 2);
    await vscode.workspace.fs.writeFile(this.draft, new TextEncoder().encode(text));
    return text;
  }

  /** The rename swaps the files in one step, so a crash or another window never meets half a file. */
  private swapIn(): void {
    renameSync(this.draft.fsPath, this.uri.fsPath);
  }

  private accept(value: T, text: string): void {
    this.text = text;
    this.current = value;
    this.changed.fire();
  }
}
