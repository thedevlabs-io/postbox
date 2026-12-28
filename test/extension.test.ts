// ABOUTME: Tests that run the whole extension against a stand-in for VS Code.
// ABOUTME: They cover the first run, and open tabs while something else changes what is saved.

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import { createServer as createRawServer, type AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as allPromises } from "node:timers/promises";
import type { ExtensionContext } from "vscode";
import { activate } from "../src/extension";
import type {
  HistoryEntry,
  RequestDef,
  ResponseSummary,
  Variable,
  Workspace,
} from "../src/core/types";
import { GLOBAL_SCOPE, Store } from "../src/storage/store";
import {
  answers,
  commands,
  fileChanged,
  install,
  nextTab,
  settings,
  shown,
  tabs,
  trees,
  Uri,
  type Message,
  type WebviewTab,
} from "./support/vscode";

let folder: string;
let context: ExtensionContext;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "postbox-test-"));
  context = install(folder);
  [...tabs].forEach((tab) => tab.dispose());
  answers.length = shown.length = 0;
  settings.clear();
});
/** What VS Code does when a window closes. A save that is still on its way must not end in the next test. */
afterEach(async () => {
  await settled();
  context.subscriptions.forEach((subscription) => void subscription.dispose());
  await rm(folder, { recursive: true });
});

const workspaceFile = (): string => join(folder, "workspace.json");
const saved = async (): Promise<Workspace> =>
  JSON.parse(await readFile(workspaceFile(), "utf8")) as Workspace;

/** Nothing waits for what a tab saves, but a refresh reads only after it. */
const settled = () => commands.executeCommand("postbox.refresh");

/** Accept the welcome and name the space. */
async function firstRun(): Promise<WebviewTab> {
  answers.push("Create a space", "Billing");
  const tab = nextTab();
  await activate(context);
  return tab;
}

