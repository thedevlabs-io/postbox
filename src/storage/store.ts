// ABOUTME: Persistence for spaces, requests and history, plus secret variable values.
// ABOUTME: Everything lives in the extension's global storage; secret values go to SecretStorage only.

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
import type { Scope } from "../core/vars";

const WORKSPACE_FILE = "workspace.json";
const HISTORY_FILE = "history.json";
const SECRET_PREFIX = "dispatch.secret.";
export const GLOBAL_SCOPE = "global";

function secretKey(scopeId: string, key: string): string {
  return `${SECRET_PREFIX}${scopeId}.${key}`;
}

export class Store {
  private data: Workspace = emptyWorkspace();
  private history: HistoryEntry[] = [];
  private counter = 0;

  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;

  constructor(private readonly context: vscode.ExtensionContext) {}

  private uri(file: string): vscode.Uri {
    return vscode.Uri.joinPath(this.context.globalStorageUri, file);
  }

  private async readJson<T>(file: string, fallback: T): Promise<T> {
    try {
      const bytes = await vscode.workspace.fs.readFile(this.uri(file));
      return JSON.parse(new TextDecoder().decode(bytes)) as T;
    } catch {
      return fallback;
    }
  }

  /**
   * All writes go through one chain. Requests save on every keystroke, so two
   * unserialised whole-file writes could otherwise land out of order and
   * persist the older state.
   */
  private queue: Promise<unknown> = Promise.resolve();

  private writeJson(file: string, value: unknown): Promise<void> {
    const work = async (): Promise<void> => {
      await vscode.workspace.fs.createDirectory(this.context.globalStorageUri);
      await vscode.workspace.fs.writeFile(
        this.uri(file),
        new TextEncoder().encode(JSON.stringify(value, null, 2))
      );
    };
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  async load(): Promise<void> {
    this.data = await this.readJson<Workspace>(WORKSPACE_FILE, emptyWorkspace());
    this.data.spaces ??= [];
    this.data.requests ??= [];
    this.data.globals ??= [];
    this.history = await this.readJson<HistoryEntry[]>(HISTORY_FILE, []);
    this.changed.fire();
  }

  private async persist(): Promise<void> {
    await this.writeJson(WORKSPACE_FILE, this.data);
    this.changed.fire();
  }

  /** Ids only need to be unique within this install, not globally. */
  private nextId(prefix: string): string {
    this.counter++;
    return `${prefix}-${Date.now().toString(36)}-${this.counter.toString(36)}`;
  }

  get spaces(): Space[] {
    return this.data.spaces;
  }

  get globals(): Variable[] {
    return this.data.globals;
  }

  requestsIn(spaceId: string): RequestDef[] {
    return this.data.requests.filter((r) => r.spaceId === spaceId);
  }

  request(id: string): RequestDef | undefined {
    return this.data.requests.find((r) => r.id === id);
  }

  space(id: string): Space | undefined {
    return this.data.spaces.find((s) => s.id === id);
  }

  async addSpace(name: string): Promise<Space> {
    const space: Space = { id: this.nextId("space"), name, variables: [] };
    this.data.spaces.push(space);
    await this.persist();
    return space;
  }

  async addRequest(spaceId: string, name: string): Promise<RequestDef> {
    const request: RequestDef = {
      id: this.nextId("req"),
      spaceId,
      name,
      method: "GET",
      url: "",
      params: [],
      headers: [],
      body: emptyBody(),
      auth: emptyAuth(),
    };
    this.data.requests.push(request);
    await this.persist();
    return request;
  }

  /** Add a request from a template — used by the first-run seed and by history replay. */
  async addRequestFrom(
    spaceId: string,
    template: Omit<RequestDef, "id" | "spaceId">
  ): Promise<RequestDef> {
    const request: RequestDef = { ...template, id: this.nextId("req"), spaceId };
    this.data.requests.push(request);
    await this.persist();
    return request;
  }

  async updateRequest(request: RequestDef): Promise<void> {
    const index = this.data.requests.findIndex((r) => r.id === request.id);
    if (index >= 0) {
      this.data.requests[index] = request;
      await this.persist();
    }
  }

  async rename(id: string, name: string): Promise<void> {
    const space = this.space(id);
    if (space) {
      space.name = name;
    }
    const request = this.request(id);
    if (request) {
      request.name = name;
    }
    await this.persist();
  }

  async deleteSpace(id: string): Promise<void> {
    this.data.spaces = this.data.spaces.filter((s) => s.id !== id);
    this.data.requests = this.data.requests.filter((r) => r.spaceId !== id);
    await this.persist();
  }

  async deleteRequest(id: string): Promise<void> {
    this.data.requests = this.data.requests.filter((r) => r.id !== id);
    await this.persist();
  }

  /**
   * Save variables for a space (or the globals). Secret values are written to
   * SecretStorage and blanked in the JSON, so the file on disk never holds one.
   */
  async setVariables(scopeId: string, variables: Variable[]): Promise<void> {
    const previous = scopeId === GLOBAL_SCOPE ? this.data.globals : (this.space(scopeId)?.variables ?? []);
    for (const old of previous) {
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
    if (scopeId === GLOBAL_SCOPE) {
      this.data.globals = stored;
    } else {
      const space = this.space(scopeId);
      if (space) {
        space.variables = stored;
      }
    }
    await this.persist();
  }

  /** Variables with secret values filled back in, for editing or for sending. */
  async withSecrets(scopeId: string): Promise<Variable[]> {
    const variables =
      scopeId === GLOBAL_SCOPE ? this.data.globals : (this.space(scopeId)?.variables ?? []);
    const filled: Variable[] = [];
    for (const variable of variables) {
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
    return this.history;
  }

  async addHistory(entry: HistoryEntry): Promise<void> {
    const max = vscode.workspace.getConfiguration().get<number>("dispatch.history.maxEntries", 100);
    this.history = [entry, ...this.history].slice(0, Math.max(1, max));
    await this.writeJson(HISTORY_FILE, this.history);
    this.changed.fire();
  }

  async clearHistory(): Promise<void> {
    this.history = [];
    await this.writeJson(HISTORY_FILE, this.history);
    this.changed.fire();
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
      await this.setVariables(space.id, incoming.variables);
      for (const request of incoming.requests) {
        this.data.requests.push({ ...request, id: this.nextId("req"), spaceId: space.id });
      }
      created.push(space.id);
    }
    if (globals.length) {
      const merged = [...(await this.withSecrets(GLOBAL_SCOPE))];
      for (const incoming of globals) {
        if (!merged.some((v) => v.key === incoming.key)) {
          merged.push(incoming);
        }
      }
      await this.setVariables(GLOBAL_SCOPE, merged);
    }
    await this.persist();
    return created;
  }

  /** A copy, so callers can't mutate the store's state by accident. */
  get snapshot(): Workspace {
    return JSON.parse(JSON.stringify(this.data)) as Workspace;
  }
}
