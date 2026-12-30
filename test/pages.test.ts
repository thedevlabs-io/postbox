// ABOUTME: Uses the pages in Chrome like somebody does, with real keys, and checks what they tell the extension.
// ABOUTME: It needs a Chrome on this computer, or CHROME_PATH. Without one it is skipped.

import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyAuth, emptyBody, type KeyValue, type RequestDef, type ResponseSummary, type Variable } from "../src/core/types";
import type { SidebarState, ToRequestPage } from "../src/ui/messages";
import { requestPanelHtml } from "../src/ui/requestPanelHtml";
import { sidebarHtml } from "../src/ui/sidebarHtml";
import { variablesPanelHtml } from "../src/ui/variablesPanelHtml";
import { chrome, focus, focused, keys, open, press, sent, skip, tell, usePages } from "./support/pages";

const variables: Variable[] = [
  { key: "base", value: "https://api.example", secret: false },
  { key: "token", value: "invented", secret: true },
];
usePages({
  request: requestPanelHtml,
  sidebar: sidebarHtml,
  variables: (assets) => variablesPanelHtml(assets, { scopeId: "g", scopes: [{ id: "g", name: "Global" }], variables }),
});

interface Told {
  type: string;
  action?: string;
  id?: string;
  request?: RequestDef;
  variables?: Variable[];
}

const param = (key: string, value: string, description?: string): KeyValue => ({ key, value, enabled: true, ...(description && { description }) });
async function openRequest(params: KeyValue[] = [], change: Partial<RequestDef> = {}): Promise<void> {
  await open("request");
  await tell({
    type: "load",
    request: { id: "r", spaceId: "s", name: "List", method: "POST", url: "https://a.example/", params, headers: [], body: emptyBody(), auth: emptyAuth(), ...change },
    place: { collection: "Billing", name: "List", variables: [] },
    view: { beside: false, wrap: true },
    timeoutMs: 30_000,
  } satisfies ToRequestPage);
  await sent();
}
const lastRequest = async (): Promise<RequestDef | undefined> => (await sent<Told>()).at(-1)?.request;

const answer = (body: string, type = "application/json"): ToRequestPage => ({
  type: "response",
  response: { status: 200, statusText: "OK", headers: [["content-type", type]], body, bodyTruncated: false, durationMs: 1, sizeBytes: body.length } satisfies ResponseSummary,
  missing: [],
});

const request = (id: string, name: string) => ({ id, name, method: "GET" as const, url: "" });
const state: SidebarState = {
  collections: [
    { id: "s1", name: "Billing", requests: [request("r1", "List"), request("r2", "Create")] },
    { id: "s2", name: "Staging", requests: [] },
  ],
  history: [{ id: "h1", at: 0, method: "GET", name: "List", url: "https://a.example" }],
};

test("the sidebar can be used with the keyboard alone", { skip }, async () => {
  await open("sidebar");
  await tell({ type: "state", state });
  await sent();
  await focus("#filter");
  const at: string[] = [];
  for (const key of ["ArrowDown", "ArrowDown", "End", "Home", "ArrowLeft", "ArrowDown", "ArrowUp", "ArrowRight", "ArrowRight"]) {
    await keys(key);
    at.push((await focused()).split(",")[0]);
  }
  assert.deepEqual(at, ["Billing", "List", "Staging", "Billing", "Billing", "Staging", "Billing", "Billing", "List"]);

  await keys("ArrowDown", "Enter", "Delete");
  assert.deepEqual(await sent(), [
    { type: "do", action: "openRequest", id: "r2" },
    { type: "do", action: "delete", id: "r2" },
  ]);
  // The row that took its place is next.
  const [billing, staging] = state.collections;
  await tell({ type: "state", state: { ...state, collections: [{ ...billing, requests: billing.requests.slice(0, 1) }, staging] } });
  assert.equal(await focused(), "Staging");
});

test("after the last call is deleted, the filter has the focus", { skip }, async () => {
  await open("sidebar");
  await tell({ type: "state", state });
  await press("#tab-history");
  await focus("#filter");
  await sent();
  await keys("ArrowDown", "ArrowDown", "Delete");
  assert.deepEqual(await sent(), [{ type: "do", action: "deleteCall", id: "h1" }]);
  await tell({ type: "state", state: { ...state, history: [] } });
  assert.equal(await chrome.run(() => document.activeElement?.id), "filter");
});

