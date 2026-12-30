// ABOUTME: Saves the body of the last answer to a file that the user picks.
// ABOUTME: A server can send a secret back. It is written as {{name}}, because a file gets shared.

import * as vscode from "vscode";
import { contentTypeIn, fileNameFor } from "../core/bodyType";
import { redactBytes } from "../core/redact";
import type { ReceivedAnswer } from "../ui/requestPanel";
import { suggestFile } from "./suggestFile";

export async function saveResponse({ bytes, scrub, headers }: ReceivedAnswer): Promise<void> {
  const start = bytes.subarray(0, 100).toString();
  const target = await vscode.window.showSaveDialog({
    title: "Save the response body",
    defaultUri: suggestFile(fileNameFor(contentTypeIn(headers), start)),
  });
  if (!target) {
    return;
  }
  const file = await redactBytes(bytes, scrub);
  await vscode.workspace.fs.writeFile(target, file);
  if (file === bytes) {
    void vscode.window.setStatusBarMessage("Postbox: response saved", 2000);
  } else {
    void vscode.window.showInformationMessage(
      "Postbox: response saved. It held the value of a secret variable, which is written as {{name}} in the file."
    );
  }
}
