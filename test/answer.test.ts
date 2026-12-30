// ABOUTME: Tests for how an answer is read: its cookies, its kind, the lines of its body and the file of it.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyTypeOf, fileNameFor, isBinary } from "../src/core/bodyType";
import { cookiesIn } from "../src/core/cookies";
import { prettyLines, textOf, type Line } from "../src/core/pretty";
import { redactBytes, redactor } from "../src/core/redact";

const text = (lines: Line[]): string => lines.map(textOf).join("\n");
const folds = (lines: Line[]): [number, number][] =>
  lines.flatMap(({ foldsTo }, i): [number, number][] => (foldsTo === undefined ? [] : [[i, foldsTo]]));

test("cookies are read with their attributes, and what is none is left out", () => {
  const headers: [string, string][] = [
    ["Set-Cookie", "sid=a=b; Path=/; HttpOnly; Secure; SameSite=Lax; Expires=Wed, 30 Dec 2026 10:00:00 GMT"],
    ["set-cookie", " theme = dark ;Max-Age=60; Domain=api.example; expires=never"],
    ["set-cookie", "=nameless"],
    ["set-cookie", ""],
    ["x-cookie", "no=1"],
  ];
  const none = { domain: "", path: "", expires: "", httpOnly: false, secure: false, sameSite: "" };
  assert.deepEqual(cookiesIn(headers), [
    {
      name: "sid",
      value: "a=b",
      domain: "",
      path: "/",
      expires: "Wed, 30 Dec 2026 10:00:00 GMT",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
    },
    { ...none, name: "theme", value: "dark", domain: "api.example", expires: "in 60 s" },
  ]);
});

test("the kind of a body comes from its header, or else from its start", () => {
  assert.equal(bodyTypeOf("application/problem+json; charset=utf-8", ""), "JSON");
  assert.equal(bodyTypeOf("application/xhtml+xml", ""), "HTML");
  assert.equal(bodyTypeOf("image/svg+xml", ""), "XML");
  assert.equal(bodyTypeOf("text/plain", ' {"a":1}'), "JSON");
  assert.equal(bodyTypeOf("", "\n<!DOCTYPE html>"), "HTML");
  assert.equal(bodyTypeOf("", "hello"), "Text");
  assert.ok(isBinary("image/png") && isBinary("application/pdf"));
  assert.ok(!isBinary("image/svg+xml") && !isBinary("application/json"));
});

test("a file is named after its kind", () => {
  const named = (type: string, body = ""): string => fileNameFor(type, body);
  assert.deepEqual(
    [named("application/json"), named("image/jpeg"), named("image/svg+xml"), named("application/pdf")],
    ["response.json", "response.jpg", "response.svg", "response.pdf"]
  );
  assert.deepEqual(
    [named("application/octet-stream"), named("text/csv"), named("", "hello"), named("text/../../x")],
    ["response.bin", "response.csv", "response.txt", "response.txt"]
  );
});

test("JSON is laid out like JSON.stringify does it, with its folds", () => {
  const value = { a: [], b: {}, c: [1, [2, { d: 'say "hi", {x}' }]], e: null, "f:g": true };
  const lines = prettyLines(JSON.stringify(value), "JSON");
  assert.equal(text(lines), JSON.stringify(value, null, 2));
  assert.deepEqual(folds(lines), [[0, 14], [3, 11], [5, 10], [7, 9]]);
});

test("a long number keeps its digits", () => {
  assert.equal(text(prettyLines('{"id":1234567890123456789,"n":-1.0e+5}', "JSON")), '{\n  "id": 1234567890123456789,\n  "n": -1.0e+5\n}');
});

test("what is cut off or no JSON is shown as it is", () => {
  assert.equal(text(prettyLines('{"a": [1, 2', "JSON")), '{"a": [1, 2');
  assert.equal(text(prettyLines("7", "JSON")), "7");
});

test("XML has a line for each element", () => {
  const xml = '<?xml version="1.0"?><!-- two --><list n="a > b"><item>one</item><item/><empty></empty></list>';
  const lines = prettyLines(xml, "XML");
  assert.equal(
    text(lines),
    [
      '<?xml version="1.0"?>',
      "<!-- two -->",
      '<list n="a > b">',
      "  <item>one</item>",
      "  <item/>",
      "  <empty></empty>",
      "</list>",
    ].join("\n")
  );
  assert.deepEqual(folds(lines), [[2, 6]]);
});

