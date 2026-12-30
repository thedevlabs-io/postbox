// ABOUTME: Opens the pages in Chrome in many sizes, and checks that nothing is cut off or covered.
// ABOUTME: It needs a Chrome on this computer, or CHROME_PATH. Without one it is skipped.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { emptyAuth, type HistoryEntry, type KeyValue, type RequestDef, type ResponseSummary } from "../src/core/types";
import { historyViewHtml } from "../src/ui/historyViewHtml";
import type { SidebarState, ToRequestPage } from "../src/ui/messages";
import { requestPanelHtml } from "../src/ui/requestPanelHtml";
import { sidebarHtml } from "../src/ui/sidebarHtml";
import type { PageAssets } from "../src/ui/theme";
import { variablesPanelHtml } from "../src/ui/variablesPanelHtml";
import { ChromePage, chromePath } from "./support/chrome";
import { findMisfits } from "./support/fit";

const WIDTHS = [280, 360, 480, 640, 800, 1000, 1400];
const SIDEBAR_WIDTHS = [170, 220, 300, 420];
const HEIGHTS = [320, 500, 900];

const LONG = "a very long text that goes on and on ".repeat(8);
const UNBROKEN = "unbroken-".repeat(60);
const rows = (size: number): KeyValue[] =>
  Array.from({ length: size }, (_, i) => ({ key: `key-${i}`, value: UNBROKEN, enabled: i % 2 === 0, description: LONG }));

function requestWith(text: string, size: number): RequestDef {
  const body = { mode: "json" as const, text, form: rows(size) };
  const auth = { ...emptyAuth(), kind: "basic" as const, username: text };
  const url = `https://api.example/${encodeURIComponent(text)}`;
  return { id: "r", spaceId: "s", name: text, method: "OPTIONS", url, params: rows(size), headers: rows(size), body, auth };
}

const response: ResponseSummary = {
  status: 503,
  statusText: "Service Unavailable For A While",
  headers: [["content-type", "text/html"], ["set-cookie", `session=${UNBROKEN}; Path=/`], ["x-long", UNBROKEN]],
  body: `<p>${UNBROKEN}</p>`.repeat(50),
  bodyTruncated: true,
  durationMs: 12_345,
  sizeBytes: 12_345_678,
  notice: LONG,
};
const entry: HistoryEntry = {
  id: "h",
  at: 0,
  spaceName: LONG,
  name: LONG,
  method: "OPTIONS",
  url: `https://api.example/${UNBROKEN}`,
  requestHeaders: response.headers,
  requestBody: response.body,
  response,
};
const variables = [
  { key: UNBROKEN, value: UNBROKEN, secret: false },
  { key: "token", value: "", secret: true },
];

let chrome: ChromePage;
let server: Server;
let origin: string;

const htmlOf: Record<string, (assets: PageAssets) => string> = {
  request: requestPanelHtml,
  sidebar: sidebarHtml,
  variables: (assets) => variablesPanelHtml(assets, { scopeId: "g", scopes: [{ id: "g", name: LONG }], variables }),
  history: (assets) => historyViewHtml(assets, entry),
};

