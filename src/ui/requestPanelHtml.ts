// ABOUTME: Markup, styles and browser-side script for the request tab.
// ABOUTME: Split from requestPanel.ts so neither file mixes UI text with extension logic.

import { csp, nonce } from "./webview";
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

  .bar { display: flex; gap: var(--sp-2); padding: var(--sp-3); align-items: center; flex: none; }
  select.method {
    font-family: var(--vscode-editor-font-family);
    font-weight: 600;
    letter-spacing: .03em;
    padding-right: var(--sp-2);
    min-width: 96px;
  }
  /* Method colour is the one bit of non-neutral language: it makes a tab
     identifiable at a glance without reading the URL. */
  select.method.m-GET { color: var(--vscode-charts-green, #2ea043); }
  select.method.m-POST { color: var(--vscode-charts-blue, #4a9eff); }
  select.method.m-PUT, select.method.m-PATCH { color: var(--vscode-charts-orange, #f47c20); }
  select.method.m-DELETE { color: var(--vscode-charts-red, #f85149); }

  input.url {
    flex: 1;
    font-family: var(--vscode-editor-font-family);
    padding: 6px 10px;
  }
  .bar .send { min-width: 74px; font-weight: 600; }

  .chips { display: flex; flex-wrap: wrap; gap: var(--sp-1); padding: 0 var(--sp-3) var(--sp-2); flex: none; }
  .chips:empty { display: none; }
  .chip {
    font-family: var(--vscode-editor-font-family);
    font-size: 11px;
    padding: 1px 8px;
    border-radius: 999px;
    border: 1px solid transparent;
  }
  .chip.known {
    color: var(--vscode-charts-green, #2ea043);
    border-color: color-mix(in srgb, var(--vscode-charts-green, #2ea043) 45%, transparent);
  }
  .chip.unknown {
    color: var(--vscode-charts-red, #f85149);
    border-color: color-mix(in srgb, var(--vscode-charts-red, #f85149) 55%, transparent);
  }

  /* ---- split ------------------------------------------------------------ */

  .split { flex: 1; display: flex; min-height: 0; border-top: 1px solid var(--hairline); }
  .col { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .col.request { width: 42%; }
  .col.response { flex: 1; }
  .col.request.hidden { display: none; }

  /* A hairline, with a wide invisible grab area — thin to look at, easy to hit. */
  .gutter { position: relative; width: 1px; flex: none; background: var(--hairline); }
  .gutter::after {
    content: ""; position: absolute; top: 0; bottom: 0; left: -4px; right: -4px;
    cursor: col-resize;
  }
  .gutter:hover, .gutter.dragging { background: var(--vscode-focusBorder); }
  .gutter.hidden { display: none; }

  /* ---- section tabs ------------------------------------------------------ */

  .tabs { display: flex; gap: var(--sp-1); padding: var(--sp-2) var(--sp-3) 0; flex: none; flex-wrap: wrap; }
  .tabs button {
    background: transparent;
    color: var(--muted);
    padding: 4px 10px 7px;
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
    margin-left: 6px;
    padding: 0 5px;
    border-radius: 999px;
    font-size: 10px;
    background: var(--vscode-badge-background);
    color: var(--vscode-badge-foreground);
  }
  .tabs .count:empty { display: none; }

  .scroll { flex: 1; overflow: auto; min-height: 0; }
  .pane { padding: var(--sp-3); display: none; }
  .pane.active { display: block; }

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
    padding: var(--sp-1) var(--sp-2);
    border-top: 1px solid var(--hairline);
    font-size: 11px;
    color: var(--faint);
  }
  .editor-foot .spacer { margin-left: auto; }

  /* ---- auth pane --------------------------------------------------------- */

  .field { display: block; margin-top: var(--sp-3); }
  .field > span { display: block; margin-bottom: var(--sp-1); }
  .field input { width: 100%; }
  .auth-field { display: none; }
  .auth-field.on { display: block; }

  /* ---- response ---------------------------------------------------------- */

  .status {
    display: flex; gap: var(--sp-3); align-items: center; flex-wrap: wrap;
    padding: var(--sp-2) var(--sp-3); flex: none;
    border-bottom: 1px solid var(--hairline);
  }
  .status .code { font-weight: 600; font-family: var(--vscode-editor-font-family); }
  .status .meta { font-size: 12px; color: var(--muted); }
  .ok { color: var(--vscode-charts-green, #2ea043); }
  .bad { color: var(--vscode-charts-red, #f85149); }
  .status .spacer { margin-left: auto; }
  pre {
    margin: 0;
    padding: var(--sp-3);
    font-family: var(--vscode-editor-font-family);
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
  }
  iframe { width: 100%; height: 100%; border: 0; background: #fff; }
  .frame-note {
    padding: 6px var(--sp-3); font-size: 11px; color: var(--faint); flex: none;
    border-bottom: 1px solid var(--hairline);
  }
  .warn {
    padding: 6px var(--sp-3); font-size: 12px; flex: none;
    background: var(--vscode-inputValidation-warningBackground, transparent);
    border-bottom: 1px solid var(--hairline);
  }
  .k-json { color: var(--vscode-symbolIcon-variableForeground); }
  .s-json { color: var(--vscode-debugTokenExpression-string, #ce9178); }
  .n-json { color: var(--vscode-debugTokenExpression-number, #b5cea8); }
  .b-json { color: var(--vscode-debugTokenExpression-boolean, #569cd6); }

  .placeholder { padding: var(--sp-4) var(--sp-3); color: var(--faint); max-width: 46ch; }
  .placeholder kbd {
    font-family: var(--vscode-editor-font-family);
    border: 1px solid var(--hairline);
    border-bottom-width: 2px;
    border-radius: 3px;
    padding: 0 5px;
    font-size: 11px;
  }
</style>
</head>
<body>
  <div class="bar">
    <select class="method" id="method" aria-label="HTTP method"></select>
    <input class="url mono" id="url" spellcheck="false"
           placeholder="https://api.example.com/{{path}}?id={{userId}}" aria-label="Request URL">
    <button class="send" id="send">Send</button>
    <button class="secondary" id="copy" title="Copy this request as curl, fetch or axios">Copy as…</button>
    <button class="secondary" id="vars" title="Open the variables tab">Variables</button>
    <button class="ghost" id="expand" title="Give the response the whole tab">Expand</button>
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
          <p class="hint" style="margin-top:12px">Params stay in step with the URL above, in both directions.</p>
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
            <button class="ghost" id="format" style="display:none">Format</button>
          </div>

          <div id="body-none" class="empty">No body is sent with this request.</div>

          <div class="editor" id="body-editor" style="display:none">
            <textarea id="body-text" spellcheck="false" aria-label="Request body"></textarea>
            <div class="editor-foot">
              <span id="body-kind">JSON</span>
              <span class="spacer"></span>
              <span id="body-size"></span>
            </div>
          </div>

          <table class="grid" id="form" style="display:none"></table>
          <p class="hint" id="body-hint" style="display:none; margin-top:12px">
            GET and HEAD are sent without a body.
          </p>
        </div>

        <div class="pane" id="pane-auth">
          <span class="segmented" id="authkind" role="group" aria-label="Auth type">
            <button data-kind="none" aria-pressed="true">None</button>
            <button data-kind="bearer" aria-pressed="false">Bearer</button>
            <button data-kind="basic" aria-pressed="false">Basic</button>
            <button data-kind="apiKey" aria-pressed="false">API key</button>
          </span>

          <div class="auth-field" id="f-bearer">
            <label class="field"><span class="label">Token</span>
              <input class="mono" id="auth-token" placeholder="{{token}}" spellcheck="false"></label>
          </div>
          <div class="auth-field" id="f-basic">
            <label class="field"><span class="label">Username</span>
              <input class="mono" id="auth-user" placeholder="username" spellcheck="false"></label>
            <label class="field"><span class="label">Password</span>
              <input class="mono" id="auth-pass" placeholder="{{password}}" spellcheck="false"></label>
          </div>
          <div class="auth-field" id="f-apikey">
            <label class="field"><span class="label">Header name</span>
              <input class="mono" id="auth-header" placeholder="X-API-Key" spellcheck="false"></label>
            <label class="field"><span class="label">Key</span>
              <input class="mono" id="auth-key" placeholder="{{api_key}}" spellcheck="false"></label>
          </div>
          <p class="hint" style="margin-top:16px">
            Point these at a secret variable — <span class="mono">{{api_key}}</span> — so the value
            stays in the OS keychain and out of exports.
          </p>
        </div>
      </div>
    </section>

    <div class="gutter" id="gutter" role="separator" aria-orientation="vertical"
         title="Drag to resize · double-click to reset"></div>

    <section class="col response" aria-label="Response">
      <div class="warn" id="warn" style="display:none"></div>
      <div class="status" id="status" style="display:none">
        <span class="code" id="code"></span>
        <span class="meta" id="timing"></span>
        <span class="segmented" id="rtabs" role="group" aria-label="Response view">
          <button data-view="pretty" aria-pressed="true">Pretty</button>
          <button data-view="raw" aria-pressed="false">Raw</button>
          <button data-view="preview" id="previewTab" aria-pressed="false" style="display:none">Preview</button>
          <button data-view="headers" aria-pressed="false">Headers</button>
        </span>
        <span class="spacer"></span>
        <button class="ghost" id="copyResp">Copy</button>
      </div>
      <div class="scroll" id="respBody">
        <div class="placeholder">
          <p style="margin:0 0 8px">Press <kbd>Send</kbd> to make the call. The response lands here.</p>
          <p class="hint" style="margin:0">Use <span class="mono">{{variables}}</span> anywhere in the
          request — they're listed under the URL, green when they resolve.</p>
        </div>
      </div>
    </section>
  </div>

<script nonce="${n}">
  const vscode = acquireVsCodeApi();
  let request = null;
  let METHODS = [];
  let known = new Set();
  let response = null;
  let view = 'pretty';
  let expanded = false;

  const el = (id) => document.getElementById(id);
  const push = () => { if (request) { vscode.postMessage({ type: 'change', request }); } };

  function toggle(checked, title, onChange) {
    const label = document.createElement('label');
    label.className = 'switch';
    label.title = title;
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.addEventListener('change', () => onChange(box.checked));
    const slider = document.createElement('span');
    slider.className = 'slider';
    label.appendChild(box);
    label.appendChild(slider);
    return label;
  }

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
      chip.title = isKnown ? 'Defined — will be substituted' : 'Not defined in this space or globally';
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

  function renderTable(tableId, rows, onChange) {
    const table = el(tableId);
    table.innerHTML = '';

    const head = document.createElement('tr');
    for (const [text, span] of [['', 1], ['Key', 1], ['Value', 1], ['', 1]]) {
      const th = document.createElement('th');
      th.textContent = text;
      th.colSpan = span;
      head.appendChild(th);
    }
    table.appendChild(head);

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
        input.addEventListener('input', () => {
          row[field] = input.value;
          markInput(input);
          onChange();
        });
        td.appendChild(input);
        tr.appendChild(td);
      }

      const ad = document.createElement('td');
      ad.className = 'act';
      const x = document.createElement('button');
      x.className = 'x';
      x.textContent = '✕';
      x.title = 'Remove row';
      x.addEventListener('click', () => {
        rows.splice(i, 1);
        renderTable(tableId, rows, onChange);
        onChange();
      });
      ad.appendChild(x);
      tr.appendChild(ad);

      table.appendChild(tr);
    });

    const addRow = document.createElement('tr');
    addRow.className = 'add-row';
    const td = document.createElement('td');
    td.colSpan = 4;
    const add = document.createElement('button');
    add.textContent = '+  Add ' + (tableId === 'headers' ? 'header' : tableId === 'form' ? 'field' : 'param');
    add.addEventListener('click', () => {
      rows.push({ key: '', value: '', enabled: true });
      renderTable(tableId, rows, onChange);
      onChange();
      const inputs = el(tableId).querySelectorAll('tr.row input');
      if (inputs.length) { inputs[inputs.length - 2].focus(); }
    });
    td.appendChild(add);
    addRow.appendChild(td);
    table.appendChild(addRow);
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
    el('f-bearer').className = 'auth-field' + (kind === 'bearer' ? ' on' : '');
    el('f-basic').className = 'auth-field' + (kind === 'basic' ? ' on' : '');
    el('f-apikey').className = 'auth-field' + (kind === 'apiKey' ? ' on' : '');
  }

  function paintBody() {
    const mode = request.body.mode;
    const bodyless = request.method === 'GET' || request.method === 'HEAD';
    segmented('bodymode', mode, 'mode');
    const isText = mode === 'json' || mode === 'text';
    el('body-none').style.display = mode === 'none' ? '' : 'none';
    el('body-editor').style.display = isText ? '' : 'none';
    el('form').style.display = mode === 'form' ? '' : 'none';
    el('format').style.display = mode === 'json' ? '' : 'none';
    el('body-kind').textContent = mode === 'json' ? 'JSON' : 'Plain text';
    el('body-hint').style.display = bodyless && mode !== 'none' ? '' : 'none';
    paintBodySize();
  }

  function paintBodySize() {
    const bytes = new TextEncoder().encode(el('body-text').value).length;
    el('body-size').textContent = bytes ? bytes + ' bytes' : '';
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

  function paintResponse(failure) {
    const host = el('respBody');
    host.innerHTML = '';
    host.style.display = '';
    if (failure) {
      const pre = document.createElement('pre');
      pre.className = 'bad';
      pre.textContent = failure;
      host.appendChild(pre);
      return;
    }
    if (!response) {
      const empty = document.createElement('div');
      empty.className = 'placeholder';
      empty.textContent = 'Press Send to make the call. The response lands here.';
      host.appendChild(empty);
      return;
    }

    if (view === 'preview') {
      const note = document.createElement('div');
      note.className = 'frame-note';
      note.textContent = 'Rendered in a sandbox — scripts, forms and remote assets are blocked.';
      host.appendChild(note);
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', '');
      frame.srcdoc = response.body;
      host.appendChild(frame);
      host.style.display = 'flex';
      host.style.flexDirection = 'column';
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

  // ---- layout ------------------------------------------------------------

  function toggleExpand() {
    expanded = !expanded;
    el('requestCol').classList.toggle('hidden', expanded);
    el('gutter').classList.toggle('hidden', expanded);
    el('expand').textContent = expanded ? 'Show request' : 'Expand';
  }

  (function draggable() {
    const gutter = el('gutter');
    const split = el('split');
    const col = el('requestCol');
    let dragging = false;

    window.addEventListener('mousemove', (e) => {
      if (!dragging) { return; }
      const rect = split.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      col.style.width = (Math.min(Math.max(ratio, 0.2), 0.8) * 100) + '%';
      e.preventDefault();
    });
    window.addEventListener('mouseup', () => {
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
    gutter.addEventListener('dblclick', () => { col.style.width = '42%'; });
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
      el('status').style.display = 'flex';
      el('code').textContent = '···';
      el('code').className = 'code';
      el('timing').textContent = 'Sending';
      el('warn').style.display = 'none';
      response = null;
      paintResponse();
    } else if (m.type === 'response') {
      response = m.response;
      el('status').style.display = 'flex';
      el('code').textContent = response.status + ' ' + response.statusText;
      el('code').className = 'code ' + (response.status < 400 ? 'ok' : 'bad');
      el('timing').className = 'meta';
      el('timing').textContent = response.durationMs + ' ms · ' + response.sizeBytes + ' bytes'
        + (response.bodyTruncated ? ' · truncated' : '');
      el('previewTab').style.display = looksHtml() ? '' : 'none';
      if (view === 'preview' && !looksHtml()) { view = 'pretty'; }
      setView(looksHtml() && view === 'pretty' ? 'preview' : view);
      if (m.missing && m.missing.length) {
        el('warn').style.display = 'block';
        el('warn').textContent = 'Sent as-is — no value for: ' + m.missing.map((k) => '{{' + k + '}}').join(', ');
      } else {
        el('warn').style.display = 'none';
      }
    } else if (m.type === 'failed') {
      response = null;
      el('status').style.display = 'flex';
      el('code').textContent = 'Failed';
      el('code').className = 'code bad';
      el('timing').textContent = '';
      el('previewTab').style.display = 'none';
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
  el('send').addEventListener('click', () => vscode.postMessage({ type: 'send', request }));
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
      el('body-kind').textContent = "Can't format — invalid JSON";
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

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}
