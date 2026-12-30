// ABOUTME: Tests of the request tab and the sidebar, from the messages that their pages send and get.
// ABOUTME: Above all, no page except the Variables tab gets the value of a secret, and no file of an answer holds one.

import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { RequestDef, ResponseSummary, Variable } from "../src/core/types";
import { MAX_STORED_BODY } from "../src/core/send";
import { activate } from "../src/extension";
import { GLOBAL_SCOPE, Store } from "../src/storage/store";
import type { Place, SidebarState } from "../src/ui/messages";
import { answerIn, context, firstRun, folder, historyFile, recorded, saved, serve, settled } from "./support/session";
import { answers, clipboard, commands, nextTab, openView, shown, tabs, Uri, type Message, type WebviewTab } from "./support/vscode";

const SECRET = "s3cret-token";
const secrets: Variable[] = [
  { key: "token", value: SECRET, secret: true },
  { key: "base", value: "https://api.example", secret: false },
];

async function withSecrets(): Promise<{ tab: WebviewTab; request: RequestDef }> {
  const tab = await firstRun();
  await new Store(context).setVariables(GLOBAL_SCOPE, () => secrets);
  await settled();
  return { tab, request: (await saved()).requests[0] };
}

const stateOf = (view: WebviewTab): SidebarState => view.posted.at(-1)?.state as SidebarState;
const text = (messages: Message[]): string => JSON.stringify(messages);

test("a request tab knows what its variables stand for, but of a secret only that it is one", async () => {
  const { tab, request } = await withSecrets();
  tab.send({ type: "ready" });
  tab.send({ type: "change", request: { ...request, url: "{{base}}/{{token}}" } });
  await settled();

  const place = tab.posted.filter((message) => message.type === "load").at(-1)?.place as Place;
  assert.deepEqual(place.variables, [
    { name: "token", isGlobal: true, isSecret: true },
    { name: "base", isGlobal: true, isSecret: false, value: "https://api.example" },
  ]);
  assert.equal(place.collection, "Billing");
  assert.ok(!text(tab.posted).includes(SECRET));

  // From now on the value is a secret, so the tab must be told without it.
  const told = tab.next("place");
  await new Store(context).setVariables(GLOBAL_SCOPE, (now) => now.map((one) => ({ ...one, secret: true })));
  await settled();
  assert.ok(!JSON.stringify(await told).includes("api.example"));
});

test("the sidebar shows requests and calls without the value of a secret", async (t) => {
  const { tab, request } = await withSecrets();
  const sidebar = openView("postbox.spaces");
  assert.deepEqual(sidebar.posted, []);
  sidebar.send({ type: "ready" });
  assert.equal(stateOf(sidebar).activeId, request.id);

  const url = await serve(t, (incoming, response) => response.writeHead(404).end(incoming.url));
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url: `${url}/{{token}}`, name: "ignored" } });
  await answer;
  await settled();

  const { collections, history } = stateOf(sidebar);
  assert.deepEqual(collections.map(({ name, requests }) => [name, requests.length]), [["Billing", 1]]);
  assert.equal(collections[0].requests[0].url, `${url}/{{token}}`);
  assert.deepEqual(history.map(({ method, url: at, status }) => [method, at, status]), [["GET", `${url}/{{token}}`, 404]]);
  assert.ok(!text(sidebar.posted).includes(SECRET));
});

test("the sidebar is told only when something in it changes", async () => {
  const { tab, request } = await withSecrets();
  const sidebar = openView("postbox.spaces");
  sidebar.send({ type: "ready" });
  const { length } = sidebar.posted;
  tab.send({ type: "change", request: { ...request, body: { ...request.body, text: "typed" } } });
  await settled();
  assert.equal(sidebar.posted.length, length);

  tab.dispose();
  assert.equal(stateOf(sidebar).activeId, undefined);
});

test("the sidebar can create, open, copy and delete a request", async () => {
  const { tab, request } = await withSecrets();
  const sidebar = openView("postbox.spaces");
  sidebar.send({ type: "ready" });
  const act = async (action: string, id?: string): Promise<void> => {
    sidebar.send({ type: "do", action, id });
    await settled();
    await settled();
  };

  tab.send({ type: "change", request: { ...request, url: "https://api.example/users" } });
  await act("duplicate", request.id);
  assert.deepEqual((await saved()).requests.map(({ name, url }) => [name, url]), [
    ["/users", "https://api.example/users"],
    ["/users copy", "https://api.example/users"],
  ]);
  assert.equal(tabs.length, 2);

  await act("newRequest", request.spaceId);
  assert.equal((await saved()).requests.length, 3);
  assert.equal(tabs.length, 3);

  const [, copy] = (await saved()).requests;
  await act("delete", copy.id);
  assert.equal((await saved()).requests.length, 3);
  answers.push("Delete");
  await act("delete", copy.id);
  assert.equal((await saved()).requests.length, 2);
  assert.equal(tabs.length, 2);

  // A row can be gone by now.
  await act("openRequest", copy.id);
  await act("rename", copy.id);
  await act("deleteCall", "gone");
  assert.equal(tabs.length, 2);
  assert.ok(!shown.some((message) => message.includes("didn't work")));
});