before(async () => {
  if (!chromePath) {
    return;
  }
  server = createServer((incoming, reply) => {
    const name = (incoming.url ?? "").slice(1);
    if (htmlOf[name]) {
      const at = (file: string): string => `${origin}/${file}`;
      const assets = { cspSource: origin, sans: at("geist.woff2"), mono: at("geist-mono.woff2"), script: at(`${name}.js`) };
      reply.setHeader("content-type", "text/html; charset=utf-8").end(htmlOf[name](assets));
    } else {
      readFile(`dist/page/${name}`).then((file) => reply.end(file), () => reply.writeHead(404).end());
    }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  chrome = await ChromePage.open();
  await chrome.send("Page.enable");
  await chrome.send("Page.addScriptToEvaluateOnNewDocument", {
    source: "window.acquireVsCodeApi = () => ({ postMessage() {}, getState() {}, setState() {} });",
  });
});
after(async () => {
  if (chromePath) {
    await chrome.close();
    server.close().closeAllConnections();
  }
});

async function open(page: string): Promise<void> {
  await chrome.send("Page.navigate", { url: `${origin}/${page}` });
  await chrome.run(async () => {
    while (document.readyState !== "complete" || !document.querySelector("script[src]")) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await document.fonts.ready;
  });
}
const tell = (message: unknown): Promise<void> =>
  chrome.run(async (data) => {
    window.postMessage(data);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }, message);
const press = (selector: string): Promise<void> =>
  chrome.run((one) => document.querySelector<HTMLElement>(one)?.click(), selector);

/** Goes from the narrow sizes to the wide ones and back, as somebody does who drags the edge. */
async function fitsEverywhere(what: string, widths = WIDTHS): Promise<void> {
  const misfits: string[] = [];
  for (const height of HEIGHTS) {
    for (const width of [...widths, widths[0]]) {
      await chrome.resize(width, height);
      const found = await chrome.run(findMisfits);
      misfits.push(...found.map((one) => `${what}, ${width}x${height}: ${one}`));
    }
  }
  assert.deepEqual(misfits, []);
}

const skip = chromePath ? false : "there is no Chrome here";
const load = (request: RequestDef): ToRequestPage => ({
  type: "load",
  request,
  place: { collection: request.name, name: request.name, variables: [] },
  view: { beside: false, wrap: true },
  timeoutMs: 30_000,
});

for (const [what, request] of [
  ["short", requestWith("a", 0)],
  ["long", requestWith(LONG, 12)],
] as const) {
  test(`every tab of a request with ${what} texts fits`, { skip }, async () => {
    await open("request");
    await tell(load(request));
    await press("#auto");
    for (const tab of ["params", "auth", "headers", "body", "settings"]) {
      await press(`#tab-${tab}`);
      await fitsEverywhere(tab);
    }
  });
}

for (const beside of [false, true]) {
  test(`an answer ${beside ? "beside" : "under"} the request fits`, { skip }, async () => {
    await open("request");
    await tell({ ...load(requestWith(LONG, 3)), view: { beside, wrap: false } });
    await tell({ type: "pending" } satisfies ToRequestPage);
    await fitsEverywhere("sending");
    await tell({ type: "failed", message: LONG } satisfies ToRequestPage);
    await fitsEverywhere("failed");
    await tell({ type: "response", response, missing: [UNBROKEN] } satisfies ToRequestPage);
    for (const tab of ["body", "headers", "cookies"]) {
      await press(`#tab-answer-${tab}`);
      await fitsEverywhere(tab);
    }
    await press("#tab-answer-body");
    await press("[title^='Search in the body']");
    // With the line between the two at either end.
    for (const key of ["Home", "End"]) {
      await chrome.run((one) => void document.getElementById("gutter")?.dispatchEvent(new KeyboardEvent("keydown", { key: one })), key);
      await fitsEverywhere(`the line at its ${key}`);
    }
    await press("[data-look=preview]");
    await fitsEverywhere("preview");
  });
}

test("the Variables tab and a recorded call fit", { skip }, async () => {
  await open("variables");
  await fitsEverywhere("variables");
  await chrome.run(() => {
    const input = document.querySelector<HTMLInputElement>("#rows input");
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await fitsEverywhere("unsaved variables");
  await open("history");
  await fitsEverywhere("history");
});

test("the sidebar fits", { skip }, async () => {
  const request = { id: "r", name: LONG, method: "OPTIONS" as const, url: UNBROKEN };
  const call = { id: "h", at: 0, method: "DELETE" as const, name: LONG, url: UNBROKEN };
  const state: SidebarState = { collections: [], history: [] };
  await open("sidebar");
  await tell({ type: "state", state });
  await fitsEverywhere("nothing", SIDEBAR_WIDTHS);
  const requests = Array.from({ length: 30 }, (_, i) => ({ ...request, id: `r${i}` }));
  await tell({ type: "state", state: { collections: [{ id: "s", name: LONG, requests }], history: [call], activeId: "r1" } });
  await fitsEverywhere("collections", SIDEBAR_WIDTHS);
  await press("#tab-history");
  await fitsEverywhere("history", SIDEBAR_WIDTHS);
});
