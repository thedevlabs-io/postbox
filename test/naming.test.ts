// ABOUTME: Tests for requests that name themselves after their URL.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { nameAfterEdit, nameFromUrl } from "../src/core/naming";

test("a request is named after its path, or its host while there is no path", () => {
  assert.equal(nameFromUrl("https://api.example/v1/users/{{id}}?page=1"), "/v1/users/{{id}}");
  assert.equal(nameFromUrl("{{base}}/users/"), "/users");
  assert.equal(nameFromUrl("https://api.example/"), "api.example");
});

test("the name follows the URL until someone types a name", () => {
  assert.equal(nameAfterEdit("Untitled", "", "https://api.example/a"), "/a");
  assert.equal(nameAfterEdit("/a", "https://api.example/a", "https://api.example/ab"), "/ab");
  assert.equal(nameAfterEdit("/a", "https://api.example/a", ""), "Untitled");
  assert.equal(
    nameAfterEdit("List users", "https://api.example/a", "https://api.example/ab"),
    "List users"
  );
});