test("a copy of a collection has its secrets in the keychain, and nowhere else", async () => {
  await firstRun();
  const [{ id }] = (await saved()).spaces;
  const store = new Store(context);
  await store.load();
  await store.setVariables(id, () => secrets);
  await settled();

  await commands.executeCommand("postbox.duplicate", { spaceId: id });
  const { spaces, requests } = await saved();
  assert.deepEqual(spaces.map(({ name }) => name), ["Billing", "Billing copy"]);
  assert.deepEqual(requests.map(({ spaceId }) => spaceId), spaces.map((space) => space.id));
  assert.ok(!(await readFile(join(folder, "workspace.json"), "utf8")).includes(SECRET));
  await store.load();
  assert.deepEqual(await store.withSecrets(spaces[1].id), secrets);
});

test("one call can be deleted from the history, and it stays gone", async (t) => {
  const { tab, request } = await withSecrets();
  const url = await serve(t, (_request, response) => response.end("done"));
  for (const path of ["/one", "/two", "/three"]) {
    const answer = answerIn(tab);
    tab.send({ type: "send", request: { ...request, url: url + path } });
    await answer;
    await settled();
  }
  const [, second] = await recorded();
  await commands.executeCommand("postbox.deleteCall", { entryId: second.id });
  await settled();
  assert.deepEqual((await recorded()).map((entry) => entry.url), [`${url}/three`, `${url}/one`]);
});

test("a call can be cancelled, and the history says so", async (t) => {
  const { tab, request } = await withSecrets();
  const url = await serve(t, () => tab.send({ type: "cancel" }));
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url } });
  assert.match(String((await answer).message), /^You cancelled the call/);
  await settled();
  const [entry] = await recorded();
  assert.match(entry.error ?? "", /^You cancelled the call/);
  assert.equal(entry.response, undefined);
  // Nothing is on its way any more.
  tab.send({ type: "cancel" });
});

test("a call that is cancelled before it starts is not sent", async (t) => {
  const { tab, request } = await withSecrets();
  let calls = 0;
  const url = await serve(t, (_request, response) => response.end(String(++calls)));
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url } });
  tab.send({ type: "cancel" });
  assert.equal((await answer).message, "You cancelled the call before it was sent.");
  await settled();
  assert.equal(calls, 0);
  // The next one is another call.
  const next = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url } });
  assert.equal((await next).type, "response");
});

test("a recorded call can be run again after it left the history", async (t) => {
  const { tab, request } = await withSecrets();
  let calls = 0;
  const url = await serve(t, (_request, response) => response.end(String(++calls)));
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url } });
  await answer;
  await settled();
  const [entry] = await recorded();
  const opened = nextTab();
  await commands.executeCommand("postbox.openHistory", { entryId: entry.id });
  await commands.executeCommand("postbox.deleteCall", { entryId: entry.id });
  const again = answerIn(tab);
  (await opened).send({ type: "again" });
  assert.equal((await again).type, "response");
  assert.equal(calls, 2);
});

test("what is copied from an answer has a placeholder where a server repeats a secret", async (t) => {
  const { tab, request } = await withSecrets();
  const url = await serve(t, (_request, response) => response.end("ok"));
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url } });
  await answer;
  tab.send({ type: "copyResponse", text: `{"token":"${SECRET}"}` });
  await settled();
  assert.equal(clipboard.text, '{"token":"{{token}}"}');
  assert.ok(shown.some((message) => message.includes("copied as {{name}}")));
});

test("the first part of a long answer in the history has no half of a secret at its end", async (t) => {
  const { tab, request } = await withSecrets();
  const before = "x".repeat(MAX_STORED_BODY - 6);
  const url = await serve(t, (_request, response) => response.end(`${before}${SECRET} and more`));
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url } });
  await answer;
  await settled();
  const [entry] = await recorded();
  assert.equal(entry.response?.body, `${before}{{token}}`);
  assert.equal(entry.response?.bodyTruncated, true);
});