test("rows can be typed, and the right one is deleted", { skip }, async () => {
  await openRequest([param("a", "1", "note A"), param("b", "2", "note B")]);
  await focus("#params tr.free [data-column=key]");
  await keys("c", "Tab", "3", "Tab", "note C");
  assert.deepEqual((await lastRequest())?.params, [param("a", "1", "note A"), param("b", "2", "note B"), param("c", "3", "note C")]);
  assert.equal(await chrome.run(() => document.querySelector<HTMLInputElement>("#url")?.value), "https://a.example/?a=1&b=2&c=3");

  await press("#params tbody tr:nth-child(2) .x");
  assert.deepEqual((await lastRequest())?.params.map(({ key }) => key), ["a", "c"]);
  assert.equal(await focused(), "Key");
});

test("Bulk Edit changes the rows, whatever is pasted", { skip }, async () => {
  await openRequest([param("a", "1", "note A")]);
  await press("#params-bulk");
  await focus("#params textarea");
  await chrome.run(() => document.querySelector<HTMLTextAreaElement>("#params textarea")?.setSelectionRange(3, 3));
  await keys("\nb:two\u2028lines");
  assert.deepEqual((await lastRequest())?.params, [param("a", "1", "note A"), param("b", "two\u2028lines")]);
});

test("another name in the address keeps the description, also after there was none", { skip }, async () => {
  await openRequest([param("a", "1", "note A"), param("b", "2")]);
  await focus("#url");
  await chrome.run(() => document.querySelector<HTMLInputElement>("#url")?.setSelectionRange(20, 20));
  await keys("Backspace");
  assert.equal((await lastRequest())?.params.length, 2);
  // Somebody can also leave the field in between.
  await focus("#method");
  await focus("#url");
  await keys("c", "c");
  assert.deepEqual((await lastRequest())?.params, [param("cc", "1", "note A"), param("b", "2")]);
});

test("Beautify keeps every digit", { skip }, async () => {
  await openRequest([], { body: { ...emptyBody(), mode: "json", text: '{"id":12345678901234567890,"a":[]}' } });
  await press("#format");
  assert.equal((await lastRequest())?.body.text, '{\n  "id": 12345678901234567890,\n  "a": []\n}');
});

test("a call can be sent and cancelled, and the focus stays in the answer", { skip }, async () => {
  await openRequest();
  await focus("#url");
  await keys("Enter");
  assert.deepEqual((await sent()).map(({ type }) => type), ["send"]);
  await new Promise((resolve) => setTimeout(resolve, 450));
  await press("#send");
  assert.deepEqual(await sent(), [{ type: "cancel" }]);

  await tell(answer("{}"));
  await focus("#tab-answer-headers");
  await tell({ type: "pending" });
  assert.equal(await chrome.run(() => document.activeElement?.id), "answer");
  await tell(answer("{}"));
  assert.equal(await chrome.run(() => document.activeElement?.id), "answer-body");
});

test("a search in one very long line is quick, and goes through all of it", { skip }, async () => {
  const body = "a".repeat(500_000);
  await openRequest();
  await tell(answer(body, "text/plain"));
  await press("[title^='Search in the body']");
  const started = Date.now();
  await keys("a", "Enter", "Enter");
  const found = await chrome.run(() => ({
    count: document.querySelector(".search .hint")?.textContent,
    marks: document.querySelectorAll("mark").length,
    text: document.querySelector(".line")?.textContent?.length,
  }));
  assert.deepEqual(found, { count: `3 of ${body.length}`, marks: 1000, text: body.length });
  assert.ok(Date.now() - started < 5000, `it took ${Date.now() - started} ms`);
  // The last one, from the first.
  await keys("Escape");
  await press("[title^='Search in the body']");
  await press("[title^='Previous']");
  assert.equal(await chrome.run(() => document.querySelector(".search .hint")?.textContent), `${body.length} of ${body.length}`);
  assert.equal(await chrome.run(() => document.querySelectorAll("mark.current").length), 1);
});

test("a match over several pieces is marked in each of them", { skip }, async () => {
  await openRequest();
  await tell(answer('{"name":"x name"}'));
  await press("[title^='Search in the body']");
  await keys('e": "x n');
  assert.deepEqual(await chrome.run(() => [...document.querySelectorAll("mark.current")].map((one) => one.textContent)), ['e"', ": ", '"x n']);
});

test("the Variables tab saves what is typed, and keeps the focus", { skip }, async () => {
  await open("variables");
  await sent();
  await focus("#rows tr:nth-child(2) [aria-label=Value]");
  await keys("-2");
  await focus("#save");
  await keys("Enter");
  const [message, ...others] = await sent<Told>();
  assert.equal(others.length, 0);
  assert.deepEqual(message.variables?.map(({ value }) => value), ["https://api.example", "invented-2"]);
  assert.equal(await chrome.run(() => document.activeElement?.id), "save");
  // Nothing is left to save.
  await keys("Enter");
  assert.deepEqual(await sent(), []);
  assert.equal(await chrome.run(() => document.querySelector<HTMLInputElement>("#rows tr:nth-child(2) [aria-label=Value]")?.type), "password");
});
