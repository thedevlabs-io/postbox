// ABOUTME: Tests that run the whole extension against a stand-in for VS Code.
// ABOUTME: They cover the first run and what happens to the name of an open request.

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionContext } from "vscode";
import { activate } from "../src/extension";
import type { Workspace } from "../src/core/types";
import { answers, commands, install, nextTab, shown, tabs, trees, type WebviewTab } from "./support/vscode";

let folder: string;
let context: ExtensionContext;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "postbox-test-"));
  context = install(folder);
  answers.length = shown.length = tabs.length = 0;
});
afterEach(() => rm(folder, { recursive: true }));

const saved = async (): Promise<Workspace> =>
  JSON.parse(await readFile(join(folder, "workspace.json"), "utf8")) as Workspace;

/** Accept the welcome and name the space. */
async function firstRun(): Promise<WebviewTab> {
  answers.push("Create a space", "Billing");
  const tab = nextTab();
  await activate(context);
  return tab;
}

test("the first run creates a space and opens a request in it", async () => {
  const tab = await firstRun();
  assert.equal(tab.title, "Untitled");
  const { spaces, requests } = await saved();
  assert.deepEqual(spaces.map((space) => space.name), ["Billing"]);
  assert.deepEqual(requests.map((request) => request.name), ["Untitled"]);
});

test("the welcome shows once, and never to someone with saved requests", async () => {
  await activate(context);
  await activate(context);
  assert.deepEqual(shown, ["Welcome to Postbox"]);

  answers.push("Billing");
  await commands.executeCommand("postbox.newSpace");
  shown.length = 0;
  await activate(install(folder));
  assert.deepEqual(shown, []);
});

test("a new request without a space creates the space first", async () => {
  await activate(context);
  answers.push("Billing");
  await commands.executeCommand("postbox.newRequest");
  const { spaces, requests } = await saved();
  assert.equal(requests[0].spaceId, spaces[0].id);
});

test("a name from the sidebar survives the next key typed in the open tab", async () => {
  const tab = await firstRun();
  const [request] = (await saved()).requests;
  const type = (url: string) => tab.send({ type: "change", request: { ...request, url } });
  type("https://api.example/v1/users");
  assert.equal(tab.title, "/v1/users");

  const spaces = trees.get("postbox.spaces");
  const [requestNode] = spaces?.getChildren(spaces.getChildren()[0]) ?? [];
  answers.push("List users");
  await commands.executeCommand("postbox.rename", requestNode);
  assert.equal(tab.title, "List users");

  type("https://api.example/v1/users/1");
  // Nothing waits for what the tab saves, but the next command has to.
  await commands.executeCommand("postbox.newRequest");
  const [afterwards] = (await saved()).requests;
  assert.equal(afterwards.url, "https://api.example/v1/users/1");
  assert.equal(afterwards.name, "List users");
});
