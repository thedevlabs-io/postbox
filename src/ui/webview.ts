// ABOUTME: Shared webview plumbing — options, fonts, per-render nonce, the strict CSP, safe JSON embedding.
// ABOUTME: Every panel builds its HTML through these so the security posture is identical.

import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import type { PageAssets } from "./theme";

/** `npm run fonts` puts them beside the bundle that this code runs in. */
const fonts = (): vscode.Uri => vscode.Uri.file(`${__dirname}/fonts`);

/** The fonts are the only files that a page can load. */
export function pageOptions(): vscode.WebviewOptions {
  return { enableScripts: true, localResourceRoots: [fonts()] };
}

export function pageAssets(webview: vscode.Webview): PageAssets {
  const address = (file: string): string =>
    webview.asWebviewUri(vscode.Uri.joinPath(fonts(), file)).toString();
  return {
    cspSource: webview.cspSource,
    sans: address("geist.woff2"),
    mono: address("geist-mono.woff2"),
  };
}

export function nonce(): string {
  return randomBytes(16).toString("base64");
}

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