test("HTML keeps scripts and preformatted text, and closes nothing that can't be closed", () => {
  const html = "<!doctype html><p>a<br>b<img src=x></p><script>if (a<b) { '</p>' }</script><pre>  x\n   y</pre></div>";
  const out = text(prettyLines(html, "HTML"));
  assert.ok(out.includes("<script>if (a<b) { '</p>' }</script>"), out);
  assert.ok(out.includes("   y"), out);
  assert.ok(out.includes("  <br>\n  b\n  <img src=x>\n</p>"), out);
  assert.ok(out.endsWith("</div>"), out);
});

test("markup loses no text, whatever it looks like", () => {
  const letters = (s: string): string => s.replace(/\s+/g, "");
  for (const broken of ["<a", "a < b > c", "<a href='x>y</a>", "</b></b>", "<!DOCTYPE x [<!ENTITY a 'b'>]><x>&a;</x>", "<style>a{}"]) {
    for (const type of ["XML", "HTML"] as const) {
      assert.equal(letters(text(prettyLines(broken, type))), letters(broken), `${type} ${broken}`);
    }
  }
});

test("a big answer is laid out quickly", () => {
  const rows = Array.from({ length: 6000 }, (_, id) => ({ id, name: "A name", tags: ["a", "b"], ok: true }));
  const started = Date.now();
  prettyLines(JSON.stringify(rows), "JSON");
  prettyLines(rows.map(({ name }) => `<li class="x">${name}<b>${name}</b></li>`).join(""), "HTML");
  // What could keep a careless parser busy for minutes.
  for (const part of ["<", "<a ", "<!--", '<a "', "<a '", "<!x[", "<x>", "</x>", "<x></y>", "<?", "<![CDATA["]) {
    prettyLines(part.repeat(100_000), "HTML");
  }
  prettyLines(`<a${" ".repeat(200_000)}b>`, "HTML");
  prettyLines("[".repeat(50_000) + "]".repeat(50_000), "JSON").map(textOf);
  assert.ok(Date.now() - started < 3000, `${Date.now() - started} ms`);
});

test("a file of an answer holds no secret, and otherwise every byte", async () => {
  const redact = redactor({
    globals: [],
    space: [
      { key: "token", value: "s3cret-token", secret: true },
      { key: "pw", value: "pässwörd", secret: true },
    ],
  });
  const picture = Buffer.from(Array.from({ length: 512 }, (_, i) => i % 256));
  assert.equal(await redactBytes(picture, redact), picture);
  const echoed = Buffer.concat([picture, Buffer.from('{"t":"s3cret-token","p":"pässwörd"}'), picture]);
  const file = await redactBytes(echoed, redact);
  assert.ok(file.equals(Buffer.concat([picture, Buffer.from('{"t":"{{token}}","p":"{{pw}}"}'), picture])));
  const onTheBorder = Buffer.from("-".repeat(1024 * 1024 - 5) + "s3cret-token");
  assert.ok(!(await redactBytes(onTheBorder, redact)).includes("s3cret"));
});

test("a file has no secret in it, whatever its letters and its encoding", async () => {
  for (const value of ["p\u00e4\"ss1w\u00f6rt", "Gr\u00fc\u00dfe\\1234/abc&x", "plain-s3cret", "\u{1f600}\"s3cret"]) {
    const redact = redactor({ globals: [], space: [{ key: "t", value, secret: true }] });
    const escaped = value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    for (const [text, clean] of [
      [JSON.stringify({ a: value, b: "\u00e9" }), JSON.stringify({ a: "{{t}}", b: "\u00e9" })],
      [`<p>${escaped}</p>`, "<p>{{t}}</p>"],
      [`\u00e9 ${encodeURIComponent(value)}`, "\u00e9 {{t}}"],
    ]) {
      assert.equal((await redactBytes(Buffer.from(text), redact)).toString(), clean);
    }
    const wide = await redactBytes(Buffer.from(`\ufeffa ${value} b`, "utf16le"), redact);
    assert.equal(wide.toString("utf16le"), "\ufeffa {{t}} b");
    const swapped = await redactBytes(Buffer.from(`a ${value} b`, "utf16le").swap16(), redact);
    assert.equal(swapped.swap16().toString("utf16le"), "a {{t}} b");
  }
});

test("a long file is searched in parts, and nothing between them is lost", async () => {
  const redact = redactor({ globals: [], space: [{ key: "t", value: "s3cret-value", secret: true }] });
  const part = 1024 * 1024;
  for (const at of [part - 12, part - 5, part - 1, part, part + 1]) {
    const text = "x".repeat(at) + "s3cret-value" + "y".repeat(part + 7) + "s3cret-value";
    const file = await redactBytes(Buffer.from(text), redact);
    assert.equal(file.toString(), text.replaceAll("s3cret-value", "{{t}}"));
  }
});
