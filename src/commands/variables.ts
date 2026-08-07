// ABOUTME: Opens the Variables tab for a scope and saves what it sends back.
// ABOUTME: Editing happens in a real tab rather than a quick pick, so a whole scope is visible at once.

import * as vscode from "vscode";
import type { Store } from "../storage/store";
import { GLOBAL_SCOPE } from "../storage/store";
import { VariablesPanel, type VariablesHost } from "../ui/variablesPanel";
import { RequestPanel } from "../ui/requestPanel";

export function variablesHost(store: Store): VariablesHost {
  return {
    scopes: () => [
      { id: GLOBAL_SCOPE, name: "Global" },
      ...store.spaces.map((space) => ({ id: space.id, name: space.name })),
    ],
    load: (scopeId) => store.withSecrets(scopeId),
    save: async (scopeId, variables) => {
      await store.setVariables(
        scopeId,
        variables.filter((v) => v.key.trim() !== "").map((v) => ({ ...v, key: v.key.trim() }))
      );
      await refreshPanels(store, scopeId);
    },
  };
}

/**
 * Restate which variables resolve in every open request tab. Editing globals
 * affects every space, so those all refresh.
 */
async function refreshPanels(store: Store, scopeId: string): Promise<void> {
  const affected = scopeId === GLOBAL_SCOPE ? store.spaces.map((s) => s.id) : [scopeId];
  for (const spaceId of affected) {
    const scope = await store.scopeFor(spaceId);
    RequestPanel.updateVariables(spaceId, [...scope.space, ...scope.globals].map((v) => v.key));
  }
}

export function openVariables(store: Store, scopeId: string): Promise<void> {
  return VariablesPanel.show(variablesHost(store), scopeId);
}

/** After an import, land the user on the first scope that still has a blank secret. */
export async function fillMissingSecrets(store: Store): Promise<void> {
  for (const scopeId of [GLOBAL_SCOPE, ...store.spaces.map((s) => s.id)]) {
    const variables = await store.withSecrets(scopeId);
    if (variables.some((v) => v.secret && v.value === "")) {
      await openVariables(store, scopeId);
      void vscode.window.showInformationMessage(
        "Dispatch: fill in the blank secret values, then press Save."
      );
      return;
    }
  }
}
