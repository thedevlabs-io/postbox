// ABOUTME: Tests that nothing saved gets lost: two windows on the same files, and damaged files.
// ABOUTME: Run with `npm test`. A store stands for a window.

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionContext } from "vscode";
import { saveRequest } from "../src/commands/spaces";
import { applyEdits } from "../src/core/variableEdits";
import type { HistoryEntry, RequestDef, Variable, Workspace } from "../src/core/types";
import { GLOBAL_SCOPE, Store } from "../src/storage/store";
import { install } from "./support/vscode";

let folder: string;
let context: ExtensionContext;
let first: Store;
let second: Store;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "postbox-test-"));
  context = install(folder);
  first = new Store(context);
  second = new Store(context);
  await Promise.all([first.load(), second.load()]);
});
afterEach(() => rm(folder, { recursive: true }));

const file = (name: string): string => join(folder, name);
const saved = async (): Promise<Workspace> =>
  JSON.parse(await readFile(file("workspace.json"), "utf8")) as Workspace;

const plain = (key: string, value: string): Variable => ({ key, value, secret: false });

const call = (id: string): HistoryEntry => ({
  id,
  at: 0,
  spaceName: "",
  name: id,
  method: "GET",
  url: "https://api.example/",
  requestHeaders: [],
  requestBody: "",
});

test("what one window saved survives when another window saves", async () => {
  const billing = await first.addSpace("Billing");
  await second.addSpace("Internal");
  await first.addRequest(billing.id, "Create invoice");
  await second.addHistory(call("from the second"));
  await first.addHistory(call("from the first"));

  const { spaces, requests } = await saved();
  assert.deepEqual(spaces.map((space) => space.name), ["Billing", "Internal"]);
  assert.deepEqual(requests.map((request) => request.name), ["Create invoice"]);
  assert.deepEqual(first.historyEntries.map((e) => e.id), ["from the first", "from the second"]);
});

test("two windows that save at the same moment both keep their change", async () => {
  await Promise.all([first.addSpace("Billing"), second.addSpace("Internal")]);
  const names = (await saved()).spaces.map((space) => space.name);
  assert.deepEqual(names.sort(), ["Billing", "Internal"]);
});

test("a tab with an old version does not save over what another window saved", async () => {
  const space = await first.addSpace("Billing");
  const request = await first.addRequest(space.id, "Create invoice");
  await second.load();
  const reloaded: string[] = [];
  second.onDidChangeElsewhere((ids) => reloaded.push(...ids));

  const type = (window: Store, change: Partial<RequestDef>) =>
    window.updateRequest(request.id, () => ({ ...request, ...change }));
  await type(first, { url: "https://api.example/invoices" });
  await type(second, { method: "POST" });

  assert.equal((await saved()).requests[0].url, "https://api.example/invoices");
  assert.deepEqual(reloaded, [request.id]);

  await type(second, { url: "https://api.example/invoices/1" });
  assert.equal((await saved()).requests[0].url, "https://api.example/invoices/1");
});

test("a key typed while a new name is being saved does not undo the name", async () => {
  const space = await first.addSpace("Billing");
  const request = await first.addRequest(space.id, "Untitled");
  const renaming = first.rename(request.id, "List users");
  await saveRequest(first, request.id, () => ({ ...request, url: "https://api.example/users" }));
  await renaming;
  const [{ name, url }] = (await saved()).requests;
  assert.deepEqual([name, url], ["List users", "https://api.example/users"]);
});

test("only the edits of a Variables tab are applied", () => {
  const loaded = [plain("a", "1"), plain("b", "2"), plain("c", "3")];
  const edited = [plain("a", "1"), plain("b", "edited"), plain("d", "added here")];
  const now = [plain("a", "changed elsewhere"), plain("b", "2"), plain("c", "3"), plain("e", "added elsewhere")];
  assert.deepEqual(applyEdits(loaded, edited, now), [
    plain("a", "changed elsewhere"),
    plain("b", "edited"),
    plain("d", "added here"),
    plain("e", "added elsewhere"),
  ]);
});

