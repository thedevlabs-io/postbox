// ABOUTME: Copies the request as curl, fetch or axios, and the response as it is shown.
// ABOUTME: Always the safe twin, so a snippet pasted into a ticket carries {{placeholders}}.

import * as vscode from "vscode";
import { safeRequest } from "../core/request";
import { generate, type Target } from "../core/codegen";
import type { RequestDef } from "../core/types";
import type { Store } from "../storage/store";

export async function copyAsCode(store: Store, request: RequestDef, target: Target): Promise<void> {
  let safe;
  try {
    safe = safeRequest(request, await store.scopeFor(request.spaceId)).safe;
  } catch {
    void vscode.window.showErrorMessage("Postbox: that URL isn't valid yet.");
    return;
  }
  await vscode.env.clipboard.writeText(generate(target, safe));
  void vscode.window.showInformationMessage(
    `Postbox: copied as ${target}. Secret values are left as {{placeholders}}.`
  );
}

/** A server can send a secret back. It is copied as {{name}}, like it is saved to a file. */
export async function copyResponse(text: string, scrub: (text: string) => string): Promise<void> {
  const clean = scrub(text);
  await vscode.env.clipboard.writeText(clean);
  if (clean === text) {
    void vscode.window.setStatusBarMessage("Postbox: response copied", 2000);
  } else {
    void vscode.window.showInformationMessage(
      "Postbox: response copied. It held the value of a secret variable, which is copied as {{name}}."
    );
  }
}
