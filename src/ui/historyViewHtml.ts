// ABOUTME: Markup, styles and browser-side script for the read-only history entry view.
// ABOUTME: Split from historyView.ts so neither file mixes UI text with extension logic.

import type { HistoryEntry } from "../core/types";
import { baseScript } from "./script";
import { baseStyles } from "./style";
import type { PageAssets } from "./theme";
import { csp, embed, nonce } from "./webview";

export function historyViewHtml(assets: PageAssets, entry: HistoryEntry): string {
  const n = nonce();
  const data = embed(entry);
  return /* html */ `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(n, assets)}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
${baseStyles(assets)}
  /* The window scrolls, not a part of the page: that takes the keyboard without a click. */
  body { height: auto; overflow: visible; }
  .actions {
    position: sticky; top: 0; z-index: 1;
    gap: var(--sp-2) var(--sp-3);
    background: var(--background);
    border-bottom: 1px solid var(--border);
  }
  .head { padding: var(--sp-4); background: var(--panel); border-bottom: 1px solid var(--border); }
  .line { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-1) var(--sp-3); }
  .method { font-weight: 600; }
  .url { word-break: break-all; min-width: 0; }
  .meta { color: var(--muted); font-size: 13px; margin-top: var(--sp-2); font-variant-numeric: tabular-nums; }
  section { padding: var(--sp-4) var(--sp-4) 0; }
  section:last-child { padding-bottom: var(--sp-4); }
  h2 { margin: 0 0 var(--sp-2); }
  section pre { padding: var(--sp-3) var(--sp-4); }
</style></head>
<body>
<div class="toolbar actions">
  <button class="primary" id="again">Run again</button>
  <span class="hint">Re-sends this call. Variables resolve again from the keychain.</span>
</div>
<div id="root"></div>
<script nonce="${n}" type="application/json" id="d">${data}</script>
<script nonce="${n}">
${baseScript}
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
    fill(add('pre', 'card', undefined, host));
  };
  const headerLines = (headers) => headers.map(([k, v]) => k + ': ' + v).join('\\n');

  const head = add('div', 'head');
  const line = add('div', 'line', undefined, head);
  add('span', 'method mono m-' + e.method, e.method, line);
  add('span', 'url mono', e.url, line);
  const ok = e.response && e.response.status < 400;
  const meta = add('div', 'meta', undefined, head);
  if (e.response) {
    add('span', 'pill ' + (ok ? 'ok' : 'bad'), e.response.status + ' ' + e.response.statusText, meta);
    add('span', null, ' · ' + e.response.durationMs + ' ms · ' + formatBytes(e.response.sizeBytes), meta);
  } else {
    add('span', 'pill bad', 'Failed', meta);
    add('span', null, ' · ' + (e.error || 'unknown error'), meta);
  }
  add('div', 'meta', e.spaceName + ' · ' + new Date(e.at).toLocaleString(), head);
  if (e.response && e.response.notice) { add('div', 'banner warn', e.response.notice); }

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
