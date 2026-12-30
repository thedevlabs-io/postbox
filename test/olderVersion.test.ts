// ABOUTME: Tests that a window which still runs version 0.2.0 takes nothing away, and loses nothing itself.
// ABOUTME: Run with `npm test`. A store stands for a window with this version.

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { copyFile, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import type { ExtensionContext } from "vscode";
import type { HistoryEntry, RequestDef, Variable, Workspace } from "../src/core/types";
import { SharedFile, UnreadableFile } from "../src/storage/sharedFile";
import { GLOBAL_SCOPE, Store } from "../src/storage/store";
import { OldVariablesTab, OldWindow } from "./support/oldWindow";
import { fileChanged, install, workspace, type Uri } from "./support/vscode";

let folder: string;
let context: ExtensionContext;

const file = (name: string): string => join(folder, name);
const saved = async (): Promise<Workspace> =>
  JSON.parse(await readFile(file("workspace.json"), "utf8")) as Workspace;

/** A window of this version, as it is right after its start. */
async function open(): Promise<Store> {
  const store = new Store(context);
  await store.load();
  return store;
}
const openOld = () => OldWindow.open<Workspace>(file("workspace.json"));

/** The name and the address of every request, as a window sees them that opens now. */
async function requests(): Promise<string[]> {
  return (await open()).snapshot.requests.map(({ name, url }) => `${name} ${url}`);
}

const type = (store: Store, id: string, url: string) =>
  store.updateRequest(id, (now) => ({ ...now, url }));
const typeInOld = (old: OldWindow<Workspace>, id: string, url: string) =>
  old.save((memory) => {
    memory.requests.filter((r) => r.id === id).forEach((r) => (r.url = url));
  });

const plain = (key: string, value: string): Variable => ({ key, value, secret: false });
const token = (value: string): Variable => ({ key: "token", value, secret: true });

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "postbox-test-"));
  context = install(folder);
  const request = (id: string) => ({ id, spaceId: "billing", name: id, url: "/", method: "GET" });
  const before = {
    version: 1,
    spaces: [{ id: "billing", name: "Billing", variables: [plain("base", "from 0.2.0")] }],
    requests: ["users", "orders", "invoices"].map(request) as RequestDef[],
    globals: [],
  };
  await writeFile(file("workspace.json"), JSON.stringify(before, null, 2));
});
afterEach(() => rm(folder, { recursive: true }));

test("an old window takes nothing away, also when no other window is open", async () => {
  const old = await openOld();
  const store = await open();
  await store.addRequest("billing", "refunds");
  await store.addSpace("Internal");
  await store.rename("billing", "Invoicing");
  const variables = [plain("base", "typed here"), plain("token", "typed here")];
  await store.setVariables("billing", () => variables);
  await type(store, "orders", "/typed-here");

  await typeInOld(old, "users", "/typed-there");
  assert.deepEqual(await requests(), [
    "users /typed-there",
    "orders /typed-here",
    "invoices /",
    "refunds ",
  ]);

  await old.save(({ spaces }) => spaces[0].variables.push(plain("page", "1")));
  await open();
  const [space, internal] = (await saved()).spaces;
  assert.deepEqual([space.name, internal.name], ["Invoicing", "Internal"]);
  assert.deepEqual(space.variables, [...variables, plain("page", "1")]);

  await old.save(({ spaces }) => (spaces[0].name = "Renamed there"));
  assert.deepEqual((await open()).spaces.map(({ name }) => name), ["Renamed there", "Internal"]);
});

test("nothing is written back while someone types in the old window", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const shared = new SharedFile<string[]>(context.globalStorageUri, "list", {
    revive: (saved) => (saved ?? []) as string[],
    stamp: (next) => next,
    takeOver: (mine, older) => [...mine, ...older],
  });
  await shared.change(() => ["here"]);
  shared.follow(assert.ifError);
  const onDisk = async () => JSON.parse(await readFile(file("list.json"), "utf8")) as string[];

  for (const typed of ["t", "there"]) {
    await writeFile(file("list.json"), JSON.stringify([typed]));
    fileChanged(file("list.json"));
    await shared.read();
    t.mock.timers.tick(999);
    await shared.read();
    assert.deepEqual(shared.value, ["here", typed]);
    assert.deepEqual(await onDisk(), [typed]);
  }
  t.mock.timers.tick(1);
  await shared.read();
  assert.deepEqual(await onDisk(), ["here", "there"]);

  const { ino } = await stat(file("list.json"));
  fileChanged(file("list.json"));
  await shared.read();
  t.mock.timers.tick(1000);
  await shared.read();
  assert.equal((await stat(file("list.json"))).ino, ino);
});

