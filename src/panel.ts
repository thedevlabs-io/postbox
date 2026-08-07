// ABOUTME: The request tab — method/URL bar, params/headers/body/auth editors and the response pane.
// ABOUTME: One panel per request; edits post back to the extension, which owns all persistence.

import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import type { HistoryEntry, RequestDef, ResponseSummary } from "./types";
import { METHODS } from "./types";

export interface PanelCallbacks {
  onChange(request: RequestDef): void;
  onSend(request: RequestDef): void;
  onCodegen(request: RequestDef, target: string): void;
  onEditVariables(spaceId: string): void;
}

function nonce(): string {
  return randomBytes(16).toString("base64");
}

function csp(n: string): string {
  return [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `script-src 'nonce-${n}'`,
  ].join("; ");
}

export class RequestPanel {
  private static readonly open = new Map<string, RequestPanel>();

  private constructor(private readonly panel: vscode.WebviewPanel) {}

  static show(request: RequestDef, callbacks: PanelCallbacks): RequestPanel {
    const existing = RequestPanel.open.get(request.id);
    if (existing) {
      existing.panel.reveal(existing.panel.viewColumn);
      existing.load(request);
      return existing;
    }

    const panel = vscode.window.createWebviewPanel(
      "dispatch.request",
      request.name,
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: true }
    );
    const wrapper = new RequestPanel(panel);
    RequestPanel.open.set(request.id, wrapper);
    panel.onDidDispose(() => RequestPanel.open.delete(request.id));

