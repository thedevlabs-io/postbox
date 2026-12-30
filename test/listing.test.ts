// ABOUTME: Tests that people outside can open every link of the Marketplace page.
// ABOUTME: The page is the README, and vsce resolves its relative links against the repo.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

/** The links of a page that lead nowhere: not https, and no file of the repo. */
const broken = (page: string): string[] =>
  [...page.matchAll(/\]\(([^)]+)\)/g)]
    .map(([, link]) => link)
    .filter((link) => !link.startsWith("https://") && !existsSync(link));

test("the listing names the public repo, and none of its links is broken", async () => {
  const manifest = JSON.parse(await readFile("package.json", "utf8")) as {
    repository?: { url?: string };
  };
  assert.equal(manifest.repository?.url, "git+https://github.com/thedevlabs-io/postbox.git");
  for (const page of ["README.md", "CHANGELOG.md"]) {
    assert.deepEqual(broken(await readFile(page, "utf8")), [], page);
  }
  assert.deepEqual(broken("[a](https://a.example) [b](LICENSE) [c](docs/gone.md)"), ["docs/gone.md"]);
});
