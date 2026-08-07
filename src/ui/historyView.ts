// ABOUTME: Read-only view of one recorded call — request and response, as stored.
// ABOUTME: Everything shown here has already been redacted by the send pipeline.

import * as vscode from "vscode";
import type { HistoryEntry } from "../core/types";
import { csp, embed, nonce } from "./webview";
import { baseStyles } from "./style";

/** Read-only view of a stored history entry, with a one-click re-run. */
export class HistoryView {
  static show(entry: HistoryEntry, onRunAgain: (entry: HistoryEntry) => void): void {
    const panel = vscode.window.createWebviewPanel(
      "dispatch.history",
      `${entry.method} ${entry.name}`,
      vscode.ViewColumn.Active,
      { enableScripts: true }
    );
    panel.webview.onDidReceiveMessage((raw: unknown) => {
      if (raw !== null && typeof raw === "object" && (raw as { type?: unknown }).type === "again") {
        onRunAgain(entry);
      }
    });
    const n = nonce();
    const data = embed(entry);
    panel.webview.html = /* html */ `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(n)}">
<style>
${baseStyles}
  body { overflow: auto; }
  h2 { font-size: var(--label); font-weight: 600; text-transform: uppercase; letter-spacing: .06em;
       color: var(--faint); margin: var(--sp-4) var(--sp-3) var(--sp-1); }
  .head { padding: var(--sp-3); border-bottom: 1px solid var(--hairline); }
  .url { font-family: var(--vscode-editor-font-family); word-break: break-all; }
  .meta { color: var(--muted); margin-top: var(--sp-1); font-size: 12px; }
  pre { margin: 0 var(--sp-3); padding: var(--sp-3); border-radius: var(--radius);
        background: var(--vscode-textCodeBlock-background, transparent);
        border: 1px solid var(--hairline); overflow: auto; line-height: 1.6;
        white-space: pre-wrap; word-break: break-word;
        font-family: var(--vscode-editor-font-family); }
  .ok { color: var(--vscode-charts-green, #2ea043); }
  .bad { color: var(--vscode-charts-red, #f85149); }
  .actions { display: flex; gap: var(--sp-2); align-items: center; padding: var(--sp-3);
             border-bottom: 1px solid var(--hairline); }
  .actions .why { font-size: 12px; color: var(--muted); }
</style></head>
<body>
<div class="actions">
  <button id="again">Run again</button>
  <span class="why">Re-sends this call; variables resolve again from the keychain.</span>
</div>
<div id="root"></div>
<script nonce="${n}" type="application/json" id="d">${data}</script>
<script nonce="${n}">
  const vscode = acquireVsCodeApi();
  document.getElementById('again').addEventListener('click', () =>
    vscode.postMessage({ type: 'again' }));
  const e = JSON.parse(document.getElementById('d').textContent);
  const root = document.getElementById('root');
  const add = (tag, cls, text, parent) => {
    const node = document.createElement(tag);
    if (cls) { node.className = cls; }
    if (text !== undefined) { node.textContent = text; }
    (parent || root).appendChild(node);
    return node;
  };
  const head = add('div', 'head');
  add('div', 'url', e.method + '  ' + e.url, head);
  const status = e.response
    ? e.response.status + ' ' + e.response.statusText + ' · ' + e.response.durationMs + ' ms · ' + e.response.sizeBytes + ' bytes'
    : 'Failed: ' + (e.error || 'unknown error');
  add('div', 'meta ' + (e.response && e.response.status < 400 ? 'ok' : 'bad'), status, head);
  add('div', 'meta', e.spaceName + ' · ' + new Date(e.at).toLocaleString(), head);

  if (e.requestHeaders && e.requestHeaders.length) {
    add('h2', null, 'Request headers');
    add('pre', null, e.requestHeaders.map(([k, v]) => k + ': ' + v).join('\\n'));
  }
  if (e.requestBody) {
    add('h2', null, 'Request body');
    add('pre', null, e.requestBody);
  }
  if (e.response) {
    add('h2', null, 'Response headers');
    add('pre', null, e.response.headers.map(([k, v]) => k + ': ' + v).join('\\n'));
    add('h2', null, 'Response body' + (e.response.bodyTruncated ? ' (truncated or not stored)' : ''));
    let body = e.response.body;
    try { body = JSON.stringify(JSON.parse(body), null, 2); } catch (_) { /* not json */ }
    add('pre', null, body);
  }
</script></body></html>`;
  }
}
