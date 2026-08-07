// ABOUTME: Export and import commands, including the prompt to fill in missing secrets.
// ABOUTME: The file written here is meant to be committable — it never carries a secret value.

import * as vscode from "vscode";
import { buildExport, parseImport, secretsNeedingValues, uniqueName } from "../core/portability";
import type { Store } from "../storage/store";
import { fillMissingSecrets } from "./variables";

/** Export everything, or a single space when one is named. */
export async function exportSpaces(store: Store, spaceId?: string): Promise<void> {
  if (store.spaces.length === 0) {
    void vscode.window.showInformationMessage("Dispatch: nothing to export yet.");
    return;
  }
  const only = spaceId ? store.space(spaceId) : undefined;
  const fileName = only
    ? `${only.name.replace(/[^\w.-]+/g, "-").toLowerCase()}.dispatch.json`
    : "dispatch-export.json";
  const target = await vscode.window.showSaveDialog({
    title: only ? `Export "${only.name}"` : "Export Dispatch spaces",
    filters: { JSON: ["json"] },
    defaultUri: vscode.Uri.file(fileName),
  });
  if (!target) {
    return;
  }
  const snapshot = store.snapshot;
  const scoped = only
    ? {
        ...snapshot,
        spaces: snapshot.spaces.filter((s) => s.id === only.id),
        requests: snapshot.requests.filter((r) => r.spaceId === only.id),
      }
    : snapshot;
  const payload = buildExport(scoped, new Date().toISOString());
  await vscode.workspace.fs.writeFile(
    target,
    new TextEncoder().encode(JSON.stringify(payload, null, 2) + "\n")
  );
  void vscode.window.showInformationMessage(
    "Dispatch: exported. Secret values were left out, so this file is safe to commit."
  );
}

export async function importSpaces(store: Store): Promise<void> {
  const picked = await vscode.window.showOpenDialog({
    title: "Import Dispatch spaces",
    filters: { JSON: ["json"] },
    canSelectMany: false,
  });
  const file = picked?.[0];
  if (!file) {
    return;
  }

  let parsed;
  try {
    const bytes = await vscode.workspace.fs.readFile(file);
    parsed = parseImport(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    parsed = undefined;
  }
  if (!parsed) {
    void vscode.window.showErrorMessage("Dispatch: that isn't a Dispatch export file.");
    return;
  }

  const taken = store.spaces.map((s) => s.name);
  const spaces = parsed.spaces.map((space) => {
    const name = uniqueName(space.name, taken);
    taken.push(name);
    return { ...space, name };
  });

  await store.importSpaces(spaces, parsed.globals);

  const needed = secretsNeedingValues(parsed);
  const summary = `Dispatch: imported ${spaces.length} space${spaces.length === 1 ? "" : "s"}.`;
  if (needed.length === 0) {
    void vscode.window.showInformationMessage(summary);
    return;
  }
  const choice = await vscode.window.showInformationMessage(
    `${summary} ${needed.length} secret value${needed.length === 1 ? " needs" : "s need"} filling in: ${needed.join(", ")}.`,
    "Fill them in"
  );
  if (choice === "Fill them in") {
    await fillMissingSecrets(store);
  }
}
