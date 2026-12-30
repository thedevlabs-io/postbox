// ABOUTME: Copies the request as curl, fetch or axios, and the response as it is shown.
// ABOUTME: Always the safe twin, so a snippet pasted into a ticket carries {{placeholders}}.

import * as vscode from "vscode";
import { buildPair } from "../core/request";
import { generate, type Target } from "../core/codegen";
import type { RequestDef } from "../core/types";
import type { Store } from "../storage/store";

export async function copyAsCode(store: Store, request: RequestDef, target: Target): Promise<void> {
  const scope = await store.scopeFor(request.spaceId);
  let safe;
  try {
    safe = buildPair(request, scope).safe;
  } catch {
    void vscode.window.showErrorMessage("Postbox: that URL isn't valid yet.");
    return;
  }
  await vscode.env.clipboard.writeText(generate(target, safe));
  void vscode.window.showInformationMessage(
    `Postbox: copied as ${target}. Secret values are left as {{placeholders}}.`
  );
}

export async function copyResponse(text: string): Promise<void> {
  await vscode.env.clipboard.writeText(text);
  void vscode.window.setStatusBarMessage("Postbox: response copied", 2000);
}
