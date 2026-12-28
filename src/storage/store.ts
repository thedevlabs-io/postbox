// ABOUTME: Persistence for spaces, requests and history, plus secret variable values.
// ABOUTME: Everything lives in the extension's global storage; secret values go to SecretStorage only.

import { isDeepStrictEqual } from "node:util";
import * as vscode from "vscode";
import {
  emptyAuth,
  emptyBody,
  emptyWorkspace,
  type HistoryEntry,
  type RequestDef,
  type Space,
  type Variable,
  type Workspace,
} from "../core/types";
import { stamp, takeOver, takeOverHistory } from "../core/olderVersion";
import type { Scope } from "../core/vars";
import { SharedFile } from "./sharedFile";

const SECRET_PREFIX = "postbox.secret.";
export const GLOBAL_SCOPE = "global";

function secretKey(scopeId: string, key: string): string {
  return `${SECRET_PREFIX}${scopeId}.${key}`;
}

export class Store {
  private readonly workspace: SharedFile<Workspace>;
  private readonly history: SharedFile<HistoryEntry[]>;
  private counter = 0;

  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;

  private readonly requestsChangedElsewhere = new vscode.EventEmitter<string[]>();
  /** The ids of the requests that another window changed or deleted. */
  readonly onDidChangeElsewhere = this.requestsChangedElsewhere.event;

  constructor(private readonly context: vscode.ExtensionContext) {
    const folder = context.globalStorageUri;
    this.workspace = new SharedFile(folder, "workspace", {
      revive: (saved): Workspace => ({
        ...emptyWorkspace(),
        ...(saved as Partial<Workspace> | undefined),
      }),
      stamp,
      takeOver,
    });
    this.history = new SharedFile(folder, "history", {
      revive: (saved) => (saved ?? []) as HistoryEntry[],
      stamp: (next) => next,
      takeOver: (mine, older) => this.newest(takeOverHistory(mine, older)),
    });
    this.workspace.onDidChange(() => this.changed.fire());
    this.history.onDidChange(() => this.changed.fire());
    this.workspace.onDidChangeElsewhere((before) => {
      const outdated = before.requests.filter((r) => !isDeepStrictEqual(r, this.request(r.id)));
      this.requestsChangedElsewhere.fire(outdated.map((r) => r.id));
    });
  }

  /** A damaged history must not hide the saved requests, nor the other way round. */
  async load(): Promise<void> {
    // The folder has to exist before VS Code can watch it.
    await vscode.workspace.fs.createDirectory(this.context.globalStorageUri);
    try {
      await this.workspace.restore();
    } finally {
      await this.history.restore();
    }
  }

  follow(onFailure: (err: unknown) => void): vscode.Disposable {
    return vscode.Disposable.from(
      this.workspace.follow(onFailure),
      this.history.follow(onFailure),
      // A new value of a secret changes no file.
      this.context.secrets.onDidChange(() => this.changed.fire())
    );
  }

  /** Ids only need to be unique within this install, not globally. */
  private nextId(prefix: string): string {
    this.counter++;
    return `${prefix}-${Date.now().toString(36)}-${this.counter.toString(36)}`;
  }

  get spaces(): Space[] {
    return this.workspace.value.spaces;
  }

  requestsIn(spaceId: string): RequestDef[] {
    return this.workspace.value.requests.filter((r) => r.spaceId === spaceId);
  }

  request(id: string): RequestDef | undefined {
    return this.workspace.value.requests.find((r) => r.id === id);
  }

  space(id: string): Space | undefined {
    return this.spaces.find((s) => s.id === id);
  }

  async addSpace(name: string): Promise<Space> {
    const space: Space = { id: this.nextId("space"), name, variables: [] };
    await this.workspace.change((saved) => ({ ...saved, spaces: [...saved.spaces, space] }));
    return space;
  }

  addRequest(spaceId: string, name: string): Promise<RequestDef> {
    return this.addRequestFrom(spaceId, {
      name,
      method: "GET",
      url: "",
      params: [],
      headers: [],
      body: emptyBody(),
      auth: emptyAuth(),
    });
  }

  /** Add a request from a template. History replay uses it. */
  async addRequestFrom(
    spaceId: string,
    template: Omit<RequestDef, "id" | "spaceId">
  ): Promise<RequestDef> {
    const request: RequestDef = { ...template, id: this.nextId("req"), spaceId };
    await this.workspace.change((saved) => ({ ...saved, requests: [...saved.requests, request] }));
    return request;
  }

  /**
   * `edit` gets the request as it is saved now. If another window saved it in the
   * meantime, that version stays, and an open tab gets it through `onDidChangeElsewhere`.
   */
  updateRequest(id: string, edit: (saved: RequestDef) => RequestDef): Promise<void> {
    return this.workspace.change((saved, before) => {
      const current = saved.requests.find((r) => r.id === id);
      const known = before.requests.find((r) => r.id === id);
      if (!current || !isDeepStrictEqual(current, known)) {
        return saved;
      }
      const edited = edit(current);
      if (isDeepStrictEqual(edited, current)) {
        return saved;
      }
      return { ...saved, requests: saved.requests.map((r) => (r === current ? edited : r)) };
    });
  }

