// ABOUTME: Read-only view of one recorded call: request and response, as stored.
// ABOUTME: Everything shown here has already been redacted by the send pipeline.

import * as vscode from "vscode";
import type { HistoryEntry } from "../core/types";
import { csp, embed, nonce } from "./webview";
import { baseStyles } from "./style";

/** Read-only view of a stored history entry, with a one-click re-run. */
export class HistoryView {
  static show(entry: HistoryEntry, onRunAgain: (entry: HistoryEntry) => void): void {
    const panel = vscode.window.createWebviewPanel(
      "postbox.history",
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
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
${baseStyles}
  body { overflow: auto; }
  .actions { border-bottom: 1px solid var(--hairline); }
  .head { padding: var(--sp-4); border-bottom: 1px solid var(--hairline); }
  .line { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-2) var(--sp-3); }
  .method { font-family: var(--vscode-editor-font-family); font-weight: 600; letter-spacing: .03em; }
  .m-GET { color: var(--ok); }
  .m-POST { color: var(--info); }
  .m-PUT, .m-PATCH { color: var(--warn); }
  .m-DELETE { color: var(--bad); }
  .url { font-family: var(--vscode-editor-font-family); word-break: break-all; min-width: 0; }
  .meta { color: var(--muted); font-size: 12px; margin-top: var(--sp-2); }
  .meta .code { font-weight: 600; font-family: var(--vscode-editor-font-family); }
  section { padding: var(--sp-4) var(--sp-4) 0; }
  section:last-child { padding-bottom: var(--sp-4); }
  h2 { margin: 0 0 var(--sp-2); }
  pre { margin: 0; padding: var(--sp-3) var(--sp-4); border-radius: var(--radius);
        background: var(--vscode-textCodeBlock-background, transparent);
        border: 1px solid var(--hairline); overflow: auto; line-height: 1.6;
        white-space: pre-wrap; word-break: break-word;
        font-family: var(--vscode-editor-font-family); }
  .k-json { color: var(--vscode-symbolIcon-variableForeground); }
  .s-json { color: var(--vscode-debugTokenExpression-string, #ce9178); }
  .n-json { color: var(--vscode-debugTokenExpression-number, #b5cea8); }
  .b-json { color: var(--vscode-debugTokenExpression-boolean, #569cd6); }
</style></head>
<body>
<div class="toolbar actions">
  <button class="primary" id="again">Run again</button>
  <span class="hint">Re-sends this call. Variables resolve again from the keychain.</span>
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
  const section = (title, fill) => {
    const host = add('section');
    add('h2', 'label', title, host);
    fill(add('pre', null, undefined, host));
  };
  const headerLines = (headers) => headers.map(([k, v]) => k + ': ' + v).join('\\n');

  function colourJson(text) {
    const frag = document.createDocumentFragment();
    const pattern = /("(?:\\\\.|[^"\\\\])*"\\s*:)|("(?:\\\\.|[^"\\\\])*")|(-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)|(true|false|null)/g;
    let last = 0;
    let m;
    while ((m = pattern.exec(text)) !== null) {
      if (m.index > last) { frag.appendChild(document.createTextNode(text.slice(last, m.index))); }
      const span = document.createElement('span');
      span.className = m[1] ? 'k-json' : m[2] ? 's-json' : m[3] ? 'n-json' : 'b-json';
      span.textContent = m[0];
      frag.appendChild(span);
      last = pattern.lastIndex;
    }
    frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }

  const head = add('div', 'head');
  const line = add('div', 'line', undefined, head);
  add('span', 'method m-' + e.method, e.method, line);
  add('span', 'url', e.url, line);
  const ok = e.response && e.response.status < 400;
  const meta = add('div', 'meta', undefined, head);
  if (e.response) {
    add('span', 'code ' + (ok ? 'ok' : 'bad'), e.response.status + ' ' + e.response.statusText, meta);
    add('span', null, ' · ' + e.response.durationMs + ' ms · ' + e.response.sizeBytes + ' bytes', meta);
  } else {
    add('span', 'code bad', 'Failed', meta);
    add('span', null, ' · ' + (e.error || 'unknown error'), meta);
  }
  add('div', 'meta', e.spaceName + ' · ' + new Date(e.at).toLocaleString(), head);

  if (e.requestHeaders && e.requestHeaders.length) {
    section('Request headers', (pre) => { pre.textContent = headerLines(e.requestHeaders); });
  }
  if (e.requestBody) {
    section('Request body', (pre) => { pre.textContent = e.requestBody; });
  }
  if (e.response) {
    section('Response headers', (pre) => { pre.textContent = headerLines(e.response.headers); });
    section('Response body' + (e.response.bodyTruncated ? ' (truncated or not stored)' : ''), (pre) => {
      try {
        pre.appendChild(colourJson(JSON.stringify(JSON.parse(e.response.body), null, 2)));
      } catch (_) {
        pre.textContent = e.response.body;
      }
    });
  }
</script></body></html>`;
  }
}
