// ABOUTME: The values of secret variables. They are in the keychain and in no file.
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

export class Secrets {
  constructor(private readonly keychain: SecretStorage) {}

  /**
   * An old window saves all variables of a scope at once, each as it was when its tab
   * was opened. So a value that was here before is an old copy. Only a new one is an edit.
   */
  async read(scopeId: string, key: string): Promise<string> {
    const { saved, backup } = await this.load(scopeId, key);
    return backup?.known.includes(markOf(saved)) ? backup.value : saved;
  }

  async save(scopeId: string, key: string, value: string): Promise<void> {
    const { saved, backup } = await this.load(scopeId, key);
    if (saved === value && backup?.value === value) {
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

  private async load(scopeId: string, key: string): Promise<{ saved: string; backup?: Backup }> {
    const saved = (await this.keychain.get(nameOf(scopeId, key))) ?? "";
    const backup = await this.keychain.get(backupNameOf(scopeId, key));
    return { saved, backup: backup === undefined ? undefined : (JSON.parse(backup) as Backup) };
  }
}
