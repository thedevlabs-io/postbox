// ABOUTME: Tests for merging the edits of a Variables tab into what is saved by now.
// ABOUTME: The page of the tab runs the text of the function, so the tests do the same.

import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import type { Variable } from "../src/core/types";
import { applyEdits } from "../src/core/variableEdits";

const inThePage = runInNewContext(`(${applyEdits.toString()})`) as typeof applyEdits;
const v = (key: string, value: string): Variable => ({ key, value, secret: false });

test("what is typed in the tab stays, and everything else is what is saved now", () => {
  const loaded = [v("same", "1"), v("typed", "1"), v("removed", "1"), v("removedElsewhere", "1")];
  const edited = [v("same", "1"), v("typed", "2"), v("removedElsewhere", "1"), v("", "no name yet")];
  const saved = [v("same", "3"), v("typed", "3"), v("removed", "1"), v("addedElsewhere", "3")];
  assert.deepEqual(
    [...inThePage(loaded, edited, saved)],
    [v("same", "3"), v("typed", "2"), v("", "no name yet"), v("addedElsewhere", "3")]
  );
});

test("a variable that only becomes a secret is an edit too", () => {
  const secret = { ...v("token", "1"), secret: true };
  assert.deepEqual([...inThePage([v("token", "1")], [secret], [v("token", "1")])], [secret]);
});

test("spaces around a name make no other variable", () => {
  const typed = [v(" base ", "1")];
  assert.deepEqual([...inThePage([], typed, [v("base", "1")])], typed);
  assert.deepEqual([...inThePage([v("base", "1")], typed, [v("base", "2")])], [v("base", "2")]);
});
