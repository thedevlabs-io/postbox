// ABOUTME: Merges the edits of a Variables tab into what is saved by now.
// ABOUTME: A tab can stay open for days, and another window can save the same scope in the meantime.

import type { Variable } from "./types";

/**
 * Only what changed between `loaded` and `edited` replaces what is in `saved`.
 * The page of the tab runs this function too, so it must not use anything outside of it.
 */
export function applyEdits(loaded: Variable[], edited: Variable[], saved: Variable[]): Variable[] {
  // In the tab, a name can have spaces around it.
  const find = (variables: Variable[], key: string): Variable | undefined =>
    variables.find((v) => v.key.trim() === key.trim());
  const result: Variable[] = [];
  for (const variable of edited) {
    const before = find(loaded, variable.key);
    const untouched = before?.value === variable.value && before.secret === variable.secret;
    const kept = untouched ? find(saved, variable.key) : variable;
    if (kept) {
      result.push(kept);
    }
  }
  const addedElsewhere = saved.filter((v) => !find(loaded, v.key) && !find(edited, v.key));
  return [...result, ...addedElsewhere];
}