test("a file that another computer saved counts as it is", async () => {
  const elsewhere = await mkdtemp(join(folder, "other-computer-"));
  await copyFile(file("workspace.json"), join(elsewhere, "workspace.json"));
  await (await open()).addSpace("Internal");
  const other = new Store(install(elsewhere));
  await other.load();
  await other.deleteRequest("orders");
  await copyFile(join(elsewhere, "workspace.json"), file("workspace.json"));
  assert.deepEqual(await requests(), ["users /", "invoices /"]);
});

test("an old window that was opened later does not bring back what it had loaded", async () => {
  const store = await open();
  await type(store, "orders", "/first");
  const old = await openOld();
  await type(store, "orders", "/second");
  await typeInOld(old, "users", "/typed-there");
  assert.deepEqual(await requests(), ["users /typed-there", "orders /second", "invoices /"]);

  // The old window had seen this version, so its change replaces it.
  await typeInOld(await openOld(), "orders", "/third");
  assert.deepEqual(await requests(), ["users /typed-there", "orders /third", "invoices /"]);
});

test("a request that both windows change is kept twice", async () => {
  const old = await openOld();
  const store = await open();
  await type(store, "users", "/here");
  await type(store, "invoices", "/the same");
  await typeInOld(old, "invoices", "/the same");
  await typeInOld(old, "users", "/there");
  await store.load();
  await typeInOld(old, "users", "/there/1");
  await store.load();
  const twice = [
    "users /here",
    "orders /",
    "invoices /the same",
    "users (old window) /there/1",
  ];
  assert.deepEqual(await requests(), twice);

  const later = await openOld();
  await type(store, "users", "/here/2");
  await typeInOld(later, "users", "/there/2");
  assert.deepEqual(await requests(), [
    "users /here/2",
    ...twice.slice(1),
    "users (old window) /there/2",
  ]);
});

test("what is deleted here stays deleted, unless someone edits it in the old window", async () => {
  const old = await openOld();
  const store = await open();
  await store.deleteSpace("billing");
  await old.save(({ globals }) => globals.push(plain("page", "1")));
  assert.deepEqual((await open()).spaces, []);

  await typeInOld(old, "users", "/typed-there");
  assert.deepEqual(await requests(), ["users /typed-there"]);
  assert.deepEqual((await saved()).spaces.map((space) => space.name), ["Billing"]);

  await (await open()).deleteSpace("billing");
  await old.save(({ spaces }) => spaces[0].variables.push(plain("page", "2")));
  assert.deepEqual(await requests(), []);
  assert.deepEqual((await saved()).spaces.map((space) => space.name), ["Billing"]);

  await (await open()).deleteSpace("billing");
  await old.save(({ spaces }) => (spaces[0].name = "Renamed there"));
  assert.deepEqual((await open()).spaces.map((space) => space.name), ["Renamed there"]);
});

test("a change that is taken back in an old window is taken back here", async () => {
  const before = await openOld();
  const store = await open();
  await type(store, "orders", "/typed-here");
  for (const [old, id] of [
    [before, "users"],
    [await openOld(), "invoices"],
  ] as const) {
    await typeInOld(old, id, "/typo");
    await store.load();
    await typeInOld(old, id, "/");
  }
  assert.deepEqual(await requests(), ["users /", "orders /typed-here", "invoices /"]);
});