/** The answer to the next call from this tab. */
async function answerIn(tab: WebviewTab): Promise<Message> {
  const message = await tab.next();
  return message.type === "response" || message.type === "failed" ? message : answerIn(tab);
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

test("a draft that a crash left behind goes with the start, or its name is told", async (t) => {
  const draft = join(folder, "workspace.json.postbox-0f8fad5b-d9cb-469f-a165-70867728950e.tmp");
  await writeFile(draft, "typed keys");
  await utimes(draft, 0, 0);
  const refused = t.mock.method(fs, "rmSync", (path: string) => {
    throw new Error(`EACCES: permission denied, unlink '${path}'`);
  });
  await activate(context);
  assert.ok(shown.some((text) => text.includes("couldn't remove an old copy") && text.includes(draft)));
  assert.ok(shown.includes("Welcome to Postbox"));

  refused.mock.restore();
  await activate(context);
  await assert.rejects(readFile(draft), /ENOENT/);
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
  await settled();
  assert.equal(tab.title, "/v1/users");

  const spaces = trees.get("postbox.spaces");
  const [requestNode] = spaces?.getChildren(spaces.getChildren()[0]) ?? [];
  answers.push("List users");
  await commands.executeCommand("postbox.rename", requestNode);
  assert.equal(tab.title, "List users");

  type("https://api.example/v1/users/1");
  await settled();
  const [afterwards] = (await saved()).requests;
  assert.equal(afterwards.url, "https://api.example/v1/users/1");
  assert.equal(afterwards.name, "List users");
});

test("one save takes along every key that was typed until its turn", async (t) => {
  const tab = await firstRun();
  const [request] = (await saved()).requests;
  const saves = t.mock.method(fs, "renameSync");
  const typed = "https://api.example/users";
  for (let length = 1; length <= typed.length; length++) {
    tab.send({ type: "change", request: { ...request, url: typed.slice(0, length) } });
  }
  await settled();
  assert.equal((await saved()).requests[0].url, typed);
  const ofTheFile = saves.mock.calls.filter((call) => call.arguments[1] === workspaceFile());
  assert.equal(ofTheFile.length, 1);
});

test("an open tab follows what another window saves, and closes when it deletes the request", async () => {
  const tab = await firstRun();
  const [request] = (await saved()).requests;
  const otherWindow = new Store(context);
  await otherWindow.load();

  const url = "https://api.example/invoices";
  await otherWindow.updateRequest(request.id, (now) => ({ ...now, url, name: "/invoices" }));
  const message = tab.next();
  fileChanged(workspaceFile());
  assert.equal(((await message).request as RequestDef).url, url);
  assert.equal(tab.title, "/invoices");
  const again = tab.next();
  tab.send({ type: "ready" });
  assert.equal(((await again).request as RequestDef).url, url);

  await otherWindow.deleteRequest(request.id);
  fileChanged(workspaceFile());
  await settled();
  assert.deepEqual(tabs, []);
});

test("a tab that starts again gets what was typed, not what it was opened with", async () => {
  const tab = await firstRun();
  const [request] = (await saved()).requests;
  const url = "https://api.example/typed";
  tab.send({ type: "change", request: { ...request, url } });
  // VS Code starts the page again when the tab moves to a window of its own.
  const message = tab.next();
  tab.send({ type: "ready" });
  assert.equal(((await message).request as RequestDef).url, url);
});

test("a damaged file is named at the start, opens from the message, and nobody is welcomed", async () => {
  await writeFile(workspaceFile(), "{ half a fi");
  answers.push("Open the file");
  await activate(context);
  await settled();
  assert.match(shown[0], /couldn't load what you saved.*workspace\.json/);
  assert.equal(shown[1], workspaceFile());
  assert.ok(!shown.includes("Welcome to Postbox"));
});

test("a Variables tab keeps the secret that another window saved since it was opened", async () => {
  await activate(context);
  await commands.executeCommand("postbox.editGlobals");
  const otherWindow = new Store(context);
  await otherWindow.setVariables(GLOBAL_SCOPE, () => [{ key: "token", value: "s3cret", secret: true }]);

  const variables = [{ key: "base", value: "https://api.example", secret: false }];
  tabs[0].send({ type: "save", scopeId: GLOBAL_SCOPE, loaded: [], variables });
  await settled();

  await otherWindow.load();
  assert.deepEqual(await otherWindow.withSecrets(GLOBAL_SCOPE), [
    { key: "base", value: "https://api.example", secret: false },
    { key: "token", value: "s3cret", secret: true },
  ]);
  assert.ok(!(await readFile(workspaceFile(), "utf8")).includes("s3cret"));
});

test("a variable that is removed in the tab after a save is gone", async () => {
  await activate(context);
  await commands.executeCommand("postbox.editGlobals");
  const save = async (loaded: unknown, variables: Variable[]) => {
    const answer = tabs[0].next();
    tabs[0].send({ type: "save", scopeId: GLOBAL_SCOPE, loaded, variables });
    return answer;
  };
  const typed = [{ key: " base ", value: "https://api.example", secret: false }];
  const answer = await save([], typed);
  const variables = [{ ...typed[0], key: "base" }];
  assert.deepEqual(answer, { type: "saved", scopeId: GLOBAL_SCOPE, variables });
  assert.deepEqual((await saved()).globals, variables);

  await save(answer.variables, []);
  assert.deepEqual((await saved()).globals, []);
});

test("an open Variables tab is told what another window saves", async () => {
  await activate(context);
  await commands.executeCommand("postbox.editGlobals");
  const [tab] = tabs;
  const otherWindow = new Store(context);
  const save = (value: string) =>
    otherWindow.setVariables(GLOBAL_SCOPE, () => [{ key: "token", value, secret: true }]);
  const told = (value: string): Message => ({
    type: "saved",
    scopeId: GLOBAL_SCOPE,
    variables: [{ key: "token", value, secret: true }],
  });

  await save("s3cret");
  let next = tab.next();
  fileChanged(workspaceFile());
  assert.deepEqual(await next, told("s3cret"));

  // Only the keychain changes now, and no file.
  next = tab.next();
  await save("n3w");
  assert.deepEqual(await next, told("n3w"));
});

test("a Variables tab that starts again in a window of its own is told what is saved", async () => {
  await activate(context);
  await commands.executeCommand("postbox.editGlobals");
  const [tab] = tabs;
  const next = tab.next();
  tab.send({ type: "ready" });
  assert.deepEqual(await next, { type: "saved", scopeId: GLOBAL_SCOPE, variables: [] });

  // A closed tab throws when it is told something.
  tab.send({ type: "ready" });
  tab.dispose();
  await allPromises();
});

test("the last thing that a Variables tab is told is the newest", async () => {
  await activate(context);
  const otherWindow = new Store(context);
  const secrets = Array.from({ length: 20 }, (_, i) => ({ key: `k${i}`, value: "v", secret: true }));
  await otherWindow.setVariables(GLOBAL_SCOPE, () => secrets);
  await settled();
  await commands.executeCommand("postbox.editGlobals");
  await otherWindow.setVariables(GLOBAL_SCOPE, () => []);

  // The first answer needs 20 values from the keychain, and the second one none.
  tabs[0].send({ type: "ready" });
  fileChanged(workspaceFile());
  await allPromises();
  assert.deepEqual(tabs[0].posted.at(-1)?.variables, []);
});

test("the Variables tab can save what was typed before it shows another space", async () => {
  await firstRun();
  const spaceId = (await saved()).spaces[0].id;
  await commands.executeCommand("postbox.editGlobals");
  await commands.executeCommand("postbox.editGlobals");
  const tab = tabs[1];
  assert.deepEqual(tab.posted, []);

  await commands.executeCommand("postbox.editVariables", { spaceId });
  assert.deepEqual(tab.posted, [{ type: "leave", scopeId: GLOBAL_SCOPE, to: spaceId }]);
  assert.equal(tab.title, "Variables — Global");
  tab.send({ type: "switch", scopeId: spaceId });
  assert.equal(tab.title, "Variables — Billing");
  await allPromises();
  assert.ok(tab.webview.html.includes(`"scopeId":"${spaceId}"`));
});

test("the Variables tab of a deleted space keeps its rows", async () => {
  await firstRun();
  const spaceId = (await saved()).spaces[0].id;
  await commands.executeCommand("postbox.editVariables", { spaceId });
  const tab = tabs[1];
  assert.equal(tab.title, "Variables — Billing");
  await new Store(context).deleteSpace(spaceId);
  await settled();
  await allPromises();
  assert.deepEqual(tab.posted, []);
});

test("a Variables tab that can't save says so, and its edits stay unsaved", async () => {
  await activate(context);
  await commands.executeCommand("postbox.editGlobals");
  await writeFile(workspaceFile(), "{ half a fi");
  const answer = tabs[0].next();
  tabs[0].send({ type: "save", scopeId: GLOBAL_SCOPE, loaded: [], variables: [] });
  assert.deepEqual(await answer, { type: "unsaved", scopeId: GLOBAL_SCOPE });
  assert.ok(shown.some((text) => text.includes("couldn't save the variables")));
});

test("a failed call says why, and leaves nothing of a secret in the history", async () => {
  const tab = await firstRun();
  const [request] = (await saved()).requests;
  // Only an administrator can open such a low port, so nothing listens there.
  const address = "http://127.0.0.1:2";
  await new Store(context).setVariables(GLOBAL_SCOPE, () => [
    { key: "base", value: address, secret: true },
    { key: "token", value: "s3cret\n", secret: true },
  ]);
  await settled();

  const failureOfCall = async (change: Partial<RequestDef>): Promise<unknown> => {
    const answer = answerIn(tab);
    tab.send({ type: "send", request: { ...request, ...change } });
    return (await answer).message;
  };
  assert.match(String(await failureOfCall({ url: "{{base}}/users" })), /connect ECONNREFUSED/);
  const auth = { ...request.auth, kind: "bearer" as const, token: "{{token}}x" };
  assert.match(String(await failureOfCall({ url: address, auth })), /"Bearer {{token}}\s+x" is an invalid header/);

  await settled();
  const history = await readFile(join(folder, "history.json"), "utf8");
  const [, viaSecretAddress] = JSON.parse(history) as HistoryEntry[];
  assert.equal(viaSecretAddress.name, "/users");
  assert.equal(viaSecretAddress.url, "{{base}}/users");
  assert.equal(viaSecretAddress.error, "ECONNREFUSED");
  assert.ok(!history.includes("s3cret"));
});

test("a call is in the history when its tab was closed before the answer", async (t) => {
  await firstRun();
  const [request] = (await saved()).requests;
  let answer = (_response: ServerResponse): void => undefined;
  const server = createServer((_request, response) => answer(response)).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close().closeAllConnections());
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const callAndClose = (finish: (response: ServerResponse) => void): Promise<void> =>
    new Promise((resolve) => {
      answer = (response) => {
        tabs[0].dispose();
        trees.get("postbox.history")?.onDidChangeTreeData(resolve);
        finish(response);
      };
      tabs[0].send({ type: "send", request: { ...request, url } });
    });
  await callAndClose((response) => response.end("done"));
  await commands.executeCommand("postbox.openRequest", request.id);
  await callAndClose((response) => response.destroy());

  const history = await readFile(join(folder, "history.json"), "utf8");
  const [failed, answered] = JSON.parse(history) as HistoryEntry[];
  assert.equal(answered.response?.body, "done");
  assert.equal(shown.at(-1), `Postbox: ${failed.error}`);
});

test("the tab and the history say what a redirect left out", async (t) => {
  const tab = await firstRun();
  const [request] = (await saved()).requests;
  const other = createServer((_request, response) => response.end("done")).listen(0, "127.0.0.1");
  await once(other, "listening");
  const location = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;
  const first = createServer((_request, response) =>
    response.writeHead(307, { location }).end()
  ).listen(0, "127.0.0.1");
  await once(first, "listening");
  t.after(() => [first, other].forEach((server) => server.close().closeAllConnections()));

  const url = `http://127.0.0.1:${(first.address() as AddressInfo).port}`;
  const auth = { ...request.auth, kind: "bearer", token: "typed" };
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url, auth } });
  const notice = `The server redirected the call to ${location}. Not sent there: Authorization.`;
  assert.equal(((await answer).response as ResponseSummary).notice, notice);
  await settled();
  const history = async () =>
    JSON.parse(await readFile(join(folder, "history.json"), "utf8")) as HistoryEntry[];
  assert.equal((await history())[0].response?.notice, notice);

  // With a secret address, the name of the new host can tell a part of it.
  const base = { key: "base", value: url, secret: true };
  await new Store(context).setVariables(GLOBAL_SCOPE, () => [base]);
  await settled();
  const second = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url: "{{base}}", auth } });
  assert.equal(((await second).response as ResponseSummary).notice, notice);
  await settled();
  const [{ url: stored, response }] = await history();
  assert.deepEqual([stored, response?.body, response?.notice], ["{{base}}", "done", undefined]);

  settings.set("postbox.history.storeResponseBodies", false);
  const third = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url } });
  assert.equal(((await third).response as ResponseSummary).body, "done");
  await settled();
  const [{ response: withoutBody }] = await history();
  assert.deepEqual([withoutBody?.body, withoutBody?.bodyTruncated], ["", true]);
});

