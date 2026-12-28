// ABOUTME: A window that still runs version 0.2.0, as far as its files go.
// ABOUTME: It loads a file once, changes its memory, and writes all of it back without a look at the file.

import { readFile, writeFile } from "node:fs/promises";

export class OldWindow<T> {
  private constructor(
    private readonly file: string,
    private readonly memory: T
  ) {}

  static async open<T>(file: string): Promise<OldWindow<T>> {
    return new OldWindow(file, JSON.parse(await readFile(file, "utf8")) as T);
  }

  async save(edit: (memory: T) => void): Promise<void> {
    edit(this.memory);
    await writeFile(this.file, JSON.stringify(this.memory, null, 2));
  }
}
