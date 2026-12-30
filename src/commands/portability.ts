// ABOUTME: Export and import commands, including the prompt to fill in missing secrets.
// ABOUTME: The file is meant to be shared, so the message says what is in it and what is not.

import * as vscode from "vscode";
import {
  buildExport,
  parseImport,
  requestsWithTypedCredentials,
  secretsNeedingValues,
  uniqueName,
} from "../core/portability";
import type { Store } from "../storage/store";
import { suggestFile } from "./suggestFile";
import { fillMissingSecrets } from "./variables";

/** Export everything, or a single space when one is named. */
export async function exportSpaces(store: Store, spaceId?: string): Promise<void> {
  if (store.spaces.length === 0) {
    void vscode.window.showInformationMessage("Postbox: nothing to export yet.");
    return;
  }
  const only = spaceId ? store.space(spaceId) : undefined;
  const fileName = only
    ? `${only.name.replace(/[^\w.-]+/g, "-").toLowerCase()}.postbox.json`
    : "postbox-export.json";
  const target = await vscode.window.showSaveDialog({
    title: only ? `Export "${only.name}"` : "Export Postbox collections",
    filters: { JSON: ["json"] },
    defaultUri: suggestFile(fileName),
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
  const typed = requestsWithTypedCredentials(scoped);
  const alsoLeftOut = typed.length > 0 ? ` Typed credentials were left out of: ${typed.join(", ")}.` : "";
  void vscode.window.showInformationMessage(
    `Postbox: exported without the values of secret variables. Headers, params, bodies and descriptions are in the file as you typed them, so look through it before you commit it.${alsoLeftOut}`
  );
}

export async function importSpaces(store: Store): Promise<void> {
  const picked = await vscode.window.showOpenDialog({
    title: "Import Postbox collections",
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
    void vscode.window.showErrorMessage("Postbox: that isn't a Postbox export file.");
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
  const summary = `Postbox: imported ${spaces.length} collection${spaces.length === 1 ? "" : "s"}.`;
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