test("a damaged file is reported and left as it is", async () => {
  await first.addSpace("Billing");
  const whole = await readFile(file("workspace.json"), "utf8");
  const damaged = whole.slice(0, -20);
  await writeFile(file("workspace.json"), damaged);

  const later = new Store(context);
  await assert.rejects(later.load(), /can't be read.*workspace\.json/);
  await assert.rejects(later.addSpace("Written over it"), /can't be read/);
  assert.equal(await readFile(file("workspace.json"), "utf8"), damaged);

  await writeFile(file("workspace.json"), whole);
  await later.load();
  assert.deepEqual(later.spaces.map((space) => space.name), ["Billing"]);
});

test("a file that can't be opened does not count as empty", async (t) => {
  await first.addSpace("Billing");
  const denied = t.mock.method(fs, "readFileSync", () => {
    throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
  });
  await assert.rejects(second.addSpace("Written over it"), /EACCES/);
  denied.mock.restore();
  assert.deepEqual((await saved()).spaces.map((space) => space.name), ["Billing"]);
});

test("a damaged history leaves the requests usable, and can be cleared", async () => {
  await first.addSpace("Billing");
  await writeFile(file("history.json"), "[{");

  const later = new Store(context);
  await assert.rejects(later.load(), /history\.json/);
  assert.equal(later.spaces.length, 1);
  await assert.rejects(later.addHistory(call("lost")), /history\.json/);
  await later.clearHistory();
  await later.addHistory(call("kept"));
  assert.deepEqual(later.historyEntries.map((e) => e.id), ["kept"]);
});

test("a history that is cleared is gone here, in the file and in its backup", async () => {
  await first.addHistory(call("private"));
  await first.clearHistory();
  assert.deepEqual(first.historyEntries, []);
  for (const name of ["history.json", "history.backup.json"]) {
    assert.equal(await readFile(file(name), "utf8"), "[]\n");
  }
});

test("a save that breaks off leaves the last saved file whole", async (t) => {
  await first.addSpace("Billing");
  t.mock.method(fs, "renameSync", () => {
    throw new Error("the power went out");
  });
  await assert.rejects(first.addSpace("Never saved"), /power/);
  assert.deepEqual((await saved()).spaces.map((space) => space.name), ["Billing"]);
});

test("a save puts new files in place, and writes into neither of the old ones", async () => {
  const files = () =>
    Promise.all(["workspace.json", "workspace.backup.json"].map(async (name) => (await lstat(file(name))).ino));
  await first.addSpace("Billing");
  const before = await files();
  await first.addSpace("Internal");
  (await files()).forEach((now, i) => assert.notEqual(now, before[i]));
});

const locked = Object.assign(new Error("EPERM: operation not permitted"), { code: "EPERM" });

test("a file that another program holds for a moment is saved all the same", async (t) => {
  const refused = new Set<string>();
  const { renameSync } = fs;
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    if (!refused.has(to)) {
      refused.add(to);
      throw locked;
    }
    renameSync(from, to);
  });
  await first.addSpace("Billing");
  assert.deepEqual([...refused], [file("workspace.json"), file("workspace.backup.json")]);
  const backup = await readFile(file("workspace.backup.json"), "utf8");
  assert.equal(await readFile(file("workspace.json"), "utf8"), backup);
  assert.match(backup, /Billing/);
});

test("a backup that can't be put in place is told, and what was saved shows all the same", async (t) => {
  const { renameSync } = fs;
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    if (to === file("workspace.backup.json")) {
      throw locked;
    }
    renameSync(from, to);
  });
  const shown: number[] = [];
  first.onDidChange(() => shown.push(first.spaces.length));
  await assert.rejects(first.addSpace("Billing"), /EPERM/);
  assert.equal((await saved()).spaces.length, 1);
  assert.deepEqual(shown, [1]);
});

test("a file that disappears comes back, whether a window is open or not", async () => {
  await first.addSpace("Billing");
  await rm(file("workspace.json"));
  await first.addSpace("Internal");
  assert.deepEqual((await saved()).spaces.map((space) => space.name), ["Billing", "Internal"]);

  await rm(file("workspace.json"));
  await new Store(context).load();
  assert.deepEqual((await saved()).spaces.map((space) => space.name), ["Billing", "Internal"]);
});

test("a save that comes too late leaves no draft behind", async () => {
  const space = await first.addSpace("Billing");
  const { id } = await first.addRequest(space.id, "Untitled");
  await second.load();
  const type = (window: Store, url: string) => window.updateRequest(id, (now) => ({ ...now, url }));
  await Promise.all([type(first, "/first"), type(second, "/second")]);
  assert.deepEqual((await readdir(folder)).sort(), ["workspace.backup.json", "workspace.json"]);
});

test("the drafts that a crash left behind go after a day, and nothing else does", async () => {
  await first.addSpace("Billing");
  await mkdir(file("synced"));
  await rename(file("workspace.json"), file("synced/requests.json"));
  await symlink("synced/requests.json", file("workspace.json"));
  const ending = (id: number) => `.postbox-${id}f8fad5b-d9cb-469f-a165-70867728950e.tmp`;
  const twoDaysAgo = Date.now() / 1000 - 2 * 24 * 60 * 60;
  const add = async (name: string) => {
    await writeFile(file(name), "typed keys");
    await utimes(file(name), twoDaysAgo, twoDaysAgo);
  };
  const drafts = ["synced/requests.json", "workspace.backup.json", "history.json", "history.backup.json"];
  await Promise.all(drafts.map((name) => add(name + ending(1))));
  const others = [
    "synced/requests.json.tmp",
    `synced/requests.json${ending(1)}.txt`,
    `synced/my-requests.json${ending(1)}`,
    `synced/workspace.json${ending(1)}`,
    `synced/settings.json${ending(1)}`,
    `history.json${ending(1).replace("postbox-", "")}`,
  ];
  await Promise.all(others.map(add));
  const inUse = `synced/requests.json${ending(2)}`;
  await writeFile(file(inUse), "a window saves right now");
  await mkdir(file(`history.json${ending(3)}`));
  await utimes(file(`history.json${ending(3)}`), twoDaysAgo, twoDaysAgo);

  new Store(context).removeOldDrafts();
  assert.deepEqual(
    (await readdir(folder, { recursive: true })).sort(),
    [
      ...others,
      inUse,
      `history.json${ending(3)}`,
      "synced",
      "synced/requests.json",
      "workspace.backup.json",
      "workspace.json",
    ].sort()
  );
});

