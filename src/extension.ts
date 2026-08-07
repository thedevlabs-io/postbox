// ABOUTME: Activation for Dispatch — registers the sidebar trees, the request tab and all commands.
// ABOUTME: Owns the send pipeline: build, send, record history, hand the response to the panel.

import * as vscode from "vscode";
import { GLOBAL_SCOPE, Store } from "./store";
import { HistoryProvider, RequestNode, SpaceNode, SpacesProvider } from "./tree";
import { HistoryView, RequestPanel } from "./panel";
import { buildRequest, redactBuilt, send } from "./http";
import { generate, type Target } from "./codegen";
import { buildExport, parseImport, secretsNeedingValues, uniqueName } from "./portability";
import type { HistoryEntry, RequestDef, Variable } from "./types";

async function editVariables(store: Store, scopeId: string, title: string): Promise<void> {
  const variables = await store.withSecrets(scopeId);

  const pick = async (): Promise<void> => {
    const items: (vscode.QuickPickItem & { action: string; key?: string })[] = [
      { label: "$(add) Add a variable", action: "add" },
      ...variables.map((v) => ({
        label: `${v.secret ? "$(lock) " : "$(symbol-variable) "}${v.key}`,
        description: v.secret ? "secret — stored in the OS keychain" : v.value,
        action: "edit",
        key: v.key,
      })),
    ];
    const chosen = await vscode.window.showQuickPick(items, {
      title: `${title} — variables`,
      placeHolder: "Pick a variable to edit, or add one",
    });
    if (!chosen) {
      return;
    }

    if (chosen.action === "add") {
      const key = await vscode.window.showInputBox({
        title: "New variable",
        prompt: "Name, used as {{name}}",
        validateInput: (input) => {
          const k = input.trim();
          if (!/^[\w.-]+$/.test(k)) {
            return "Use letters, digits, _ . - only.";
          }
          return variables.some((v) => v.key === k) ? `${k} already exists.` : null;
        },
      });
      if (!key) {
        return;
      }
      const secret = await vscode.window.showQuickPick(
        [
          { label: "Secret", description: "stored in the OS keychain, never exported", secret: true },
          { label: "Plain", description: "stored with the space and included in exports", secret: false },
        ],
        { title: `Is ${key.trim()} a secret?` }
      );
      if (!secret) {
        return;
      }
      const value = await vscode.window.showInputBox({
        title: `Value for ${key.trim()}`,
        password: secret.secret,
      });
      if (value === undefined) {
        return;
      }
      variables.push({ key: key.trim(), value, secret: secret.secret });
      await store.setVariables(scopeId, variables);
      return pick();
    }

    const variable = variables.find((v) => v.key === chosen.key);
    if (!variable) {
      return;
    }
    const action = await vscode.window.showQuickPick(
      [{ label: "Change value" }, { label: "Delete" }],
      { title: variable.key }
    );
    if (action?.label === "Delete") {
      const index = variables.indexOf(variable);
      variables.splice(index, 1);
      await store.setVariables(scopeId, variables);
      return pick();
    }
    if (action?.label === "Change value") {
      const value = await vscode.window.showInputBox({
        title: `Value for ${variable.key}`,
        password: variable.secret,
        value: variable.secret ? "" : variable.value,
        prompt: variable.secret ? "Hidden while you type" : undefined,
      });
      if (value !== undefined) {
        variable.value = value;
        await store.setVariables(scopeId, variables);
      }
      return pick();
    }
  };

  await pick();
}

