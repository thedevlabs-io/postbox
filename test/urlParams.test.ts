// ABOUTME: Tests for keeping the URL bar and the params table in step.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { joinUrl, mergeFromUrl, splitUrl } from "../src/core/urlParams";
import type { KeyValue } from "../src/core/types";

const row = (key: string, value: string, enabled = true): KeyValue => ({ key, value, enabled });

test("a URL with no query splits to no params", () => {
  assert.deepEqual(splitUrl("https://api.example/users"), {
    base: "https://api.example/users",
    params: [],
  });
});

test("query pairs become rows", () => {
  const { base, params } = splitUrl("https://api.example/users?page=1&q=ada");
  assert.equal(base, "https://api.example/users");
  assert.deepEqual(params, [row("page", "1"), row("q", "ada")]);
});

test("placeholders survive both directions untouched", () => {
  const url = "{{base}}/users?id={{userId}}";
  const { base, params } = splitUrl(url);
  assert.equal(params[0].value, "{{userId}}");
  assert.equal(joinUrl(base, params), url);
});

test("a valueless param round trips without gaining an equals sign", () => {
  const { base, params } = splitUrl("https://api.example/x?debug");
  assert.deepEqual(params, [row("debug", "")]);
  assert.equal(joinUrl(base, params), "https://api.example/x?debug");
});

test("disabled and unnamed rows stay out of the URL", () => {
  const url = joinUrl("https://api.example/x", [
    row("a", "1"),
    row("b", "2", false),
    row("", "3"),
  ]);
  assert.equal(url, "https://api.example/x?a=1");
});

test("clearing every param drops the question mark", () => {
  assert.equal(joinUrl("https://api.example/x", []), "https://api.example/x");
  assert.equal(joinUrl("https://api.example/x", [row("a", "1", false)]), "https://api.example/x");
});

test("editing the URL keeps rows the URL cannot represent", () => {
  const existing = [row("a", "1"), row("b", "2", false), row("", "")];
  const merged = mergeFromUrl(existing, splitUrl("https://x/y?a=9").params);
  assert.deepEqual(merged, [row("a", "9"), row("b", "2", false), row("", "")]);
});

test("a param removed from the URL is removed from the table", () => {
  const merged = mergeFromUrl([row("a", "1"), row("b", "2")], splitUrl("https://x/y?a=1").params);
  assert.deepEqual(merged, [row("a", "1")]);
});

test("an empty query string is treated as no params", () => {
  assert.deepEqual(splitUrl("https://x/y?").params, []);
});
