// ABOUTME: A text file that is only replaced as a whole, so neither a crash nor another window meets half of it.
// ABOUTME: A new text is a draft beside the file first. A rename then puts it in place in one step.

import { randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import * as vscode from "vscode";

/** What stands behind the name of the file in the name of a draft. */
const DRAFT_ENDING = /^\.postbox-[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}\.tmp$/;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A link, for example into a synced folder, has to stay a link. So the file behind it is replaced. */
function behindLink(path: string): string {
  const isLink = lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink();
  return isLink ? behindLink(resolve(dirname(path), readlinkSync(path))) : path;
}

function isOld(path: string): boolean {
  const stats = statSync(path, { throwIfNoEntry: false });
  return stats !== undefined && Date.now() - stats.mtimeMs > DAY_MS;
}

export class AtomicFile {
  readonly uri: vscode.Uri;
  /** No two windows may share it. */
  private readonly draft: vscode.Uri;

  constructor(folder: vscode.Uri, name: string) {
    const path = behindLink(vscode.Uri.joinPath(folder, name).fsPath);
    this.uri = vscode.Uri.file(path);
    this.draft = vscode.Uri.file(`${path}.postbox-${randomUUID()}.tmp`);
  }

  /** Only a file that does not exist is empty. Every other failure is an error. */
  read(): string | undefined {
    try {
      return new TextDecoder().decode(readFileSync(this.uri.fsPath));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return undefined;
      }
      throw err;
    }
  }

  async writeDraft(text: string): Promise<void> {
    await vscode.workspace.fs.writeFile(this.draft, new TextEncoder().encode(text));
  }

  swapIn(): void {
    renameSync(this.draft.fsPath, this.uri.fsPath);
  }

  discardDraft(): void {
    rmSync(this.draft.fsPath, { force: true });
  }

  /**
   * A crash leaves a draft behind, with everything that was saved. A younger one can
   * belong to a window that saves right now.
   */
  removeOldDrafts(): void {
    const folder = dirname(this.uri.fsPath);
    if (!existsSync(folder)) {
      return;
    }
    const name = basename(this.uri.fsPath);
    const isDraft = (entry: string): boolean =>
      entry.startsWith(name) && DRAFT_ENDING.test(entry.slice(name.length));
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isFile() && isDraft(entry.name) && isOld(path)) {
        rmSync(path, { force: true });
      }
    }
  }
}
