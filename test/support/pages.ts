// ABOUTME: Opens the pages of the extension in Chrome, and plays VS Code: it sends messages and keeps the answers.
// ABOUTME: A test file that imports it gets its hooks. Without a Chrome on this computer its tests are skipped.

import { after, before } from "node:test";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { PageAssets } from "../../src/ui/theme";
import { ChromePage, chromePath } from "./chrome";

export const skip = chromePath ? false : "there is no Chrome here";

export let chrome: ChromePage;
let server: Server;
let origin: string;

/** Serves the pages for the tests of this file. */
export function usePages(htmlOf: Record<string, (assets: PageAssets) => string>): void {
  before(async () => {
    if (skip) {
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
    await chrome.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await chrome.send("Page.addScriptToEvaluateOnNewDocument", {
      source:
        "window.sent = []; window.acquireVsCodeApi = () => ({ postMessage: (message) => window.sent.push(structuredClone(message)), getState() {}, setState() {} });",
    });
  });
  after(async () => {
    if (!skip) {
      await chrome.close();
      server.close().closeAllConnections();
    }
  });
}

export async function open(page: string): Promise<void> {
  await chrome.send("Page.navigate", { url: `${origin}/${page}` });
  await chrome.run(async () => {
    while (document.readyState !== "complete" || !document.querySelector("script[src]")) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await document.fonts.ready;
  });
}

export const tell = (message: unknown): Promise<void> =>
  chrome.run(async (data) => {
    window.postMessage(data);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }, message);

export const press = (selector: string): Promise<void> =>
  chrome.run((one) => document.querySelector<HTMLElement>(one)?.click(), selector);

export const focus = (selector: string): Promise<void> =>
  chrome.run((one) => document.querySelector<HTMLElement>(one)?.focus(), selector);

const KEYS: Record<string, { windowsVirtualKeyCode: number; text?: string }> = {
  Enter: { windowsVirtualKeyCode: 13, text: "\r" },
  Tab: { windowsVirtualKeyCode: 9 },
  Backspace: { windowsVirtualKeyCode: 8 },
  Delete: { windowsVirtualKeyCode: 46 },
  Escape: { windowsVirtualKeyCode: 27 },
  Home: { windowsVirtualKeyCode: 36 },
  End: { windowsVirtualKeyCode: 35 },
  ArrowLeft: { windowsVirtualKeyCode: 37 },
  ArrowUp: { windowsVirtualKeyCode: 38 },
  ArrowRight: { windowsVirtualKeyCode: 39 },
  ArrowDown: { windowsVirtualKeyCode: 40 },
};

/** Real keys: the names above, or text to type. */
export async function keys(...all: string[]): Promise<void> {
  for (const key of all) {
    if (KEYS[key]) {
      const event = { key, code: key, ...KEYS[key] };
      await chrome.send("Input.dispatchKeyEvent", { type: "keyDown", ...event });
      await chrome.send("Input.dispatchKeyEvent", { type: "keyUp", ...event, text: undefined });
    } else {
      await chrome.send("Input.insertText", { text: key });
    }
  }
}

/** What the page told the extension since it was asked last, without its "ready". */
export const sent = <T extends { type: string }>(): Promise<T[]> =>
  chrome.run(() => {
    const all = (window as unknown as { sent: { type: string }[] }).sent;
    return all.splice(0).filter(({ type }) => type !== "ready");
  }) as Promise<T[]>;

/** What has the focus, by its label, its name or its id. */
export const focused = (): Promise<string> =>
  chrome.run(() => {
    const one = document.activeElement;
    return one?.getAttribute("aria-label") ?? (one?.id || one?.tagName) ?? "";
  });
