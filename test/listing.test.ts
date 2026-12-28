// ABOUTME: Tests that the Marketplace page has no link into this private repo.
// ABOUTME: vsce also turns relative links into such links when package.json names a repository.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("people outside can open every link of the listing", async () => {
  const manifest = JSON.parse(await readFile("package.json", "utf8")) as Record<string, unknown>;
  assert.equal(manifest.repository, undefined);
  for (const page of ["package.json", "README.md", "CHANGELOG.md"]) {
    assert.doesNotMatch(await readFile(page, "utf8"), /github\.com\/thedevlabs-io\/postbox/, page);
  }
});
