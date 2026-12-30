// ABOUTME: Where a dialog for a new file starts: in the open folder, or else in the home folder.
// ABOUTME: A bare name would mean the root of the disk, where VS Code in a browser stays.

import { homedir } from "node:os";
import * as vscode from "vscode";

export function suggestFile(name: string): vscode.Uri {
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri ?? vscode.Uri.file(homedir());
  return vscode.Uri.joinPath(folder, name);
}