test("a secret stays out of the history wherever a server repeats it", async (t) => {
  const tab = await firstRun();
  const [request] = (await saved()).requests;
  const answer = [
    "HTTP/1.1 401 No s3cret-token, no pässwörd",
    "x-s3cret-token: pässwörd",
    "content-length: 12",
    "",
    "s3cret-token",
  ].join("\r\n");
  const server = createRawServer((socket) => socket.once("data", () => socket.end(answer)));
  await once(server.listen(0, "127.0.0.1"), "listening");
  t.after(() => server.close());
  await new Store(context).setVariables(GLOBAL_SCOPE, () => [
    { key: "token", value: "s3cret-token", secret: true },
    { key: "pw", value: "pässwörd", secret: true },
  ]);
  await settled();

  const told = answerIn(tab);
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  tab.send({ type: "send", request: { ...request, url } });
  await told;
  await settled();
  const [{ response }] = JSON.parse(
    await readFile(join(folder, "history.json"), "utf8")
  ) as HistoryEntry[];
  assert.equal(response?.statusText, "No {{token}}, no {{pw}}");
  assert.deepEqual(response?.headers[1], ["x-{{token}}", "{{pw}}"]);
  assert.equal(response?.body, "{{token}}");
});

test("a failed save is told even when the Variables tab was closed right after it", async () => {
  await activate(context);
  await commands.executeCommand("postbox.editGlobals");
  const [tab] = tabs;
  await writeFile(workspaceFile(), "{ half a fi");
  tab.send({ type: "save", scopeId: GLOBAL_SCOPE, loaded: [], variables: [] });
  tab.dispose();
  await settled();
  assert.ok(shown.some((text) => text.includes("couldn't save the variables")));
});

test("an export names the requests whose typed credentials it leaves out", async () => {
  const tab = await firstRun();
  const [request] = (await saved()).requests;
  const auth = { ...request.auth, kind: "bearer", token: "typed-token" };
  tab.send({ type: "change", request: { ...request, url: "https://api.example/users", auth } });
  await settled();

  const target = join(folder, "export.json");
  answers.push(Uri.file(target));
  await commands.executeCommand("postbox.export");
  assert.ok(!(await readFile(target, "utf8")).includes("typed-token"));
  assert.match(shown.at(-1) ?? "", /credentials were left out of: \/users/);
});

test("the tabs of a space close once its delete is confirmed, not before", async () => {
  await firstRun();
  const [space] = trees.get("postbox.spaces")?.getChildren() ?? [];
  await commands.executeCommand("postbox.delete", space);
  assert.equal(tabs.length, 1);

  answers.push("Delete");
  await commands.executeCommand("postbox.delete", space);
  assert.deepEqual(tabs, []);
});
