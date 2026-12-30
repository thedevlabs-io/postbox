// ABOUTME: The values of secret variables. They are in VS Code's secret storage and in no file.
// ABOUTME: Each has a backup there, because a window with version 0.2.0 saves its old copies over them.

import type { SecretStorage } from "vscode";
import { markOf } from "../core/olderVersion";

const nameOf = (scopeId: string, key: string): string => `postbox.secret.${scopeId}.${key}`;

/** Version 0.2.0 does not know this name, so it can't write over the backup. */
const backupNameOf = (scopeId: string, key: string): string =>
  `postbox.secret-backup.${scopeId}.${key}`;

/** What this version saved last. */
interface Backup {
  value: string;
  /** The marks of all values that were here so far. An empty text stands for no value. */
  known: string[];
}

interface Entry {
  /** An empty text when there is none. */
  saved: string;
  backup?: Backup;
}

const valueOf = ({ saved, backup }: Entry): string =>
  backup?.known.includes(markOf(saved)) ? backup.value : saved;

/**
 * On a desktop the storage is the keychain of the OS. In a browser it can belong to that one
 * browser, so another one finds the variable in the file and no value for it here.
 */
export class Secrets {
  constructor(private readonly keychain: SecretStorage) {}

  /**
   * An old window saves all variables of a scope at once, each as it was when its tab
   * was opened. So a value that was here before is an old copy. Only a new one is an edit.
   */
  async read(scopeId: string, key: string): Promise<string> {
    return valueOf(await this.load(scopeId, key));
  }

  async save(scopeId: string, key: string, value: string): Promise<void> {
    const entry = await this.load(scopeId, key);
    const { saved, backup } = entry;
    if (saved === value && backup?.value === value) {
      return;
    }
    // Nobody emptied it: there was no value to show. So whatever is left of it stays. A value
    // that is there and not shown is an old copy of a revoked one, and goes.
    if (value === "" && saved === "" && valueOf(entry) === "") {
      return;
    }
    const known = new Set([...(backup?.known ?? []), markOf(saved), markOf(value)]);
    const next: Backup = { value, known: [...known] };
    await this.keychain.store(backupNameOf(scopeId, key), JSON.stringify(next));
    // An emptied secret must be revoked, not left behind for every request.
    await (value === ""
      ? this.keychain.delete(nameOf(scopeId, key))
      : this.keychain.store(nameOf(scopeId, key), value));
  }

  async remove(scopeId: string, key: string): Promise<void> {
    await this.keychain.delete(nameOf(scopeId, key));
    await this.keychain.delete(backupNameOf(scopeId, key));
  }

  private async load(scopeId: string, key: string): Promise<Entry> {
    const saved = (await this.keychain.get(nameOf(scopeId, key))) ?? "";
    const backup = await this.keychain.get(backupNameOf(scopeId, key));
    return { saved, backup: backup === undefined ? undefined : (JSON.parse(backup) as Backup) };
  }
}