    panel.webview.html = RequestPanel.html();
    panel.webview.onDidReceiveMessage((raw: unknown) => {
      if (raw === null || typeof raw !== "object") {
        return;
      }
      const msg = raw as { type?: unknown; request?: unknown; target?: unknown; spaceId?: unknown };
      const incoming = msg.request as RequestDef | undefined;
      if (msg.type === "ready") {
        wrapper.load(request);
      } else if (msg.type === "change" && incoming) {
        callbacks.onChange(incoming);
      } else if (msg.type === "send" && incoming) {
        callbacks.onChange(incoming);
        callbacks.onSend(incoming);
      } else if (msg.type === "codegen" && incoming) {
        callbacks.onCodegen(incoming, String(msg.target));
      } else if (msg.type === "variables") {
        callbacks.onEditVariables(String(msg.spaceId));
      }
    });
    return wrapper;
  }

  static close(requestId: string): void {
    RequestPanel.open.get(requestId)?.panel.dispose();
  }

  load(request: RequestDef): void {
    this.panel.title = request.name;
    void this.panel.webview.postMessage({ type: "load", request, methods: METHODS });
  }

  pending(): void {
    void this.panel.webview.postMessage({ type: "pending" });
  }

  respond(response: ResponseSummary, missing: string[]): void {
    void this.panel.webview.postMessage({ type: "response", response, missing });
  }

  fail(message: string): void {
    void this.panel.webview.postMessage({ type: "failed", message });
  }

  static isOpen(requestId: string): boolean {
    return RequestPanel.open.has(requestId);
  }

  static get(requestId: string): RequestPanel | undefined {
    return RequestPanel.open.get(requestId);
  }

  private static html(): string {
    const n = nonce();
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(n)}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground);
         margin: 0; font-size: 13px; }
  .bar { display: flex; gap: 6px; padding: 10px 12px; align-items: center;
         border-bottom: 1px solid var(--vscode-panel-border); }
  select, input, textarea { font: inherit; color: var(--vscode-input-foreground);
    background: var(--vscode-input-background);
    border: 1px solid var(--vscode-input-border, transparent);
    border-radius: 4px; padding: 5px 8px; }
  select { background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); }
  input.url { flex: 1; font-family: var(--vscode-editor-font-family); }
  button { font: inherit; border: none; border-radius: 4px; padding: 5px 12px; cursor: pointer;
           color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button.secondary { color: var(--vscode-button-secondaryForeground);
                     background: var(--vscode-button-secondaryBackground); }
  button:hover { opacity: .9; }
  .tabs { display: flex; gap: 2px; padding: 0 12px; border-bottom: 1px solid var(--vscode-panel-border); }
  .tabs button { background: transparent; color: var(--vscode-foreground); opacity: .65;
                 border-bottom: 2px solid transparent; border-radius: 0; padding: 8px 12px; }
  .tabs button.active { opacity: 1; border-bottom-color: var(--vscode-focusBorder); }
  .pane { padding: 12px; display: none; }
  .pane.active { display: block; }
  table { border-collapse: collapse; width: 100%; }
  td { padding: 3px 4px; }
  td.check { width: 24px; }
  input.k, input.v { width: 100%; box-sizing: border-box; font-family: var(--vscode-editor-font-family); }
  textarea { width: 100%; box-sizing: border-box; min-height: 180px;
             font-family: var(--vscode-editor-font-family); }
  .row-actions { width: 28px; text-align: center; }
  .x { background: transparent; color: var(--vscode-foreground); opacity: .5; padding: 2px 6px; }
  .x:hover { opacity: 1; }
  .hint { opacity: .65; font-size: 12px; margin-top: 8px; }
  .status { display: flex; gap: 12px; align-items: center; padding: 8px 12px;
            border-top: 1px solid var(--vscode-panel-border);
            border-bottom: 1px solid var(--vscode-panel-border); }
  .code { font-weight: 600; }
  .ok { color: var(--vscode-testing-iconPassed, #2ea043); }
  .bad { color: var(--vscode-testing-iconFailed, #f85149); }
  pre { margin: 0; padding: 12px; overflow: auto; max-height: 45vh;
        font-family: var(--vscode-editor-font-family); white-space: pre-wrap; word-break: break-word; }
  .warn { padding: 8px 12px; background: var(--vscode-inputValidation-warningBackground, transparent);
          border-bottom: 1px solid var(--vscode-panel-border); font-size: 12px; }
  label.inline { display: inline-flex; align-items: center; gap: 6px; margin-right: 14px; }
  .auth-field { margin-top: 8px; display: none; }
  .auth-field.on { display: block; }
  .auth-field input { width: 320px; max-width: 100%; }
</style>
</head>
<body>
  <div class="bar">
    <select id="method"></select>
    <input class="url" id="url" placeholder="https://api.example.com/{{path}}" spellcheck="false">
    <button id="send">Send</button>
    <select id="codegen" title="Copy this request as code">
      <option value="">Copy as…</option>
      <option value="curl">curl</option>
      <option value="fetch">fetch</option>
      <option value="axios">axios</option>
    </select>
    <button class="secondary" id="vars" title="Edit this space's variables">Variables</button>
  </div>

  <div class="tabs">
    <button data-tab="params" class="active">Params</button>
    <button data-tab="headers">Headers</button>
    <button data-tab="body">Body</button>
    <button data-tab="auth">Auth</button>
  </div>

  <div class="pane active" id="pane-params"><table id="params"></table>
    <div class="hint">Query parameters. Values support {{variables}}.</div></div>
  <div class="pane" id="pane-headers"><table id="headers"></table></div>
  <div class="pane" id="pane-body">
    <div>
      <label class="inline"><input type="radio" name="bodymode" value="none">None</label>
      <label class="inline"><input type="radio" name="bodymode" value="json">JSON</label>
      <label class="inline"><input type="radio" name="bodymode" value="text">Text</label>
      <label class="inline"><input type="radio" name="bodymode" value="form">Form</label>
    </div>
    <div id="body-text-wrap" style="margin-top:8px"><textarea id="body-text" spellcheck="false"></textarea></div>
    <table id="form" style="margin-top:8px"></table>
  </div>
  <div class="pane" id="pane-auth">
    <select id="authkind">
      <option value="none">No auth</option>
      <option value="bearer">Bearer token</option>
      <option value="basic">Basic</option>
      <option value="apiKey">API key header</option>
    </select>
    <div class="auth-field" id="f-token"><input id="auth-token" placeholder="{{token}}" spellcheck="false"></div>
    <div class="auth-field" id="f-basic">
      <input id="auth-user" placeholder="username" spellcheck="false">
      <input id="auth-pass" placeholder="{{password}}" spellcheck="false">
    </div>
    <div class="auth-field" id="f-header"><input id="auth-header" placeholder="X-API-Key" spellcheck="false"></div>
    <div class="hint">Point these at a secret variable — {{api_key}} — so the value stays in the OS keychain.</div>
  </div>

  <div class="warn" id="warn" style="display:none"></div>
  <div class="status" id="status" style="display:none">
    <span class="code" id="code"></span>
    <span id="timing"></span>
    <span style="margin-left:auto"></span>
    <button class="secondary" id="respToggle">Headers</button>
  </div>
  <pre id="respBody"></pre>
  <pre id="respHeaders" style="display:none"></pre>

<script nonce="${n}">
  const vscode = acquireVsCodeApi();
  let request = null;
  let showingHeaders = false;

  const el = (id) => document.getElementById(id);

  function push() {
    if (request) { vscode.postMessage({ type: 'change', request }); }
  }

  function kvTable(tableId, rows, onChange) {
    const table = el(tableId);
    table.innerHTML = '';
    const render = () => {
      table.innerHTML = '';
      rows.forEach((row, i) => {
        const tr = document.createElement('tr');

        const c = document.createElement('td');
        c.className = 'check';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = row.enabled !== false;
        box.addEventListener('change', () => { row.enabled = box.checked; onChange(); });
        c.appendChild(box);
        tr.appendChild(c);

        const kd = document.createElement('td');
        const k = document.createElement('input');
        k.className = 'k';
        k.value = row.key;
        k.placeholder = 'key';
        k.addEventListener('input', () => { row.key = k.value; onChange(); });
        kd.appendChild(k);
        tr.appendChild(kd);

        const vd = document.createElement('td');
        const v = document.createElement('input');
        v.className = 'v';
        v.value = row.value;
        v.placeholder = 'value';
        v.addEventListener('input', () => { row.value = v.value; onChange(); });
        vd.appendChild(v);
        tr.appendChild(vd);

        const ad = document.createElement('td');
        ad.className = 'row-actions';
        const x = document.createElement('button');
        x.className = 'x';
        x.textContent = '✕';
        x.title = 'Remove';
        x.addEventListener('click', () => { rows.splice(i, 1); render(); onChange(); });
        ad.appendChild(x);
        tr.appendChild(ad);

        table.appendChild(tr);
      });

      const addRow = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      const add = document.createElement('button');
      add.className = 'secondary';
      add.textContent = '+ Add row';
      add.addEventListener('click', () => {
        rows.push({ key: '', value: '', enabled: true });
        render();
        onChange();
      });
      td.appendChild(add);
      addRow.appendChild(td);
      table.appendChild(addRow);
    };
    render();
  }

  function paintAuth() {
    const kind = request.auth.kind;
    el('authkind').value = kind;
    el('f-token').className = 'auth-field' + (kind === 'bearer' || kind === 'apiKey' ? ' on' : '');
    el('f-basic').className = 'auth-field' + (kind === 'basic' ? ' on' : '');
    el('f-header').className = 'auth-field' + (kind === 'apiKey' ? ' on' : '');
  }

  function paintBody() {
    const mode = request.body.mode;
    document.querySelectorAll('input[name=bodymode]').forEach((r) => { r.checked = r.value === mode; });
    el('body-text-wrap').style.display = (mode === 'json' || mode === 'text') ? '' : 'none';
    el('form').style.display = mode === 'form' ? '' : 'none';
  }

  function render() {
    const method = el('method');
    if (!method.options.length) {
      for (const m of METHODS) {
        const o = document.createElement('option');
        o.value = m; o.textContent = m;
        method.appendChild(o);
      }
    }
    method.value = request.method;
    el('url').value = request.url;
    kvTable('params', request.params, push);
    kvTable('headers', request.headers, push);
    kvTable('form', request.body.form, push);
    el('body-text').value = request.body.text;
    el('auth-token').value = request.auth.token;
    el('auth-user').value = request.auth.username;
    el('auth-pass').value = request.auth.password;
    el('auth-header').value = request.auth.headerName;
    paintAuth();
    paintBody();
  }

  let METHODS = [];

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m.type === 'load') {
      request = m.request;
      METHODS = m.methods;
      render();
    } else if (m.type === 'pending') {
      el('status').style.display = 'flex';
      el('code').textContent = '…';
      el('code').className = 'code';
      el('timing').textContent = 'sending';
      el('respBody').textContent = '';
      el('respHeaders').textContent = '';
      el('warn').style.display = 'none';
    } else if (m.type === 'response') {
      const r = m.response;
      el('status').style.display = 'flex';
      el('code').textContent = r.status + ' ' + r.statusText;
      el('code').className = 'code ' + (r.status < 400 ? 'ok' : 'bad');
      el('timing').textContent = r.durationMs + ' ms · ' + r.sizeBytes + ' bytes'
        + (r.bodyTruncated ? ' · body truncated' : '');
      let body = r.body;
      try { body = JSON.stringify(JSON.parse(r.body), null, 2); } catch (_) { /* not json */ }
      el('respBody').textContent = body;
      el('respHeaders').textContent = r.headers.map(([k, v]) => k + ': ' + v).join('\\n');
      if (m.missing && m.missing.length) {
        el('warn').style.display = 'block';
        el('warn').textContent = 'Undefined variables sent through as-is: ' + m.missing.join(', ');
      } else {
        el('warn').style.display = 'none';
      }
    } else if (m.type === 'failed') {
      el('status').style.display = 'flex';
      el('code').textContent = 'Failed';
      el('code').className = 'code bad';
      el('timing').textContent = '';
      el('respBody').textContent = m.message;
    }
  });

  el('method').addEventListener('change', () => { request.method = el('method').value; push(); });
  el('url').addEventListener('input', () => { request.url = el('url').value; push(); });
  el('send').addEventListener('click', () => vscode.postMessage({ type: 'send', request }));
  el('vars').addEventListener('click', () =>
    vscode.postMessage({ type: 'variables', spaceId: request.spaceId }));
  el('codegen').addEventListener('change', () => {
    const target = el('codegen').value;
    if (target) { vscode.postMessage({ type: 'codegen', request, target }); }
    el('codegen').value = '';
  });

  document.querySelectorAll('.tabs button').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.tabs button').forEach((x) => x.classList.remove('active'));
      document.querySelectorAll('.pane').forEach((p) => p.classList.remove('active'));
      b.classList.add('active');
      el('pane-' + b.dataset.tab).classList.add('active');
    });
  });

  document.querySelectorAll('input[name=bodymode]').forEach((r) => {
    r.addEventListener('change', () => { request.body.mode = r.value; paintBody(); push(); });
  });
  el('body-text').addEventListener('input', () => { request.body.text = el('body-text').value; push(); });
  el('authkind').addEventListener('change', () => {
    request.auth.kind = el('authkind').value; paintAuth(); push();
  });
  el('auth-token').addEventListener('input', () => { request.auth.token = el('auth-token').value; push(); });
  el('auth-user').addEventListener('input', () => { request.auth.username = el('auth-user').value; push(); });
  el('auth-pass').addEventListener('input', () => { request.auth.password = el('auth-pass').value; push(); });
  el('auth-header').addEventListener('input', () => { request.auth.headerName = el('auth-header').value; push(); });

  el('respToggle').addEventListener('click', () => {
    showingHeaders = !showingHeaders;
    el('respToggle').textContent = showingHeaders ? 'Body' : 'Headers';
    el('respBody').style.display = showingHeaders ? 'none' : '';
    el('respHeaders').style.display = showingHeaders ? '' : 'none';
  });

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
  }
}