test("the extension starts while the secret storage waits for a person", async () => {
  await withSecrets();
  context.subscriptions.forEach((subscription) => void subscription.dispose());
  const asked = mock.method(context.secrets, "get", () => new Promise<string>(() => undefined));
  try {
    await activate(context);
    const sidebar = openView("postbox.spaces");
    sidebar.send({ type: "ready" });
    assert.equal(stateOf(sidebar).collections.length, 1);
  } finally {
    asked.mock.restore();
  }
});

test("a collection that is gone gets no request, and is not taken for all of them", async () => {
  await withSecrets();
  const { requests } = await saved();
  for (const command of ["newRequest", "exportSpace", "editVariables"]) {
    await commands.executeCommand(`postbox.${command}`, { spaceId: "gone" });
  }
  assert.deepEqual((await saved()).requests, requests);
  assert.ok(!shown.some((message) => message.startsWith("Export")));
  assert.equal(tabs.length, 1);
});

test("the settings of a request count for its calls", async (t) => {
  const { tab, request } = await withSecrets();
  const url = await serve(t, (incoming, response) =>
    incoming.url === "/slow" ? undefined : response.writeHead(302, { location: "/next" }).end()
  );
  const ask = async (path: string, settings: RequestDef["settings"]): Promise<Message> => {
    const answer = answerIn(tab);
    tab.send({ type: "send", request: { ...request, url: url + path, settings } });
    return answer;
  };
  const stays = (await ask("/first", { followRedirects: false })).response as ResponseSummary;
  assert.equal(stays.status, 302);
  assert.match(String((await ask("/first", { maxRedirects: 2 })).message), /redirect/);
  assert.equal((await ask("/slow", { timeoutMs: 30 })).type, "failed");
});

test("a saved answer holds a placeholder where a server repeats a secret", async (t) => {
  const { tab, request } = await withSecrets();
  const body = `{"token":"${SECRET}","large":"${"x".repeat(600_000)}","again":"${SECRET}"}`;
  const url = await serve(t, (_request, response) =>
    response.writeHead(200, { "content-type": "application/json" }).end(body)
  );
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url } });
  await answer;

  const target = join(folder, "answer.json");
  answers.push(Uri.file(target));
  tab.send({ type: "saveResponse" });
  const file = async (): Promise<string> => {
    const now = await readFile(target, "utf8").catch(() => "");
    return now === "" ? new Promise((resolve) => setTimeout(resolve, 10)).then(file) : now;
  };
  // All of it, also what the tab does not show.
  assert.equal(await file(), body.replaceAll(SECRET, "{{token}}"));
  await settled();
  assert.ok(shown.some((message) => message.includes("written as {{name}}")));
});

test("there is nothing to save before the first answer, and after a failure", async () => {
  const { tab, request } = await withSecrets();
  tab.send({ type: "saveResponse" });
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url: "http://127.0.0.1:2" } });
  await answer;
  tab.send({ type: "saveResponse" });
  assert.ok(!shown.includes("Save the response body"));
});

for (const target of ["curl", "fetch", "axios"]) {
  test(`a request that is copied as ${target} has no secret, and no description`, async () => {
    const { tab, request } = await withSecrets();
    const params = [{ key: "q", value: "{{token}}", enabled: true, description: "only for people" }];
    const changed = { ...request, url: "{{base}}/search", params, settings: { timeoutMs: 5 } };
    clipboard.text = "";
    tab.send({ type: "codegen", request: changed, target });
    await settled();
    assert.match(clipboard.text, /https:\/\/api\.example\/search\?q=/);
    assert.ok(!clipboard.text.includes(SECRET) && !clipboard.text.includes("only for people"));
  });
}

test("a request can be copied as code while a secret has no value here", async () => {
  const { tab, request } = await withSecrets();
  await new Store(context).setVariables(GLOBAL_SCOPE, () => [{ key: "hook", value: "", secret: true }]);
  await settled();
  tab.send({ type: "codegen", request: { ...request, url: "{{hook}}" }, target: "curl" });
  await settled();
  assert.match(clipboard.text, /{{hook}}/);
});

test("a description is never sent", async (t) => {
  const { tab, request } = await withSecrets();
  let sent = "";
  const url = await serve(t, (incoming, response) => {
    incoming.on("data", (part: Buffer) => (sent += part.toString()));
    incoming.on("end", () => {
      sent += incoming.url + JSON.stringify(incoming.rawHeaders);
      response.end();
    });
  });
  const rows = [{ key: "a", value: "1", enabled: true, description: "a note" }];
  const answer = answerIn(tab);
  const body = { mode: "form" as const, text: "", form: rows };
  tab.send({ type: "send", request: { ...request, method: "POST", url, params: rows, headers: rows, body } });
  await answer;
  await settled();
  assert.match(sent, /^a=1\/\?a=1/);
  assert.ok(!sent.includes("note"));
  assert.ok(!(await readFile(historyFile(), "utf8")).includes("a note"));
});

