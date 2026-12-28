// ABOUTME: One JSON file in the global storage, shared by every open VS Code window, with a backup beside it.
// ABOUTME: Each change starts from what is on disk, and a file that can't be read is never written over.

import { randomUUID } from "node:crypto";
import { lstatSync, readFileSync, readlinkSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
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

/** A link, for example into a synced folder, has to stay a link. So the file behind it is replaced. */
function behindLink(path: string): string {
  const isLink = lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink();
  return isLink ? behindLink(resolve(dirname(path), readlinkSync(path))) : path;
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

export interface Format<T> {
  /** Turns parsed JSON into a value, and `undefined` into an empty one. */
  revive(saved: unknown): T;
  /** Adds what `takeOver` needs later. `saved` is what this save started from. */
  stamp(next: T, saved: T): T;
  /** Gets what was saved last, and what a window with version 0.2.0 has written over it. */
  takeOver(mine: T, older: T): T;
}

/**
 * Version 0.2.0 writes no line break at the end. It carries along every field that it
 * does not know, so nothing inside the JSON could tell who wrote the file.
 */
const LAST_LINE_BREAK = "\n";

/**
 * An old window saves with every key, and it writes in place. If the file is replaced in the
 * middle of that, the key ends up in the replaced one. So nothing is written back while it types.
 */
const QUIET_MS = 1000;

export class SharedFile<T> {
  private readonly uri: vscode.Uri;
  /** What was saved last. Version 0.2.0 does not know this file, so it can't write over it. */
  private readonly backup: vscode.Uri;
  /** Each save is written here first. No two windows may share it. */
  private readonly draft: vscode.Uri;
  private current: T;
  /** The text behind `current`. Another text on disk means that another window saved. */
  private text: string | undefined;
  /** `current` holds something that is not in the file. */
  private isAhead = false;
  private queue: Promise<unknown> = Promise.resolve();

  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;

  private readonly changedElsewhere = new vscode.EventEmitter<T>();
  /** Another window saved. The event holds what this window had until then. */
  readonly onDidChangeElsewhere = this.changedElsewhere.event;

  constructor(
    folder: vscode.Uri,
    name: string,
    private readonly format: Format<T>
  ) {
    const path = behindLink(vscode.Uri.joinPath(folder, `${name}.json`).fsPath);
    this.uri = vscode.Uri.file(path);
    this.draft = vscode.Uri.file(`${path}.${randomUUID()}.tmp`);
    this.backup = vscode.Uri.joinPath(folder, `${name}.backup.json`);
    this.current = format.revive(undefined);
  }

  get value(): T {
    return this.current;
  }

  read(): Promise<void> {
    return this.inTurn(async () => {
      await this.catchUp();
    });
  }

  /** Read, and write back what an old window has written over. */
  restore(): Promise<void> {
    return this.change((saved) => saved);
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
      new vscode.RelativePattern(
        vscode.Uri.file(dirname(this.uri.fsPath)),
        basename(this.uri.fsPath)
      )
    );
    let quiet: NodeJS.Timeout | undefined;
    const read = (): void => {
      void this.read().catch(onFailure);
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        if (this.isAhead) {
          void this.restore().catch(onFailure);
        }
      }, QUIET_MS);
    };
    watcher.onDidCreate(read);
    watcher.onDidChange(read);
    watcher.onDidDelete(read);
    return vscode.Disposable.from(watcher, { dispose: () => clearTimeout(quiet) });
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
      throw err instanceof UnreadableFile ? err : new UnreadableFile(this.uri, err);
    }
    if (this.current !== before) {
      this.changedElsewhere.fire(before);
      this.changed.fire();
    }
    return before;
  }

  private load(): void {
    const text = readText(this.uri);
    if (text !== undefined && text === this.text) {
      return;
    }
    const saved = text === undefined ? undefined : this.format.revive(JSON.parse(text));
    const mine = text?.endsWith(LAST_LINE_BREAK) ? undefined : this.readBackup();
    if (mine !== undefined) {
      this.current = saved === undefined ? mine : this.format.takeOver(mine, saved);
    } else if (saved !== undefined) {
      this.current = saved;
    }
    this.isAhead = mine !== undefined;
    this.text = text;
  }

  private readBackup(): T | undefined {
    try {
      const text = readText(this.backup);
      return text === undefined ? undefined : this.format.revive(JSON.parse(text));
    } catch (err) {
      throw new UnreadableFile(this.backup, err);
    }
  }

  private async apply(edit: Edit<T>): Promise<void> {
    const before = await this.catchUp();
    const edited = await edit(this.current, before);
    if (edited === this.current && !this.isAhead) {
      return;
    }
    const next = this.format.stamp(edited, this.current);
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
    const text = JSON.stringify(value, null, 2) + LAST_LINE_BREAK;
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
    this.isAhead = false;
    this.changed.fire();
    writeFileSync(this.backup.fsPath, text);
  }
}