test("a file that is a link stays one, and the save lands behind it", async () => {
  await first.addSpace("Billing");
  await rename(file("workspace.json"), file("synced.json"));
  await symlink("synced.json", file("workspace.json"));
  const later = new Store(context);
  await later.load();
  await later.addSpace("Internal");
  assert.ok((await lstat(file("workspace.json"))).isSymbolicLink());
  assert.match(await readFile(file("synced.json"), "utf8"), /Internal/);
});

test("a link into a folder that is not there does not stop the extension", async () => {
  await symlink("not-connected/workspace.json", file("workspace.json"));
  const later = new Store(context);
  await later.load();
  later.removeOldDrafts();
  assert.deepEqual(later.spaces, []);
});

test("variables of a space that another window deleted leave no secret behind", async () => {
  const space = await first.addSpace("Billing");
  await second.load();
  await first.deleteSpace(space.id);
  const token = { key: "token", value: "s3cret", secret: true };
  await assert.rejects(second.setVariables(space.id, () => [token]), /no longer exists/);
  assert.equal(await context.secrets.get(`postbox.secret.${space.id}.token`), undefined);
});

test("the variables of one space are saved in that space only", async () => {
  const billing = await first.addSpace("Billing");
  const internal = await first.addSpace("Internal");
  await first.setVariables(billing.id, () => [plain("base", "billing")]);
  await first.setVariables(internal.id, () => [plain("base", "internal")]);
  assert.deepEqual(await first.withSecrets(billing.id), [plain("base", "billing")]);
  assert.deepEqual(await first.withSecrets(internal.id), [plain("base", "internal")]);
});

test("an import brings the requests and the variables of a space", async () => {
  const { id: _id, spaceId: _spaceId, ...request } = await first.addRequest("other", "Create invoice");
  const variables = [plain("base", "https://api.example")];
  const [id] = await first.importSpaces([{ name: "Billing", variables, requests: [request] }], []);
  assert.deepEqual(await first.withSecrets(id), variables);
  assert.deepEqual(first.requestsIn(id).map(({ name }) => name), ["Create invoice"]);
});

test("an import adds globals, and keeps the value of a secret that is already there", async () => {
  const token = { key: "token", value: "s3cret", secret: true };
  await first.setVariables(GLOBAL_SCOPE, () => [token]);
  await first.importSpaces([], [{ ...token, value: "" }, plain("page", "1")]);
  assert.deepEqual(await first.withSecrets(GLOBAL_SCOPE), [token, plain("page", "1")]);
});

/** The two files as the released version 0.3.0 wrote them. */
async function filesOf030(): Promise<string[]> {
  const files = await Promise.all(
    ["workspace", "history"].map((name) => readFile(`test/data/${name}-0.3.0.json`, "utf8"))
  );
  await writeFile(file("workspace.json"), files[0]);
  await writeFile(file("history.json"), files[1]);
  return files;
}

test("what version 0.3.0 saved opens as it is, and a look at it changes no file", async () => {
  const [workspace, history] = await filesOf030();
  await first.load();
  assert.deepEqual(first.snapshot.requests, (JSON.parse(workspace) as Workspace).requests);
  assert.deepEqual(first.historyEntries, JSON.parse(history));
  assert.equal(await readFile(file("workspace.json"), "utf8"), workspace);
  assert.equal(await readFile(file("history.json"), "utf8"), history);
});

test("a change to one request of version 0.3.0 leaves the other one as it was", async () => {
  const before = JSON.parse((await filesOf030())[0]) as Workspace;
  await first.load();
  const [invoices, other] = before.requests;
  const params = [{ ...invoices.params[0], description: "Starts with 1" }];
  await first.updateRequest(invoices.id, (now) => ({ ...now, params }));
  const { requests, spaces } = await saved();
  assert.deepEqual(requests, [{ ...invoices, params }, other]);
  assert.deepEqual(spaces, before.spaces);
});

test("a second variable with the name of a secret does not take its value away", async () => {
  const token = { key: "token", value: "invented", secret: true };
  await first.setVariables(GLOBAL_SCOPE, () => [token, plain("token", "other")]);
  assert.deepEqual(await first.withSecrets(GLOBAL_SCOPE), [token, plain("token", "other")]);
});
