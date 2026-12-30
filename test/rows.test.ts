// ABOUTME: Tests for Bulk Edit, and for descriptions that stay when an address or a text replaces the rows.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { rowsToText, textToRows, withDescriptions } from "../src/core/bulkEdit";
import type { KeyValue } from "../src/core/types";
import { mergeFromUrl, splitUrl } from "../src/core/urlParams";

const row = (key: string, value = "", rest: Partial<KeyValue> = {}): KeyValue => ({
  key,
  value,
  enabled: true,
  ...rest,
});

test("a row is a line, and one that is off starts with //", () => {
  const rows = [row("Accept", "text/html"), row("X-Team", "a: b", { enabled: false }), row("")];
  assert.equal(rowsToText(rows), "Accept:text/html\n// X-Team:a: b");
  assert.deepEqual(textToRows(" page : 2 \n\n//limit:10\nflag\n:x", []), [
    row("page", "2"),
    row("limit", "10", { enabled: false }),
    row("flag"),
    row("", "x"),
  ]);
});

test("a variable stays its name, and a secret has no way into the text", () => {
  assert.equal(rowsToText([row("Authorization", "Bearer {{api_token}}")]), "Authorization:Bearer {{api_token}}");
});

test("every row survives the way to text and back", () => {
  const rows = [
    row("a:b\\c", "C:\\temp", { description: "a path" }),
    row("//odd", " spaces ", { enabled: false }),
    row("lines", "one\ntwo", { description: "from an import" }),
    row("same", "1", { description: "first" }),
    row("same", "1", { description: "second" }),
    row("", "", { description: "only a note" }),
  ];
  assert.deepEqual(textToRows(rowsToText(rows), rows), rows);
  const typed = rowsToText([row("a:b\\c", "1")]);
  assert.deepEqual(textToRows(typed, []), [row("a:b\\c", "1")]);
});

test("an edited line keeps the description of its row", () => {
  const rows = [row("page", "1", { description: "from 1" }), row("limit", "10", { description: "at most 50" })];
  assert.deepEqual(textToRows("limit:20\npage:1", rows), [
    row("limit", "20", { description: "at most 50" }),
    rows[0],
  ]);
});

test("typing in the address keeps the descriptions of its params", () => {
  const rows = [
    row("id", "1", { description: "the user" }),
    row("page", "2", { description: "from 1" }),
    row("off", "x", { enabled: false, description: "not sent" }),
  ];
  const type = (url: string) => mergeFromUrl(rows, splitUrl(url).params).map((r) => [r.key, r.description]);
  assert.deepEqual(type("/?id=12&page=2"), [["id", "the user"], ["page", "from 1"], ["off", "not sent"]]);
  assert.deepEqual(type("/?i&page=2"), [["i", "the user"], ["page", "from 1"], ["off", "not sent"]]);
  assert.deepEqual(type("/?page=2"), [["page", "from 1"], ["off", "not sent"]]);
  assert.deepEqual(type("/?new=1&id=1&page=2"), [
    ["new", undefined],
    ["id", "the user"],
    ["page", "from 1"],
    ["off", "not sent"],
  ]);
});

test("a row without a description has no such field, so older data stays as it is", () => {
  assert.deepEqual(Object.keys(withDescriptions([row("a")], [row("a", "1")])[0]), ["key", "value", "enabled"]);
});
