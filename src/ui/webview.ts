// ABOUTME: Shared webview plumbing — options, addresses of files, per-render nonce, the strict CSP, safe JSON.
// ABOUTME: Every page builds its HTML through these so the security posture is identical.

import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import type { PageAssets } from "./theme";

/** `npm run build` puts the scripts and the fonts of the pages beside the bundle that this code runs in. */
const pageFolder = (): vscode.Uri => vscode.Uri.file(`${__dirname}/page`);

/** That folder is all that a page can load from. */
export function pageOptions(): vscode.WebviewOptions {
  return { enableScripts: true, localResourceRoots: [pageFolder()] };
}

export type PageName = "request" | "sidebar" | "variables" | "history";

export function pageAssets(webview: vscode.Webview, page: PageName): PageAssets {
  const address = (file: string): string =>
    webview.asWebviewUri(vscode.Uri.joinPath(pageFolder(), file)).toString();
  return {
    cspSource: webview.cspSource,
    sans: address("geist.woff2"),
    mono: address("geist-mono.woff2"),
    script: address(`${page}.js`),
  };
}

export function nonce(): string {
  return randomBytes(16).toString("base64");
}

/** A script needs the nonce, also one from our own folder. */
export function csp(n: string, { cspSource }: PageAssets): string {
  return [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `font-src ${cspSource}`,
    `script-src 'nonce-${n}'`,
  ].join("; ");
}

/**
 * Serialise data for a `<script type="application/json">` block. Escaping `<`
 * stops a value ending the script element early; values are never interpolated
 * into markup anywhere else.
 */
export function embed(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