test("the calls of both windows stay, until someone clears the history", async () => {
  const call = (id: string, at: number) => ({ id, at }) as HistoryEntry;
  const ids = async () => (await open()).historyEntries.map((entry) => entry.id);
  const store = await open();
  await store.addHistory(call("first", 1));
  const old = await OldWindow.open<HistoryEntry[]>(file("history.json"));
  await store.addHistory(call("here", 3));
  await old.save((memory) => memory.unshift(call("there", 2)));
  assert.deepEqual(await ids(), ["here", "there", "first"]);

  await old.save((memory) => memory.splice(0));
  assert.deepEqual(await ids(), []);
});

test("a crash at any step of a save leaves everything that was saved before it", async (t) => {
  const old = await openOld();
  const store = await open();
  const { writeFile: write } = workspace.fs;
  const { renameSync: swap } = fs;
  const steps: string[] = [];
  let left = 0;
  const step = (name: string): void => {
    steps.push(name);
    assert.ok(left-- > 0, "the window died");
  };
  t.mock.method(workspace.fs, "writeFile", async (uri: Uri, content: Uint8Array) => {
    await write(uri, content.slice(0, 20));
    step("write");
    await write(uri, content);
  });
  t.mock.method(fs, "renameSync", (from: string, to: string) => {
    step(`swap ${basename(to)}`);
    swap(from, to);
  });
  for (let crash = 0; crash < 4; crash++) {
    left = Infinity;
    await store.load();
    await type(store, "orders", `/saved/${crash}`);
    left = crash;
    steps.length = 0;
    await assert.rejects(type(store, "orders", "/last key"), /died/);
    await typeInOld(old, "users", `/typed-there/${crash}`);
    left = Infinity;
    const [users, orders] = await requests();
    assert.equal(users, `users /typed-there/${crash}`);
    assert.ok([`orders /saved/${crash}`, "orders /last key"].includes(orders), orders);
  }
  assert.deepEqual(steps.slice(0, 3), ["write", "write", "swap workspace.json"]);
});

test("a backup that can't be read is reported, because an old window has written over the rest", async () => {
  const old = await openOld();
  await (await open()).addSpace("Internal");
  await writeFile(file("workspace.backup.json"), "{ half a fi");
  await typeInOld(old, "users", "/typed-there");
  await assert.rejects(
    open(),
    (err) => err instanceof UnreadableFile && err.file.fsPath === file("workspace.backup.json")
  );
});

/** What a window that opens now shows, after this version and then an old Variables tab have saved. */
const withAnOldTab: { what: string; before: Variable; here: Variable[]; there?: Variable; now: Variable }[] = [
  {
    what: "a plain variable that becomes a secret keeps its value",
    before: plain("token", "v1"),
    here: [token("v1")],
    now: token("v1"),
  },
  {
    what: "a secret with a new value does not go back to an old one",
    before: token("v1"),
    here: [token("v2"), token("v3")],
    now: token("v3"),
  },
  {
    what: "a secret that is emptied stays empty",
    before: token("v1"),
    here: [token("")],
    now: token(""),
  },
  {
    what: "a blank secret that is filled in stays filled in",
    before: token(""),
    here: [token("v1")],
    now: token("v1"),
  },
  {
    what: "a new value that is typed in the old tab counts",
    before: token("v1"),
    here: [token("v2")],
    there: token("v3"),
    now: token("v3"),
  },
  {
    what: "a secret that is emptied in the old tab is empty",
    before: token("v1"),
    here: [token("v1")],
    there: token(""),
    now: token(""),
  },
];
for (const { what, before, here, there = before, now } of withAnOldTab) {
  test(`beside an old Variables tab, ${what}`, async () => {
    const old = await openOld();
    await (await OldVariablesTab.open(old, context.secrets)).save(() => [before]);
    const tab = await OldVariablesTab.open(old, context.secrets);
    const store = await open();
    for (const variable of here) {
      await store.setVariables(GLOBAL_SCOPE, () => [variable]);
    }
    await tab.save(() => [there, plain("page", "1")]);
    const variables = await (await open()).withSecrets(GLOBAL_SCOPE);
    assert.deepEqual(variables, [now, plain("page", "1")]);
  });
}

