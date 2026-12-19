// ABOUTME: Markup, styles and browser-side script for the request tab.
// ABOUTME: Split from requestPanel.ts so neither file mixes UI text with extension logic.

import { csp, nonce } from "./webview";
import { baseScript } from "./script";
import { baseStyles } from "./style";

export function requestPanelHtml(): string {
  const n = nonce();
  // frame-src allows the sandboxed srcdoc iframe used to preview HTML responses.
  // The iframe inherits this CSP, so previewed markup cannot run scripts or
  // fetch anything; sandbox="" removes the rest.
  const policy = `${csp(n)}; frame-src 'self'`;
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
${baseStyles}

  body { display: flex; flex-direction: column; }

  /* ---- address bar ------------------------------------------------------ */

  /* The method/URL/Send group takes the row; the secondary actions sit to the
     right and drop to their own line when the tab is too narrow for both. */
  .bar { padding-bottom: var(--sp-2); }
  .bar .address { flex: 1 1 320px; min-width: 0; }
  .bar .actions { margin-left: auto; }
  select.method {
    font-family: var(--vscode-editor-font-family);
    font-weight: 600;
    letter-spacing: .03em;
    min-width: 92px;
    flex: none;
  }

  input.url {
    flex: 1 1 160px;
    min-width: 0;
    font-family: var(--vscode-editor-font-family);
  }

  .chips {
    display: flex; flex-wrap: wrap; gap: var(--sp-1);
    padding: 0 var(--sp-4) var(--sp-3); flex: none;
  }
  .chips:empty { display: none; }
  .chip {
    font-family: var(--vscode-editor-font-family);
    font-size: 11px;
    line-height: 18px;
    padding: 0 8px;
    border-radius: 999px;
    border: 1px solid transparent;
  }
  .chip.known {
    color: var(--ok);
    border-color: color-mix(in srgb, var(--ok) 45%, transparent);
  }
  .chip.unknown {
    color: var(--bad);
    border-color: color-mix(in srgb, var(--bad) 55%, transparent);
  }

  /* ---- split ------------------------------------------------------------ */

  .split {
    flex: 1; display: flex; min-height: 0;
    border-top: 1px solid var(--hairline);
    --req-w: 42%;
    --req-h: 45%;
  }
  .col { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .col.request { width: var(--req-w); flex: none; }
  .col.response { flex: 1; }

  /* A hairline with a wide invisible grab area: thin to look at, easy to hit. */
  .gutter { position: relative; flex: none; width: 1px; background: var(--hairline); }
  .gutter::after {
    content: ""; position: absolute; inset: 0 -4px; cursor: col-resize;
  }
  .gutter:hover, .gutter.dragging { background: var(--vscode-focusBorder); }

  /* Below ~640px the panes sit one above the other and the gutter turns horizontal. */
  .split.stacked { flex-direction: column; }
  .split.stacked .col.request { width: auto; height: var(--req-h); }
  .split.stacked .gutter { width: auto; height: 1px; }
  .split.stacked .gutter::after { inset: -4px 0; cursor: row-resize; }

  /* ---- section tabs ------------------------------------------------------ */

  .tabs {
    display: flex; gap: var(--sp-1); flex-wrap: wrap; flex: none;
    padding: var(--sp-2) var(--sp-4) 0;
    border-bottom: 1px solid var(--hairline);
  }
  .tabs button {
    background: transparent;
    color: var(--muted);
    padding: 4px 10px 8px;
    margin-bottom: -1px;
    border: 0;
    border-bottom: 2px solid transparent;
    border-radius: 0;
  }
  .tabs button:hover { background: transparent; color: var(--vscode-foreground); }
  .tabs button[aria-selected="true"] {
    color: var(--vscode-foreground);
    border-bottom-color: var(--vscode-focusBorder);
  }
  .tabs .count {
    display: inline-block;
    min-width: 16px;
    padding: 0 5px;
    border-radius: 999px;
    font-size: 10px;
    line-height: 16px;
    text-align: center;
    background: var(--vscode-badge-background);
    color: var(--vscode-badge-foreground);
  }
  .tabs .count:empty { display: none; }

  .pane { padding: var(--sp-4); display: none; }
  .pane.active { display: block; }
  .pane .hint { margin-top: var(--sp-3); }

  /* ---- body pane --------------------------------------------------------- */

  .body-head {
    display: flex; align-items: center; gap: var(--sp-2);
    margin-bottom: var(--sp-3); flex-wrap: wrap;
  }
  .body-head .spacer { margin-left: auto; }
  .editor {
    border: 1px solid var(--vscode-input-border, var(--hairline));
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--vscode-input-background);
  }
  .editor textarea {
    display: block;
    width: 100%;
    min-height: 220px;
    resize: vertical;
    border: 0;
    border-radius: 0;
    padding: var(--sp-3);
    background: transparent;
    font-family: var(--vscode-editor-font-family);
    line-height: 1.6;
  }
  .editor textarea:focus-visible { outline: none; }
  .editor:focus-within { border-color: var(--vscode-focusBorder); }
  .editor-foot {
    display: flex; align-items: center; gap: var(--sp-2);
    padding: var(--sp-1) var(--sp-3);
    border-top: 1px solid var(--hairline);
    font-size: 11px;
    color: var(--faint);
  }
  .editor-foot .spacer { margin-left: auto; }

  /* ---- auth pane --------------------------------------------------------- */

  .auth-field { margin-top: var(--sp-4); }

  /* ---- response ---------------------------------------------------------- */

  /* min-height matches the request tabs row, so the two header rows line up across the split. */
  .status { padding: var(--sp-1) var(--sp-4); min-height: 41px; border-bottom: 1px solid var(--hairline); }
  .status .code { font-weight: 600; font-family: var(--vscode-editor-font-family); }
  .status .code:empty { display: none; }
  .status .meta { font-size: 12px; color: var(--muted); }
  pre {
    margin: 0;
    padding: var(--sp-4);
    font-family: var(--vscode-editor-font-family);
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .scroll.framed { display: flex; flex-direction: column; overflow: hidden; }
  iframe { flex: 1; width: 100%; border: 0; background: #fff; }

  .placeholder {
    display: flex; flex-direction: column; gap: var(--sp-2);
    padding: var(--sp-5) var(--sp-4); color: var(--faint); max-width: 48ch;
  }

  .failure {
    margin: var(--sp-4);
    padding: var(--sp-3) var(--sp-4);
    border-left: 3px solid var(--vscode-inputValidation-errorBorder, var(--bad));
    border-radius: var(--radius-sm);
    background: var(--vscode-inputValidation-errorBackground, transparent);
  }
  .failure strong { display: block; margin-bottom: var(--sp-1); }
  .failure pre { padding: 0; }

  /* An indeterminate bar along the top of the response, the same cue VS Code views use. */
  .progress { position: relative; height: 2px; overflow: hidden; flex: none; margin-bottom: -2px; }
  .progress::before {
    content: ""; position: absolute; inset: 0 auto 0 0; width: 30%;
    background: var(--vscode-progressBar-background, var(--vscode-focusBorder));
    animation: progress 1.2s ease-in-out infinite;
  }
  @keyframes progress { from { transform: translateX(-100%); } to { transform: translateX(340%); } }
  @media (prefers-reduced-motion: reduce) {
    .progress::before { animation: none; width: 100%; }
  }
</style>
</head>
<body>
  <div class="toolbar bar">
    <div class="group address">
      <select class="method" id="method" aria-label="HTTP method"></select>
      <input class="url" id="url" spellcheck="false" autocomplete="off"
             placeholder="https://api.example.com/{{path}}?id={{userId}}" aria-label="Request URL">
      <button class="primary" id="send" title="Send the request (Ctrl+Enter)">Send</button>
    </div>
    <div class="group actions">
      <button class="secondary" id="copy" title="Copy this request as curl, fetch or axios">Copy as…</button>
      <button class="secondary" id="vars" title="Open the variables tab">Variables</button>
      <button class="ghost" id="expand" title="Give the response the whole tab">Expand</button>
    </div>
  </div>
  <div class="chips" id="chips"></div>

  <div class="split" id="split">
    <section class="col request" id="requestCol" aria-label="Request">
      <div class="tabs" id="reqTabs" role="tablist">
        <button data-tab="params" role="tab" aria-selected="true">Params<span class="count" id="count-params"></span></button>
        <button data-tab="headers" role="tab" aria-selected="false">Headers<span class="count" id="count-headers"></span></button>
        <button data-tab="body" role="tab" aria-selected="false">Body<span class="count" id="count-body"></span></button>
        <button data-tab="auth" role="tab" aria-selected="false">Auth<span class="count" id="count-auth"></span></button>
      </div>
      <div class="scroll">
        <div class="pane active" id="pane-params">
          <table class="grid" id="params"></table>
          <p class="hint">Params stay in step with the URL above, in both directions.</p>
        </div>

        <div class="pane" id="pane-headers">
          <table class="grid" id="headers"></table>
        </div>

        <div class="pane" id="pane-body">
          <div class="body-head">
            <span class="segmented" id="bodymode" role="group" aria-label="Body type">
              <button data-mode="none" aria-pressed="true">None</button>
              <button data-mode="json" aria-pressed="false">JSON</button>
              <button data-mode="text" aria-pressed="false">Text</button>
              <button data-mode="form" aria-pressed="false">Form</button>
            </span>
            <span class="spacer"></span>
            <button class="ghost" id="format" hidden>Format JSON</button>
          </div>

          <p id="body-none" class="empty">No body is sent with this request.</p>

          <div class="editor" id="body-editor" hidden>
            <textarea id="body-text" spellcheck="false" aria-label="Request body"></textarea>
            <div class="editor-foot">
              <span id="body-kind">JSON</span>
              <span class="spacer"></span>
              <span id="body-size"></span>
            </div>
          </div>

          <table class="grid" id="form" hidden></table>
          <p class="hint" id="body-hint" hidden>GET and HEAD are sent without a body.</p>
        </div>

        <div class="pane" id="pane-auth">
          <span class="segmented" id="authkind" role="group" aria-label="Auth type">
            <button data-kind="none" aria-pressed="true">None</button>
            <button data-kind="bearer" aria-pressed="false">Bearer</button>
            <button data-kind="basic" aria-pressed="false">Basic</button>
            <button data-kind="apiKey" aria-pressed="false">API key</button>
          </span>

          <div class="auth-field narrow" id="f-bearer" hidden>
            <label class="field"><span class="label">Token</span>
              <input class="mono" id="auth-token" placeholder="{{token}}" spellcheck="false"></label>
          </div>
          <div class="auth-field narrow" id="f-basic" hidden>
            <label class="field"><span class="label">Username</span>
              <input class="mono" id="auth-user" placeholder="username" spellcheck="false"></label>
            <label class="field"><span class="label">Password</span>
              <input class="mono" id="auth-pass" placeholder="{{password}}" spellcheck="false"></label>
          </div>
          <div class="auth-field narrow" id="f-apikey" hidden>
            <label class="field"><span class="label">Header name</span>
              <input class="mono" id="auth-header" placeholder="X-API-Key" spellcheck="false"></label>
            <label class="field"><span class="label">Key</span>
              <input class="mono" id="auth-key" placeholder="{{api_key}}" spellcheck="false"></label>
          </div>
          <p class="hint narrow">
            Point these at a secret variable, such as <span class="mono">{{api_key}}</span>, so the value
            stays in the OS keychain and out of exports.
          </p>
        </div>
      </div>
    </section>

    <div class="gutter" id="gutter" role="separator" aria-orientation="vertical"
         title="Drag to resize. Double-click to reset."></div>

    <section class="col response" aria-label="Response">
      <div class="progress" id="progress" hidden></div>
      <div class="banner warn" id="warn" hidden></div>
      <div class="toolbar status" id="status" hidden>
        <span class="code" id="code"></span>
        <span class="meta" id="timing"></span>
        <span class="segmented" id="rtabs" role="group" aria-label="Response view">
          <button data-view="pretty" aria-pressed="true">Pretty</button>
          <button data-view="raw" aria-pressed="false">Raw</button>
          <button data-view="preview" id="previewTab" aria-pressed="false" hidden>Preview</button>
          <button data-view="headers" aria-pressed="false">Headers</button>
        </span>
        <span class="spacer"></span>
        <button class="ghost" id="copyResp" title="Copy the response body, or the headers when that view is open">Copy</button>
      </div>
      <div class="scroll" id="respBody">
        <div class="placeholder">
          <p>Press <kbd>Send</kbd> or <kbd class="mod">Ctrl</kbd>+<kbd>Enter</kbd> to make the call. The response lands here.</p>
          <p class="hint">Use <span class="mono">{{variables}}</span> anywhere in the request.
          They're listed under the URL, green when they resolve.</p>
        </div>
      </div>
    </section>
  </div>

<script nonce="${n}">
${baseScript}
  const vscode = acquireVsCodeApi();
  let request = null;
  let METHODS = [];
  let known = new Set();
  let response = null;
  let view = 'pretty';
  let expanded = false;
  let sending = false;

  const el = (id) => document.getElementById(id);
  const MOD = navigator.userAgent.includes('Mac') ? 'Cmd' : 'Ctrl';
  const push = () => { if (request) { vscode.postMessage({ type: 'change', request }); } };
  const show = (id, on) => { el(id).hidden = !on; };

  function segmented(hostId, value, attr) {
    for (const button of el(hostId).querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset[attr] === value));
    }
  }

  // ---- variables ---------------------------------------------------------

  const TOKEN = /\\{\\{\\s*([\\w.-]+)\\s*\\}\\}/g;

  function namesIn(text) {
    const out = [];
    let m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(String(text || ''))) !== null) {
      if (!out.includes(m[1])) { out.push(m[1]); }
    }
    return out;
  }

  function everyName() {
    if (!request) { return []; }
    const texts = [request.url, request.auth.token, request.auth.username,
                   request.auth.password, request.auth.headerName];
    if (request.body.mode === 'json' || request.body.mode === 'text') { texts.push(request.body.text); }
    for (const rows of [request.params, request.headers, request.body.form]) {
      for (const row of rows) {
        if (row.enabled !== false) { texts.push(row.key, row.value); }
      }
    }
    const all = [];
    for (const text of texts) {
      for (const name of namesIn(text)) {
        if (!all.includes(name)) { all.push(name); }
      }
    }
    return all;
  }

  function markInput(input) {
    input.classList.toggle('bad-var', namesIn(input.value).some((name) => !known.has(name)));
  }

  function paintChips() {
    const host = el('chips');
    host.innerHTML = '';
    for (const name of everyName()) {
      const chip = document.createElement('span');
      const isKnown = known.has(name);
      chip.className = 'chip ' + (isKnown ? 'known' : 'unknown');
      chip.textContent = '{{' + name + '}}';
      chip.title = isKnown ? 'Defined. It will be substituted.' : 'Not defined in this space or globally.';
      host.appendChild(chip);
    }
    document.querySelectorAll('.grid input, input.url, #auth-token, #auth-user, #auth-pass, #auth-header, #auth-key')
      .forEach(markInput);
    markInput(el('body-text'));
  }

  // ---- url <-> params ----------------------------------------------------

  function splitUrl(url) {
    const mark = url.indexOf('?');
    if (mark < 0) { return { base: url, params: [] }; }
    const params = [];
    for (const pair of url.slice(mark + 1).split('&')) {
      if (pair === '') { continue; }
      const eq = pair.indexOf('=');
      params.push({
        key: eq < 0 ? pair : pair.slice(0, eq),
        value: eq < 0 ? '' : pair.slice(eq + 1),
        enabled: true,
      });
    }
    return { base: url.slice(0, mark), params };
  }

  function joinUrl(base, params) {
    const query = params
      .filter((p) => p.enabled !== false && p.key.trim() !== '')
      .map((p) => (p.value === '' ? p.key : p.key + '=' + p.value))
      .join('&');
    return query === '' ? base : base + '?' + query;
  }

  function syncUrlFromParams() {
    el('url').value = joinUrl(request.url, request.params);
    paintChips();
    paintCounts();
  }

  function syncParamsFromUrl() {
    const parsed = splitUrl(el('url').value);
    const kept = request.params.filter((row) => row.enabled === false || row.key.trim() === '');
    request.url = parsed.base;
    request.params = [...parsed.params, ...kept];
    renderTable('params', request.params, onParamsChanged);
    paintChips();
    paintCounts();
    push();
  }

  function onParamsChanged() {
    syncUrlFromParams();
    push();
  }

  // ---- tables ------------------------------------------------------------

  const NOUN = { params: 'param', headers: 'header', form: 'field' };

  function renderTable(tableId, rows, onChange) {
    const table = el(tableId);
    table.innerHTML = '';

    const head = document.createElement('tr');
    for (const [text, cls] of [['', 'check'], ['Key', ''], ['Value', ''], ['', 'act']]) {
      const th = document.createElement('th');
      th.textContent = text;
      th.className = cls;
      head.appendChild(th);
    }
    table.appendChild(head);

    const addRow = () => {
      rows.push({ key: '', value: '', enabled: true });
      renderTable(tableId, rows, onChange);
      onChange();
      const inputs = el(tableId).querySelectorAll('tr.row input[type="text"], tr.row input:not([type])');
      if (inputs.length) { inputs[inputs.length - 2].focus(); }
    };

    rows.forEach((row, i) => {
      const tr = document.createElement('tr');
      tr.className = 'row';

      const c = document.createElement('td');
      c.className = 'check';
      c.appendChild(toggle(row.enabled !== false, 'Send this row', (on) => {
        row.enabled = on;
        onChange();
      }));
      tr.appendChild(c);

      for (const field of ['key', 'value']) {
        const td = document.createElement('td');
        const input = document.createElement('input');
        input.value = row[field];
        input.placeholder = field;
        input.spellcheck = false;
        input.addEventListener('input', () => {
          row[field] = input.value;
          markInput(input);
          onChange();
        });
        // Enter in the last cell starts a new row, so a list can be typed straight through.
        if (field === 'value') {
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && i === rows.length - 1) {
              e.preventDefault();
              addRow();
            }
          });
        }
        td.appendChild(input);
        tr.appendChild(td);
      }

      const ad = document.createElement('td');
      ad.className = 'act';
      const x = document.createElement('button');
      x.className = 'x';
      x.innerHTML = ICON_CLOSE;
      x.title = 'Remove ' + NOUN[tableId];
      x.setAttribute('aria-label', 'Remove ' + NOUN[tableId]);
      x.addEventListener('click', () => {
        rows.splice(i, 1);
        renderTable(tableId, rows, onChange);
        onChange();
      });
      ad.appendChild(x);
      tr.appendChild(ad);

      table.appendChild(tr);
    });

    const foot = document.createElement('tr');
    foot.className = 'add-row';
    const td = document.createElement('td');
    td.colSpan = 4;
    const add = document.createElement('button');
    add.textContent = '+ Add ' + NOUN[tableId];
    add.addEventListener('click', addRow);
    td.appendChild(add);
    foot.appendChild(td);
    table.appendChild(foot);
  }

  // ---- request rendering -------------------------------------------------

  function paintCounts() {
    const active = (rows) => rows.filter((r) => r.enabled !== false && r.key.trim() !== '').length;
    const set = (id, value) => { el(id).textContent = value ? String(value) : ''; };
    set('count-params', active(request.params));
    set('count-headers', active(request.headers));
    const mode = request.body.mode;
    el('count-body').textContent = mode === 'none' ? '' : mode === 'form'
      ? String(active(request.body.form)) : '•';
    el('count-auth').textContent = request.auth.kind === 'none' ? '' : '•';
  }

  function paintAuth() {
    const kind = request.auth.kind;
    segmented('authkind', kind, 'kind');
    show('f-bearer', kind === 'bearer');
    show('f-basic', kind === 'basic');
    show('f-apikey', kind === 'apiKey');
  }

  function paintBody() {
    const mode = request.body.mode;
    const bodyless = request.method === 'GET' || request.method === 'HEAD';
    segmented('bodymode', mode, 'mode');
    const isText = mode === 'json' || mode === 'text';
    show('body-none', mode === 'none');
    show('body-editor', isText);
    show('form', mode === 'form');
    show('format', mode === 'json');
    el('body-kind').textContent = mode === 'json' ? 'JSON' : 'Plain text';
    show('body-hint', bodyless && mode !== 'none');
    paintBodySize();
  }

  function paintBodySize() {
    const bytes = new TextEncoder().encode(el('body-text').value).length;
    el('body-size').textContent = bytes ? formatBytes(bytes) : '';
  }

  function paintMethod() {
    const method = el('method');
    method.value = request.method;
    method.className = 'method m-' + request.method;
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
    paintMethod();
    el('url').value = joinUrl(request.url, request.params);
    renderTable('params', request.params, onParamsChanged);
    renderTable('headers', request.headers, push);
    renderTable('form', request.body.form, push);
    el('body-text').value = request.body.text;
    el('auth-token').value = request.auth.token;
    el('auth-user').value = request.auth.username;
    el('auth-pass').value = request.auth.password;
    el('auth-header').value = request.auth.headerName;
    el('auth-key').value = request.auth.token;
    paintAuth();
    paintBody();
    paintChips();
    paintCounts();
  }

  // ---- response ----------------------------------------------------------

  function headerValue(name) {
    if (!response) { return ''; }
    const found = response.headers.find(([k]) => k.toLowerCase() === name);
    return found ? found[1] : '';
  }

  const looksHtml = () => headerValue('content-type').toLowerCase().includes('html');

  function paintResponse(failure) {
    const host = el('respBody');
    host.innerHTML = '';
    host.classList.remove('framed');
    if (failure) {
      const box = document.createElement('div');
      box.className = 'failure';
      box.setAttribute('role', 'alert');
      const title = document.createElement('strong');
      title.textContent = 'The request did not complete';
      const pre = document.createElement('pre');
      pre.textContent = failure;
      box.appendChild(title);
      box.appendChild(pre);
      host.appendChild(box);
      return;
    }
    if (!response) {
      const empty = document.createElement('div');
      empty.className = 'placeholder';
      empty.textContent = sending ? 'Waiting for the server…' : 'Press Send to make the call. The response lands here.';
      host.appendChild(empty);
      return;
    }

    if (view === 'preview') {
      const note = document.createElement('div');
      note.className = 'banner';
      note.textContent = 'Rendered in a sandbox. Scripts, forms and remote assets are blocked.';
      host.appendChild(note);
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', '');
      frame.srcdoc = response.body;
      host.appendChild(frame);
      host.classList.add('framed');
      return;
    }

    const pre = document.createElement('pre');
    if (view === 'headers') {
      pre.textContent = response.headers.map(([k, v]) => k + ': ' + v).join('\\n');
    } else if (view === 'raw') {
      pre.textContent = response.body;
    } else {
      let pretty = response.body;
      let isJson = false;
      try { pretty = JSON.stringify(JSON.parse(response.body), null, 2); isJson = true; } catch (_) {}
      if (isJson) { pre.appendChild(colourJson(pretty)); } else { pre.textContent = pretty; }
    }
    host.appendChild(pre);
  }

  function setView(next) {
    view = next;
    segmented('rtabs', next, 'view');
    paintResponse();
  }

  function setSending(on) {
    sending = on;
    const button = el('send');
    button.disabled = on;
    button.textContent = on ? 'Sending…' : 'Send';
    show('progress', on);
  }

  function showResponseTools(on) {
    show('rtabs', on);
    show('copyResp', on);
  }

  function send() {
    if (!request || sending) { return; }
    setSending(true);
    vscode.postMessage({ type: 'send', request });
  }

  // ---- layout ------------------------------------------------------------

  function toggleExpand() {
    expanded = !expanded;
    el('requestCol').hidden = expanded;
    el('gutter').hidden = expanded;
    el('expand').textContent = expanded ? 'Show request' : 'Expand';
    el('expand').title = expanded ? 'Bring the request editor back' : 'Give the response the whole tab';
  }

  (function responsive() {
    const split = el('split');
    const apply = (width) => {
      const stacked = width < 640;
      split.classList.toggle('stacked', stacked);
      el('gutter').setAttribute('aria-orientation', stacked ? 'horizontal' : 'vertical');
    };
    apply(window.innerWidth);
    new ResizeObserver((entries) => apply(entries[0].contentRect.width)).observe(document.body);
  })();

  (function draggable() {
    const gutter = el('gutter');
    const split = el('split');
    let dragging = false;

    const clamp = (ratio) => Math.min(Math.max(ratio, 0.2), 0.8) * 100 + '%';

    window.addEventListener('mousemove', (e) => {
      if (!dragging) { return; }
      const rect = split.getBoundingClientRect();
      if (split.classList.contains('stacked')) {
        split.style.setProperty('--req-h', clamp((e.clientY - rect.top) / rect.height));
      } else {
        split.style.setProperty('--req-w', clamp((e.clientX - rect.left) / rect.width));
      }
      e.preventDefault();
    });
    window.addEventListener('mouseup', () => {
      if (!dragging) { return; }
      dragging = false;
      gutter.classList.remove('dragging');
      document.body.style.userSelect = '';
    });
    gutter.addEventListener('mousedown', (e) => {
      dragging = true;
      gutter.classList.add('dragging');
      document.body.style.userSelect = 'none';
      e.preventDefault();
    });
    gutter.addEventListener('dblclick', () => {
      split.style.removeProperty('--req-w');
      split.style.removeProperty('--req-h');
    });
  })();

  // ---- messages ----------------------------------------------------------

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m.type === 'load') {
      request = m.request;
      METHODS = m.methods;
      known = new Set(m.variables || []);
      render();
    } else if (m.type === 'variables') {
      known = new Set(m.variables || []);
      paintChips();
    } else if (m.type === 'pending') {
      setSending(true);
      show('status', true);
      el('code').textContent = '';
      el('code').className = 'code';
      el('timing').textContent = 'Sending…';
      showResponseTools(false);
      show('warn', false);
      response = null;
      paintResponse();
    } else if (m.type === 'response') {
      setSending(false);
      response = m.response;
      show('status', true);
      el('code').textContent = response.status + ' ' + response.statusText;
      el('code').className = 'code ' + (response.status < 400 ? 'ok' : 'bad');
      el('timing').className = 'meta';
      el('timing').textContent = response.durationMs + ' ms · ' + formatBytes(response.sizeBytes)
        + (response.bodyTruncated ? ' · truncated' : '');
      showResponseTools(true);
      show('previewTab', looksHtml());
      if (view === 'preview' && !looksHtml()) { view = 'pretty'; }
      setView(looksHtml() && view === 'pretty' ? 'preview' : view);
      const missing = m.missing || [];
      show('warn', missing.length > 0);
      el('warn').textContent = 'Sent as-is. No value for: ' + missing.map((k) => '{{' + k + '}}').join(', ');
    } else if (m.type === 'failed') {
      setSending(false);
      response = null;
      show('status', true);
      el('code').textContent = 'Failed';
      el('code').className = 'code bad';
      el('timing').textContent = '';
      show('previewTab', false);
      showResponseTools(false);
      paintResponse(m.message);
    }
  });

  // ---- wiring ------------------------------------------------------------

  el('method').addEventListener('change', () => {
    request.method = el('method').value;
    paintMethod();
    paintBody();
    push();
  });
  el('url').addEventListener('input', syncParamsFromUrl);
  el('url').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); send(); }
  });
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); send(); }
  });
  el('send').addEventListener('click', send);
  el('vars').addEventListener('click', () =>
    vscode.postMessage({ type: 'variables', spaceId: request.spaceId }));
  el('copy').addEventListener('click', () => vscode.postMessage({ type: 'codegen', request }));
  el('expand').addEventListener('click', toggleExpand);
  el('copyResp').addEventListener('click', () => {
    if (!response) { return; }
    const text = view === 'headers'
      ? response.headers.map(([k, v]) => k + ': ' + v).join('\\n')
      : response.body;
    vscode.postMessage({ type: 'copyResponse', text });
  });

  el('format').addEventListener('click', () => {
    try {
      request.body.text = JSON.stringify(JSON.parse(el('body-text').value), null, 2);
      el('body-text').value = request.body.text;
      paintBodySize();
      push();
    } catch (_) {
      el('body-kind').textContent = "Can't format: invalid JSON";
      setTimeout(() => { el('body-kind').textContent = 'JSON'; }, 2200);
    }
  });

  for (const button of el('reqTabs').querySelectorAll('button')) {
    button.addEventListener('click', () => {
      for (const other of el('reqTabs').querySelectorAll('button')) {
        other.setAttribute('aria-selected', String(other === button));
      }
      document.querySelectorAll('.pane').forEach((p) => p.classList.remove('active'));
      el('pane-' + button.dataset.tab).classList.add('active');
    });
  }
  for (const button of el('rtabs').querySelectorAll('button')) {
    button.addEventListener('click', () => setView(button.dataset.view));
  }
  for (const button of el('bodymode').querySelectorAll('button')) {
    button.addEventListener('click', () => {
      request.body.mode = button.dataset.mode;
      paintBody();
      paintChips();
      paintCounts();
      push();
    });
  }
  for (const button of el('authkind').querySelectorAll('button')) {
    button.addEventListener('click', () => {
      request.auth.kind = button.dataset.kind;
      paintAuth();
      paintChips();
      paintCounts();
      push();
    });
  }

  el('body-text').addEventListener('input', () => {
    request.body.text = el('body-text').value;
    paintBodySize();
    paintChips();
    push();
  });

  for (const [id, field] of [['auth-token', 'token'], ['auth-user', 'username'],
                             ['auth-pass', 'password'], ['auth-header', 'headerName'],
                             ['auth-key', 'token']]) {
    el(id).addEventListener('input', () => {
      request.auth[field] = el(id).value;
      markInput(el(id));
      paintChips();
      push();
    });
  }

  document.querySelectorAll('kbd.mod').forEach((key) => { key.textContent = MOD; });
  el('send').title = 'Send the request (' + MOD + '+Enter)';

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}
