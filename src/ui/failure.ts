// ABOUTME: Tells the user what failed and why.
// ABOUTME: A saved file that can't be read opens from the message, because only its owner can repair it.

import * as vscode from "vscode";
import { UnreadableFile } from "../storage/sharedFile";

const OPEN_FILE = "Open the file";

export function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function showFailure(what: string, err: unknown): Promise<void> {
  const message = `Postbox: ${what} ${reasonOf(err)}`;
  if (!(err instanceof UnreadableFile)) {
    void vscode.window.showErrorMessage(message);
    return;
  }
  const choice = await vscode.window.showErrorMessage(message, OPEN_FILE);
  if (choice === OPEN_FILE) {
    await vscode.window.showTextDocument(err.file);
  }
}
