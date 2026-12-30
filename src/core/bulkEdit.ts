// ABOUTME: Bulk Edit: the rows of a table as lines of text, "key:value", with "//" before a row that is off.
// ABOUTME: It shows what was typed, so a variable stays {{name}} here. Also keeps descriptions when rows are replaced.

import type { KeyValue } from "./types";

/** A colon ends the key, so one inside of a key needs a backslash. */
const writtenKey = (key: string): string => key.replace(/[\\:]/g, "\\$&");
const typedKey = (key: string): string => key.replace(/\\([\\:])/g, "$1");

/** A row can hold a line break when it comes from an import. Here it would start another row. */
const oneLine = (text: string): string => text.replace(/\s*[\r\n]+\s*/g, " ");

const isBlank = ({ key, value, description }: KeyValue): boolean =>
  [key, value, description ?? ""].every((text) => text === "");

function lineOf({ key, value, enabled }: KeyValue): string {
  return oneLine(`${enabled ? "" : "// "}${writtenKey(key)}:${value}`);
}

export function rowsToText(rows: KeyValue[]): string {
  return rows.filter((row) => !isBlank(row)).map(lineOf).join("\n");
}

function parseLine(line: string): KeyValue {
  const [, off, rest] = /^\s*(\/\/)?\s*([^]*)$/.exec(line) ?? [];
  // The first colon that has no backslash before it.
  const key = /^(?:\\[\\:]|[^:])*/.exec(rest)?.[0] ?? "";
  return {
    key: typedKey(key.trim()),
    value: rest.slice(key.length + 1).trim(),
    enabled: off === undefined,
  };
}

/** `previous` is what the text was made from. A line that is as it was gives the same row again. */
export function textToRows(text: string, previous: KeyValue[]): KeyValue[] {
  const unused = previous.filter((row) => !isBlank(row));
  const rows = text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const at = unused.findIndex((row) => lineOf(row) === line);
      return at < 0 ? parseLine(line) : unused.splice(at, 1)[0];
    });
  const isNew = (row: KeyValue): boolean => !previous.includes(row);
  const described = withDescriptions(unused, rows.filter(isNew));
  return rows.map((row) => (isNew(row) ? (described.shift() ?? row) : row));
}

/**
 * New rows with the descriptions of the ones that they replace. An address and a line of
 * text can't hold a description. The same key counts first. Then the same place does, if as
 * many rows are there as before, because a key can be changed too.
 */
export function withDescriptions(previous: KeyValue[], next: KeyValue[]): KeyValue[] {
  const unused: (KeyValue | undefined)[] = [...previous];
  const take = (at: number): KeyValue | undefined => {
    const [row] = at < 0 ? [] : unused.splice(at, 1, undefined);
    return row;
  };
  const sameKey = next.map((row) => take(unused.findIndex((old) => old?.key === row.key)));
  return next.map((row, i) => {
    const old = sameKey[i] ?? (previous.length === next.length ? take(i) : undefined);
    return old?.description ? { ...row, description: old.description } : row;
  });
}
