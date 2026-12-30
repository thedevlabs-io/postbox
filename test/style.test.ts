// ABOUTME: Tests that keep the look of the panels: The Dev Labs colours, readable in light and dark.
// ABOUTME: VS Code's own colours stay in the high-contrast block, and the policies stay strict.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { HistoryEntry } from "../src/core/types";
import { historyViewHtml } from "../src/ui/historyViewHtml";
import { requestPanelHtml } from "../src/ui/requestPanelHtml";
import { sidebarHtml } from "../src/ui/sidebarHtml";
import { theme } from "../src/ui/theme";
import { variablesPanelHtml } from "../src/ui/variablesPanelHtml";
import { pageOptions } from "../src/ui/webview";

const assets = {
  cspSource: "https://webview.test",
  sans: "https://webview.test/geist.woff2",
  mono: "https://webview.test/geist-mono.woff2",
  script: "https://webview.test/page.js",
};
const entry: HistoryEntry = {
  id: "h1",
  at: 0,
  spaceName: "Billing",
  name: "List",
  method: "GET",
  url: "{{base}}/list",
  requestHeaders: [],
  requestBody: "",
};
const pages = {
  sidebar: sidebarHtml(assets),
  request: requestPanelHtml(assets),
  variables: variablesPanelHtml(assets, { scopeId: "g", scopes: [], variables: [] }),
  history: historyViewHtml(assets, entry),
};

/** The declarations of each block of the theme, by its selector. */
const blocks = [...theme.matchAll(/^ {2}(body[^{]*) \{([^}]*)\}/gm)].map(([, selector, body]) => ({
  selector,
  body,
}));
const isHighContrast = (selector: string): boolean => selector.includes("high-contrast");

test("a page asks for the colours of VS Code in high contrast only", () => {
  assert.ok(blocks.some(({ selector, body }) => isHighContrast(selector) && body.includes("--vscode-")));
  for (const { selector, body } of blocks) {
    if (!isHighContrast(selector)) {
      // The size of the text is no colour.
      assert.doesNotMatch(body.replace("--vscode-editor-font-size", ""), /--vscode-/, selector);
    }
  }
  for (const [name, html] of Object.entries(pages)) {
    assert.ok(html.includes(theme), name);
    assert.doesNotMatch(html.replace(theme, ""), /--vscode-/, name);
  }
});

