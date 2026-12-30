// ABOUTME: Tests that everybody can open the links of the Marketplace page.
// ABOUTME: The page is the README, and vsce resolves its relative links against the repo.

import { test } from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

test("the listing names the public repo, and each relative link has a file", async () => {
  const manifest = JSON.parse(await readFile("package.json", "utf8")) as {
    repository?: { url?: string };
  };
  assert.equal(manifest.repository?.url, "git+https://github.com/thedevlabs-io/postbox.git");
  for (const page of ["README.md", "CHANGELOG.md"]) {
    for (const [, link] of (await readFile(page, "utf8")).matchAll(/\]\(([^)]+)\)/g)) {
      if (!/^(https:\/\/|#)/.test(link)) {
        await access(link);
      }
    }
  }
});