test("a save writes no secret again that is as it was", async () => {
  const store = await open();
  const other = { key: "other", value: "s3cret", secret: true };
  await store.setVariables(GLOBAL_SCOPE, () => [token("v1"), other]);
  const changed = new Set<string>();
  context.secrets.onDidChange(({ key }) => changed.add(key));
  await store.setVariables(GLOBAL_SCOPE, () => [token("v2"), other]);
  assert.deepEqual([...changed], ["postbox.secret-backup.global.token", "postbox.secret.global.token"]);
});

test("a value from an old window is kept like one from here", async () => {
  const store = await open();
  await store.setVariables(GLOBAL_SCOPE, () => [token("v1")]);
  const tab = await OldVariablesTab.open(await openOld(), context.secrets);
  const forgotten = await OldVariablesTab.open(await openOld(), context.secrets);
  await tab.save(() => [token("v2")]);
  await store.load();
  await store.setVariables(GLOBAL_SCOPE, (saved) => [...saved, plain("page", "1")]);
  await forgotten.save((rows) => rows);
  const later = await open();
  assert.deepEqual(await later.withSecrets(GLOBAL_SCOPE), [token("v2"), plain("page", "1")]);

  // The next save here puts it back where an old window looks for it.
  await later.setVariables(GLOBAL_SCOPE, (saved) => saved);
  assert.equal(await context.secrets.get("postbox.secret.global.token"), "v2");
});

test("a secret that is emptied or removed leaves no value in the keychain", async () => {
  const names = ["postbox.secret.global.token", "postbox.secret-backup.global.token"];
  const store = await open();
  const inKeychainAfter = async (...variables: Variable[]) => {
    await store.setVariables(GLOBAL_SCOPE, () => variables);
    return JSON.stringify(await Promise.all(names.map((name) => context.secrets.get(name))));
  };
  assert.match(await inKeychainAfter(token("s3cret")), /s3cret.*s3cret/);
  assert.doesNotMatch(await inKeychainAfter(token("")), /s3cret/);
  await inKeychainAfter(token("s3cret"));
  assert.equal(await inKeychainAfter(), "[null,null]");
  await inKeychainAfter(token("s3cret"));
  assert.equal(await inKeychainAfter(plain("token", "1")), "[null,null]");
});

test("a revoked secret that an old window brings back goes with the next save", async () => {
  const store = new Store(context);
  await store.load();
  const token = { key: "token", value: "invented-old", secret: true };
  await store.setVariables(GLOBAL_SCOPE, () => [token]);
  await store.setVariables(GLOBAL_SCOPE, () => [{ ...token, value: "" }]);
  await context.secrets.store("postbox.secret.global.token", "invented-old");
  await store.setVariables(GLOBAL_SCOPE, (now) => [...now, { key: "page", value: "1", secret: false }]);
  assert.equal(await context.secrets.get("postbox.secret.global.token"), undefined);
  assert.ok(!(await context.secrets.get("postbox.secret-backup.global.token"))?.includes("invented-old"));
});

test("a description and the settings of a request survive the edits of an old window", async () => {
  const store = await open();
  const params = [{ key: "page", value: "1", enabled: true, description: "Starts with 1" }];
  await store.updateRequest("users", (now) => ({ ...now, params, settings: { timeoutMs: 5000 } }));
  // It carries along the fields that it does not know.
  const old = await openOld();
  await typeInOld(old, "users", "/from-0.2.0");
  await typeInOld(old, "orders", "/from-0.2.0-too");

  const { requests: now } = (await open()).snapshot;
  const users = now.find(({ id }) => id === "users");
  assert.equal(users?.url, "/from-0.2.0");
  assert.deepEqual(users?.params, params);
  assert.deepEqual(users?.settings, { timeoutMs: 5000 });
  assert.equal(now.length, 3);
});

test("what an older version saved is not touched until someone changes it", async () => {
  const before = await saved();
  const store = await open();
  await type(store, "orders", "/changed");
  const { requests: now } = await saved();
  assert.deepEqual(now.filter(({ id }) => id !== "orders"), before.requests.filter(({ id }) => id !== "orders"));
  assert.ok(now.every((request) => !("settings" in request)));
});
