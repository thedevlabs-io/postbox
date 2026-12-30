// ABOUTME: Runs the extension for one test: an own folder, a first request, and a server that answers.
// ABOUTME: A test file that imports it gets its hooks, so every test starts with nothing saved.

import { afterEach, beforeEach, type TestContext } from "node:test";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionContext } from "vscode";
import type { HistoryEntry, Workspace } from "../../src/core/types";
import { activate } from "../../src/extension";
import { answers, commands, install, nextTab, settings, shown, tabs, type Message, type WebviewTab } from "./vscode";

export let folder: string;
export let context: ExtensionContext;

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

export const workspaceFile = (): string => join(folder, "workspace.json");
export const historyFile = (): string => join(folder, "history.json");
export const saved = async (): Promise<Workspace> =>
  JSON.parse(await readFile(workspaceFile(), "utf8")) as Workspace;
export const recorded = async (): Promise<HistoryEntry[]> =>
  JSON.parse(await readFile(historyFile(), "utf8")) as HistoryEntry[];

/** Nothing waits for what a tab saves, but a refresh reads only after it. */
export const settled = () => commands.executeCommand("postbox.refresh");

/** Accept the welcome and name the collection. */
export async function firstRun(): Promise<WebviewTab> {
  answers.push("Create a collection", "Billing");
  const tab = nextTab();
  await activate(context);
  return tab;
}

/** The answer to the next call from this tab. */
export async function answerIn(tab: WebviewTab): Promise<Message> {
  const message = await tab.next();
  return message.type === "response" || message.type === "failed" ? message : answerIn(tab);
}

/** The address of a server that is gone after the test. */
export async function serve(t: TestContext, listener: RequestListener): Promise<string> {
  const server = createServer(listener).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close().closeAllConnections());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