/** Read-only view of a stored history entry. */
export class HistoryView {
  static show(entry: HistoryEntry): void {
    const panel = vscode.window.createWebviewPanel(
      "dispatch.history",
      `${entry.method} ${entry.name}`,
      vscode.ViewColumn.Active,
      { enableScripts: true }
    );
    const n = nonce();
    const data = JSON.stringify(entry).replace(/</g, "\\u003c");
    panel.webview.html = /* html */ `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(n)}">
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); margin: 0; font-size: 13px; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .04em; opacity: .6;
       margin: 16px 12px 6px; }
  .head { padding: 12px; border-bottom: 1px solid var(--vscode-panel-border); }
  .url { font-family: var(--vscode-editor-font-family); word-break: break-all; }
  .meta { opacity: .7; margin-top: 4px; }
  pre { margin: 0 12px; padding: 10px; background: var(--vscode-textCodeBlock-background, transparent);
        border-radius: 4px; overflow: auto; white-space: pre-wrap; word-break: break-word;
        font-family: var(--vscode-editor-font-family); }
  .ok { color: var(--vscode-testing-iconPassed, #2ea043); }
  .bad { color: var(--vscode-testing-iconFailed, #f85149); }
</style></head>
<body><div id="root"></div>
<script nonce="${n}" type="application/json" id="d">${data}</script>
<script nonce="${n}">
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
