// ABOUTME: "Copy as…" — asks which form to copy, then puts the redacted request on the clipboard.
// ABOUTME: Always the safe twin, so a snippet pasted into a ticket carries {{placeholders}}.

import * as vscode from "vscode";
import { buildPair } from "../core/request";
import { generate, TARGETS } from "../core/codegen";
import type { RequestDef } from "../core/types";
import type { Store } from "../storage/store";

export async function copyAsCode(store: Store, request: RequestDef): Promise<void> {
  const picked = await vscode.window.showQuickPick(
    TARGETS.map((t) => ({ label: t.label, id: t.id })),
    { title: "Copy this request as…" }
  );
  if (!picked) {
    return;
  }
  const scope = await store.scopeFor(request.spaceId);
  let safe;
  try {
    safe = buildPair(request, scope).safe;
  } catch {
    void vscode.window.showErrorMessage("Dispatch: that URL isn't valid yet.");
    return;
  }
  await vscode.env.clipboard.writeText(generate(picked.id, safe));
  void vscode.window.showInformationMessage(
    `Dispatch: copied as ${picked.label}. Secret values are left as {{placeholders}}.`
  );
}

export async function copyResponse(text: string): Promise<void> {
  await vscode.env.clipboard.writeText(text);
  void vscode.window.setStatusBarMessage("Dispatch: response copied", 2000);
}
