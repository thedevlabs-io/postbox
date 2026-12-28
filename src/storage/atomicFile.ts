// ABOUTME: A text file that is only replaced as a whole, so neither a crash nor another window meets half of it.
// ABOUTME: A new text is a draft beside the file first. A rename then puts it in place in one step.

import { randomUUID } from "node:crypto";
import { lstatSync, readFileSync, readlinkSync, renameSync } from "node:fs";
import { dirname, resolve } from "node:path";
import * as vscode from "vscode";

/** A link, for example into a synced folder, has to stay a link. So the file behind it is replaced. */
function behindLink(path: string): string {
  const isLink = lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink();
  return isLink ? behindLink(resolve(dirname(path), readlinkSync(path))) : path;
}

export class AtomicFile {
  readonly uri: vscode.Uri;
  /** No two windows may share it. */
  private readonly draft: vscode.Uri;

  constructor(folder: vscode.Uri, name: string) {
    const path = behindLink(vscode.Uri.joinPath(folder, name).fsPath);
    this.uri = vscode.Uri.file(path);
    this.draft = vscode.Uri.file(`${path}.${randomUUID()}.tmp`);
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
}