test("a name that is typed in the tab is saved, and the tab is told that all is saved", async () => {
  const { tab, request } = await withSecrets();
  const told = tab.next("place");
  tab.send({ type: "rename", name: "  List users " });
  assert.equal(((await told).place as Place).name, "List users");
  tab.send({ type: "rename", name: "  " });
  const done = tab.next("saved");
  tab.send({ type: "change", request: { ...request, url: "https://api.example/users" } });
  assert.deepEqual(await done, { type: "saved", isSaved: true });
  assert.equal(tab.title, "List users");
  const [now] = (await saved()).requests;
  assert.deepEqual([now.name, now.url], ["List users", "https://api.example/users"]);
});

test("the place of the answer is remembered for the next tab", async () => {
  const { tab, request } = await withSecrets();
  tab.send({ type: "view", view: { beside: true, wrap: false, more: "no" } });
  tab.dispose();
  await commands.executeCommand("postbox.openRequest", request.id);
  const told = tabs[0].next("load");
  tabs[0].send({ type: "ready" });
  assert.deepEqual((await told).view, { beside: true, wrap: false });
});

/** What another browser finds: the variable is in the file, and its value is not in the secret storage. */
async function loseValue(...names: string[]): Promise<void> {
  for (const name of names) {
    await context.secrets.delete(`postbox.${name}.global.token`);
  }
  await settled();
}

test("a secret whose value is not here is never sent empty, and the tab says what to do", async (t) => {
  const { tab, request } = await withSecrets();
  let calls = 0;
  const url = await serve(t, (_request, response) => response.end(String(++calls)));
  await loseValue("secret", "secret-backup");
  const place = tab.posted.filter((message) => message.type === "place").at(-1)?.place as Place;
  assert.deepEqual(place.variables[0], { name: "token", isGlobal: true, isSecret: true, isBlank: true });

  const auth = { ...request.auth, kind: "bearer" as const, token: "{{token}}" };
  const rows = [{ key: "a", value: "{{ token }}", enabled: true }];
  for (const change of [{ auth }, { headers: rows }, { params: rows }, { url: `${url}/{{token}}` }]) {
    const answer = answerIn(tab);
    tab.send({ type: "send", request: { ...request, url, ...change } });
    assert.match(String((await answer).message), /^Not sent, .* no value here for the secret {{token}}\. Enter it again/);
  }
  assert.equal(calls, 0);

  // One that the call does not use is in nobody's way.
  const answer = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url, params: [{ ...rows[0], enabled: false }] } });
  assert.equal((await answer).type, "response");
  await settled();

  await new Store(context).setVariables(GLOBAL_SCOPE, () => secrets);
  await settled();
  const again = answerIn(tab);
  tab.send({ type: "send", request: { ...request, url, auth } });
  assert.equal((await again).type, "response");
});

test("a value that is not here takes nothing away: not the variable, not a backup, not the rest", async () => {
  await withSecrets();
  const store = new Store(context);
  await store.load();
  // The value was typed twice, so its backup knows that no empty one was ever saved over it.
  await loseValue("secret");
  assert.deepEqual(await store.withSecrets(GLOBAL_SCOPE), secrets, "the backup still has it");

  await store.setVariables(GLOBAL_SCOPE, (now) => [...now, { key: "page", value: "1", secret: false }]);
  assert.equal(await context.secrets.get("postbox.secret.global.token"), SECRET, "a save puts it back");

  await loseValue("secret", "secret-backup");
  const file = await readFile(join(folder, "workspace.json"), "utf8");
  await store.load();
  const written = new Set<string>();
  context.secrets.onDidChange(({ key }) => written.add(key));
  await store.setVariables(GLOBAL_SCOPE, (now) => now.map((one) => (one.key === "page" ? { ...one, value: "2" } : one)));
  assert.deepEqual([...written], []);
  assert.deepEqual((await saved()).globals, [
    { key: "token", value: "", secret: true },
    secrets[1],
    { key: "page", value: "2", secret: false },
  ]);
  assert.ok(file.includes('"token"'));
});

test("a backup that is left of a missing value stays when another variable is saved", async () => {
  await withSecrets();
  const backup = "postbox.secret-backup.global.token";
  // Its value came from version 0.2.0, so the backup does not know the empty one.
  await context.secrets.store(backup, JSON.stringify({ value: SECRET, known: ["another mark"] }));
  await loseValue("secret");
  const store = new Store(context);
  await store.load();
  await store.setVariables(GLOBAL_SCOPE, (now) => [...now, { key: "page", value: "1", secret: false }]);
  assert.ok((await context.secrets.get(backup))?.includes(SECRET));
});