test("a page has no colour of its own, except the white paper under a preview", () => {
  for (const [name, html] of Object.entries(pages)) {
    const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>")).replace(theme, "");
    const colours = css.match(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\(/gi) ?? [];
    assert.deepEqual(colours, name === "request" ? ["#fff"] : [], name);
  }
});

test("a page has one primary button, and the sidebar has none beside the one of the tab", () => {
  for (const [name, html] of Object.entries(pages)) {
    assert.equal(html.match(/class="primary"/g)?.length ?? 0, name === "sidebar" ? 0 : 1, name);
  }
});

test("the focus ring wins over the rules that VS Code had for a focused field", () => {
  for (const field of ["input", "textarea", "select"]) {
    assert.match(pages.request, new RegExp(`^ {2}:focus-visible,.* ${field}:focus-visible`, "m"));
  }
});

type Rgb = [number, number, number];

const rgb = (hex: string): Rgb =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const over = (top: Rgb, below: Rgb, part: number): Rgb =>
  top.map((value, i) => value * part + below[i] * (1 - part)) as Rgb;

/** Contrast as WCAG 2 defines it. */
function contrast(one: Rgb, other: Rgb): number {
  const [light, dark] = [one, other]
    .map((colour) => {
      const [r, g, b] = colour.map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const tokens = (selector: string): Record<string, string> => {
  const block = blocks.find((one) => one.selector === selector);
  assert.ok(block, selector);
  return Object.fromEntries(
    [...block.body.matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g)].map(([, name, hex]) => [name, hex])
  );
};

const dark = tokens("body");
const modes = { dark, light: { ...dark, ...tokens("body.vscode-light") } };
const surfaces = ["background", "panel", "card", "secondary", "table-head"];
const meanings = ["green", "red", "yellow", "blue", "violet"];

for (const [mode, token] of Object.entries(modes)) {
  test(`text is readable on every surface in ${mode} mode`, () => {
    const check = (what: string, text: Rgb, surface: Rgb, least = 4.5): void => {
      const ratio = contrast(text, surface);
      assert.ok(ratio >= least, `${what}: ${ratio.toFixed(2)}`);
    };
    for (const surface of surfaces) {
      const below = rgb(token[surface]);
      const hovered = over(rgb(token.foreground), below, 0.07);
      for (const name of ["foreground", "muted", ...meanings]) {
        check(`${name} on ${surface}`, rgb(token[name]), below);
        check(`${name} on ${surface}, hovered`, rgb(token[name]), hovered);
      }
      for (const name of meanings) {
        check(`${name} pill on ${surface}`, rgb(token[name]), over(rgb(token[name]), below, 0.12));
      }
      check(`placeholder on ${surface}`, rgb(token.placeholder), below);
      check(`focus ring on ${surface}`, rgb(token.ring), below, 3);
    }
    const soft = mode === "dark" ? over(rgb(token.accent), rgb(token.panel), 0x24 / 255) : rgb(token["accent-soft"]);
    check("a count on a tab", rgb(token["accent-ink"]), soft);
    check("the primary button", rgb(token["on-accent"]), rgb(token.accent));
    check("the primary button, hovered", rgb(token["on-accent"]), rgb(token["accent-hover"]));
    // The places that a search found, in the lines of a body.
    const found = over(rgb(token.yellow), rgb(token.background), 0.35);
    check("text that was found", rgb(token.foreground), found);
    check("a selected tab", rgb(token.background), rgb(token.foreground));
  });
}

test("a page can load its fonts and nothing else", () => {
  for (const [name, html] of Object.entries(pages)) {
    const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] ?? "";
    assert.match(
      policy,
      /^default-src 'none'; style-src 'unsafe-inline'; font-src https:\/\/webview\.test; script-src 'nonce-[^']+'(; frame-src 'self')?$/,
      name
    );
    assert.equal(policy.includes("frame-src"), name === "request", name);
  }
  const roots = pageOptions().localResourceRoots?.map((root) => root.fsPath);
  assert.equal(roots?.length, 1);
  assert.match(roots[0], /[\\/]page$/);
});

test("the preview of an answer keeps its sandbox, and does not even get the fonts", async () => {
  const source = await readFile("src/page/answer/preview.ts", "utf8");
  assert.match(source, /h\("iframe", \{[^}]*attributes: \{ sandbox: "" \} \}\)/);
  assert.match(source, /frame\.srcdoc = PREVIEW_POLICY \+ body;/);
  assert.ok(source.includes(`content="default-src 'none'; style-src 'unsafe-inline'"`));
});

test("the scripts of the pages set nothing but our own icons as markup", async () => {
  const files = (await readdir("src/page", { recursive: true })).filter((file) => file.endsWith(".ts"));
  assert.ok(files.length > 10);
  const markup = /innerHTML|outerHTML|insertAdjacentHTML|document\.write|srcdoc|DOMParser|\beval\(/g;
  const uses = await Promise.all(
    files.map(async (file) => (await readFile(join("src/page", file), "utf8")).match(markup) ?? [])
  );
  assert.deepEqual(uses.flat().sort(), ["innerHTML", "srcdoc"]);
});

test("no text is bolder than the title of a page", () => {
  for (const [name, html] of Object.entries(pages)) {
    const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>")).replace(/@font-face[^}]*}/g, "");
    const weights = [...css.matchAll(/font(?:-weight)?: (\d{3})\b/g)].map(([, weight]) => Number(weight));
    assert.deepEqual([...new Set(weights)].sort(), [400, 500, 600], name);
    assert.equal(weights.filter((weight) => weight === 600).length, 1, name);
  }
});

test("the icon is 256 pixels wide, and flat", async () => {
  const icon = await readFile("media/icon.png");
  assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20)], [256, 256]);
  const logo = await readFile("media/logo.svg", "utf8");
  assert.doesNotMatch(logo, /gradient|opacity|<text/i);
  assert.deepEqual([...new Set(logo.match(/#[0-9a-f]{6}/g))], ["#0e0e10", "#f47c20", "#f4f3f1"]);
});