async function runRequest(store: Store, request: RequestDef): Promise<void> {
  const panel = RequestPanel.get(request.id);
  const space = store.space(request.spaceId);
  const scope = await store.scopeFor(request.spaceId);

  let built;
  try {
    built = buildRequest(request, scope);
  } catch {
    panel?.fail("That URL isn't valid once variables are substituted.");
    return;
  }

  panel?.pending();
  const config = vscode.workspace.getConfiguration();
  const timeoutMs = config.get<number>("dispatch.request.timeoutMs", 30000);
  const keepBody = config.get<boolean>("dispatch.history.storeResponseBodies", true);
  const safe = redactBuilt(built, scope);

  const entry: HistoryEntry = {
    id: store.newHistoryId(),
    at: Date.now(),
    requestId: request.id,
    spaceName: space?.name ?? "",
    name: request.name,
    method: request.method,
    url: safe.url,
    requestHeaders: safe.headers,
    requestBody: safe.body ?? "",
  };

  try {
    const response = await send(built, timeoutMs, keepBody);
    panel?.respond(response, built.missing);
    entry.response = response;
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === "AbortError"
          ? `No response within ${timeoutMs} ms.`
          : err.message
        : "Request failed.";
    panel?.fail(message);
    entry.error = message;
  }
  await store.addHistory(entry);
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const store = new Store(context);
  await store.load();

  const spaces = new SpacesProvider(store);
  const history = new HistoryProvider(store);

  const openRequest = (requestId: string): void => {
    const request = store.request(requestId);
    if (!request) {
      return;
    }
    RequestPanel.show(request, {
      onChange: (updated) => void store.updateRequest(updated),
      onSend: (updated) => void runRequest(store, updated),
      onCodegen: (updated, target) => void copyAsCode(store, updated, target as Target),
      onEditVariables: (spaceId) => {
        const space = store.space(spaceId);
        if (space) {
          void editVariables(store, spaceId, space.name);
        }
      },
    });
  };

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider("dispatch.spaces", spaces),
    vscode.window.registerTreeDataProvider("dispatch.history", history),

    vscode.commands.registerCommand("dispatch.openRequest", openRequest),

    vscode.commands.registerCommand("dispatch.openHistory", (id: string) => {
      const entry = store.historyEntries.find((e) => e.id === id);
      if (entry) {
        HistoryView.show(entry);
      }
    }),

    vscode.commands.registerCommand("dispatch.newSpace", async () => {
      const name = await vscode.window.showInputBox({
        title: "New space",
        prompt: "A group of requests that share variables — e.g. “Acme API”",
      });
      if (name?.trim()) {
        await store.addSpace(name.trim());
      }
    }),

    vscode.commands.registerCommand("dispatch.newRequest", async (node?: SpaceNode) => {
      const spaceId = node?.spaceId ?? (await pickSpace(store));
      if (!spaceId) {
        return;
      }
      const name = await vscode.window.showInputBox({
        title: "New request",
        prompt: "What does this call do?",
        value: "Untitled request",
      });
      if (!name?.trim()) {
        return;
      }
      const request = await store.addRequest(spaceId, name.trim());
      openRequest(request.id);
    }),

    vscode.commands.registerCommand("dispatch.rename", async (node?: SpaceNode | RequestNode) => {
      const id = node instanceof SpaceNode ? node.spaceId : node?.requestId;
      if (!id) {
        return;
      }
      const current = store.space(id)?.name ?? store.request(id)?.name ?? "";
      const name = await vscode.window.showInputBox({ title: "Rename", value: current });
      if (name?.trim()) {
        await store.rename(id, name.trim());
      }
    }),

    vscode.commands.registerCommand("dispatch.delete", async (node?: SpaceNode | RequestNode) => {
      if (node instanceof SpaceNode) {
        const count = store.requestsIn(node.spaceId).length;
        const confirm = await vscode.window.showWarningMessage(
          `Delete the space "${store.space(node.spaceId)?.name ?? ""}"?`,
          {
            modal: true,
            detail: `${count} request${count === 1 ? "" : "s"} will be deleted too. Secret values for this space are removed from the keychain.`,
          },
          "Delete"
        );
        if (confirm === "Delete") {
          await store.setVariables(node.spaceId, []);
          for (const request of store.requestsIn(node.spaceId)) {
            RequestPanel.close(request.id);
          }
          await store.deleteSpace(node.spaceId);
        }
      } else if (node instanceof RequestNode) {
        const confirm = await vscode.window.showWarningMessage(
          `Delete "${store.request(node.requestId)?.name ?? ""}"?`,
          { modal: true },
          "Delete"
        );
        if (confirm === "Delete") {
          RequestPanel.close(node.requestId);
          await store.deleteRequest(node.requestId);
        }
      }
    }),

    vscode.commands.registerCommand("dispatch.editVariables", async (node?: SpaceNode) => {
      const spaceId = node?.spaceId ?? (await pickSpace(store));
      if (spaceId) {
        await editVariables(store, spaceId, store.space(spaceId)?.name ?? "Space");
      }
    }),

    vscode.commands.registerCommand("dispatch.editGlobals", () =>
      editVariables(store, GLOBAL_SCOPE, "Global")
    ),

    vscode.commands.registerCommand("dispatch.clearHistory", async () => {
      const confirm = await vscode.window.showWarningMessage(
        "Clear all recorded calls?",
        { modal: true, detail: "This cannot be undone." },
        "Clear"
      );
      if (confirm === "Clear") {
        await store.clearHistory();
      }
    }),

    vscode.commands.registerCommand("dispatch.export", () => exportSpaces(store)),
    vscode.commands.registerCommand("dispatch.import", () => importSpaces(store)),
    vscode.commands.registerCommand("dispatch.refresh", () => store.load())
  );
}

async function pickSpace(store: Store): Promise<string | undefined> {
  if (store.spaces.length === 0) {
    void vscode.window.showInformationMessage("Dispatch: create a space first.");
    return undefined;
  }
  if (store.spaces.length === 1) {
    return store.spaces[0].id;
  }
  const picked = await vscode.window.showQuickPick(
    store.spaces.map((s) => ({ label: s.name, id: s.id })),
    { title: "Which space?" }
  );
  return picked?.id;
}

async function copyAsCode(store: Store, request: RequestDef, target: Target): Promise<void> {
  const scope = await store.scopeFor(request.spaceId);
  try {
    const built = redactBuilt(buildRequest(request, scope), scope);
    await vscode.env.clipboard.writeText(generate(target, built));
    void vscode.window.showInformationMessage(
      `Dispatch: copied as ${target}. Secret values are left as {{placeholders}}.`
    );
  } catch {
    void vscode.window.showErrorMessage("Dispatch: that URL isn't valid yet.");
  }
}

async function exportSpaces(store: Store): Promise<void> {
  if (store.spaces.length === 0) {
    void vscode.window.showInformationMessage("Dispatch: nothing to export yet.");
    return;
  }
  const target = await vscode.window.showSaveDialog({
    title: "Export Dispatch spaces",
    filters: { JSON: ["json"] },
    defaultUri: vscode.Uri.file("dispatch-export.json"),
  });
  if (!target) {
    return;
  }
  const payload = buildExport(store.snapshot, new Date().toISOString());
  await vscode.workspace.fs.writeFile(
    target,
    new TextEncoder().encode(JSON.stringify(payload, null, 2) + "\n")
  );
  void vscode.window.showInformationMessage(
    "Dispatch: exported. Secret values were left out, so this file is safe to commit."
  );
}

async function importSpaces(store: Store): Promise<void> {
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
    for (const space of store.spaces) {
      const variables = await store.withSecrets(space.id);
      if (variables.some((v: Variable) => v.secret && v.value === "")) {
        await editVariables(store, space.id, space.name);
      }
    }
  }
}

export function deactivate(): void {
  // Nothing to unwind — every disposable is registered on the extension context.
}