  rename(id: string, name: string): Promise<void> {
    const renamed = <T extends Space | RequestDef>(items: T[]): T[] =>
      items.map((item) => (item.id === id ? { ...item, name } : item));
    return this.workspace.change((saved) => ({
      ...saved,
      spaces: renamed(saved.spaces),
      requests: renamed(saved.requests),
    }));
  }

  deleteSpace(id: string): Promise<void> {
    return this.workspace.change((saved) => ({
      ...saved,
      spaces: saved.spaces.filter((s) => s.id !== id),
      requests: saved.requests.filter((r) => r.spaceId !== id),
    }));
  }

  deleteRequest(id: string): Promise<void> {
    return this.workspace.change((saved) => ({
      ...saved,
      requests: saved.requests.filter((r) => r.id !== id),
    }));
  }

  private variablesIn(scopeId: string): Variable[] {
    return scopeId === GLOBAL_SCOPE
      ? this.workspace.value.globals
      : (this.space(scopeId)?.variables ?? []);
  }

  /** Names only, for the tabs. A value must never reach a webview that does not edit it. */
  variableNames(spaceId: string): string[] {
    return [...this.variablesIn(spaceId), ...this.variablesIn(GLOBAL_SCOPE)].map((v) => v.key);
  }

  /** Save variables for a space (or the globals). `edit` gets the ones that are saved now. */
  setVariables(scopeId: string, edit: (saved: Variable[]) => Variable[]): Promise<void> {
    return this.workspace.change(async (saved) => {
      if (scopeId !== GLOBAL_SCOPE && !this.space(scopeId)) {
        throw new Error("The space no longer exists.");
      }
      const variables = await this.storeSecrets(scopeId, edit(await this.withSecrets(scopeId)));
      if (scopeId === GLOBAL_SCOPE) {
        return { ...saved, globals: variables };
      }
      return {
        ...saved,
        spaces: saved.spaces.map((s) => (s.id === scopeId ? { ...s, variables } : s)),
      };
    });
  }

  /**
   * Secret values are written to SecretStorage and blanked in what is returned, so
   * the file on disk never holds one.
   */
  private async storeSecrets(scopeId: string, variables: Variable[]): Promise<Variable[]> {
    for (const old of this.variablesIn(scopeId)) {
      if (old.secret && !variables.some((v) => v.key === old.key && v.secret)) {
        await this.context.secrets.delete(secretKey(scopeId, old.key));
      }
    }
    const stored: Variable[] = [];
    for (const variable of variables) {
      if (variable.secret) {
        // An emptied secret must be revoked, not left behind for withSecrets to
        // keep handing back to every request.
        if (variable.value === "") {
          await this.context.secrets.delete(secretKey(scopeId, variable.key));
        } else {
          await this.context.secrets.store(secretKey(scopeId, variable.key), variable.value);
        }
        stored.push({ ...variable, value: "" });
      } else {
        await this.context.secrets.delete(secretKey(scopeId, variable.key));
        stored.push({ ...variable });
      }
    }
    return stored;
  }

  /** Variables with secret values filled back in, for editing or for sending. */
  async withSecrets(scopeId: string): Promise<Variable[]> {
    const filled: Variable[] = [];
    for (const variable of this.variablesIn(scopeId)) {
      filled.push(
        variable.secret
          ? { ...variable, value: (await this.context.secrets.get(secretKey(scopeId, variable.key))) ?? "" }
          : { ...variable }
      );
    }
    return filled;
  }

  async scopeFor(spaceId: string): Promise<Scope> {
    return {
      globals: await this.withSecrets(GLOBAL_SCOPE),
      space: await this.withSecrets(spaceId),
    };
  }

  get historyEntries(): HistoryEntry[] {
    return this.history.value;
  }

  private newest(entries: HistoryEntry[]): HistoryEntry[] {
    const max = vscode.workspace.getConfiguration().get<number>("postbox.history.maxEntries", 100);
    return entries.slice(0, Math.max(1, max));
  }

  addHistory(entry: HistoryEntry): Promise<void> {
    return this.history.change((saved) => this.newest([entry, ...saved]));
  }

  clearHistory(): Promise<void> {
    return this.history.replace([]);
  }

  newHistoryId(): string {
    return this.nextId("hist");
  }

  /** Used by import; returns the ids it created so the caller can reveal them. */
  async importSpaces(
    spaces: { name: string; variables: Variable[]; requests: Omit<RequestDef, "id" | "spaceId">[] }[],
    globals: Variable[]
  ): Promise<string[]> {
    const created: string[] = [];
    for (const incoming of spaces) {
      const space = await this.addSpace(incoming.name);
      await this.setVariables(space.id, () => incoming.variables);
      const requests = incoming.requests.map(
        (request): RequestDef => ({ ...request, id: this.nextId("req"), spaceId: space.id })
      );
      await this.workspace.change((saved) => ({
        ...saved,
        requests: [...saved.requests, ...requests],
      }));
      created.push(space.id);
    }
    if (globals.length) {
      await this.setVariables(GLOBAL_SCOPE, (saved) => [
        ...saved,
        ...globals.filter((incoming) => !saved.some((v) => v.key === incoming.key)),
      ]);
    }
    return created;
  }

  /** A copy, so callers can't mutate the store's state by accident. */
  get snapshot(): Workspace {
    return JSON.parse(JSON.stringify(this.workspace.value)) as Workspace;
  }
}
