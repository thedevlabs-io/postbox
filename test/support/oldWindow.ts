// ABOUTME: A window that still runs version 0.2.0, as far as its files and the keychain go.
// ABOUTME: It loads a file once, changes its memory, and writes all of it back without a look at the file.

import { readFile, writeFile } from "node:fs/promises";
import type { SecretStorage } from "vscode";
import type { Variable, Workspace } from "../../src/core/types";

export class OldWindow<T> {
  private constructor(
    private readonly file: string,
    readonly memory: T
  ) {}

  static async open<T>(file: string): Promise<OldWindow<T>> {
    return new OldWindow(file, JSON.parse(await readFile(file, "utf8")) as T);
  }

  async save(edit: (memory: T) => void): Promise<void> {
    edit(this.memory);
    await writeFile(this.file, JSON.stringify(this.memory, null, 2));
  }
}

/** Its Variables tab with the globals. A save takes along every row, as it was when the tab was opened. */
export class OldVariablesTab {
  private constructor(
    private readonly window: OldWindow<Workspace>,
    private readonly keychain: SecretStorage,
    private readonly rows: Variable[]
  ) {}

  static async open(window: OldWindow<Workspace>, keychain: SecretStorage): Promise<OldVariablesTab> {
    const rows: Variable[] = [];
    for (const variable of window.memory.globals) {
      const value = variable.secret ? await keychain.get(`postbox.secret.global.${variable.key}`) : variable.value;
      rows.push({ ...variable, value: value ?? "" });
    }
    return new OldVariablesTab(window, keychain, rows);
  }

  async save(edit: (rows: Variable[]) => Variable[]): Promise<void> {
    const edited = edit(this.rows);
    const removed = this.window.memory.globals.filter(
      (old) => old.secret && !edited.some((row) => row.key === old.key && row.secret)
    );
    for (const { key } of removed) {
      await this.keychain.delete(`postbox.secret.global.${key}`);
    }
    for (const { key, value, secret } of edited) {
      const name = `postbox.secret.global.${key}`;
      await (secret && value !== "" ? this.keychain.store(name, value) : this.keychain.delete(name));
    }
    await this.window.save((memory) => {
      memory.globals = edited.map((row) => (row.secret ? { ...row, value: "" } : row));
    });
  }
}
