// ABOUTME: Markup, styles and browser-side script for the Variables tab.
// ABOUTME: Secret values render as password fields with a per-row reveal, never as plain text.

import { applyEdits } from "../core/variableEdits";
import { csp, embed, nonce } from "./webview";
import { baseScript } from "./script";
import { baseStyles } from "./style";

export interface VariablesPanelData {
  scopeId: string;
  scopes: { id: string; name: string }[];
  variables: { key: string; value: string; secret: boolean }[];
}

export function variablesPanelHtml(data: VariablesPanelData): string {
  const n = nonce();
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(n)}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
${baseStyles}

  body { display: flex; flex-direction: column; }

  .bar h1 { font-size: 14px; font-weight: 600; margin: 0; }
  .bar .scope { flex: 1 1 200px; }
  .bar select { flex: 1 1 160px; min-width: 0; max-width: 320px; }
  .bar .actions { margin-left: auto; }

  .scroll { padding: 0 var(--sp-4) var(--sp-4); }
  .grid th.secret, .grid td.secret { width: 80px; text-align: center; }
  .grid .key { width: 34%; }
  .valwrap { display: flex; align-items: center; gap: var(--sp-1); }
  .valwrap input { flex: 1; min-width: 0; }
  .eye {
    flex: none; width: 28px; padding: 0;
    background: transparent; color: var(--muted);
  }
  .eye:hover { background: var(--hover); color: var(--vscode-foreground); }
  .eye.blank { visibility: hidden; }

  .empty-state {
    display: flex; flex-direction: column; align-items: flex-start; gap: var(--sp-3);
    padding: var(--sp-5) 0; color: var(--faint); max-width: 52ch;
  }

  .note {
    padding: var(--sp-3) var(--sp-4);
    font-size: 12px;
    line-height: 1.6;
    color: var(--muted);
    border-top: 1px solid var(--hairline);
    flex: none;
  }
  .note .mono { color: var(--vscode-foreground); }
  .dirty { color: var(--warn); }
</style>
</head>
<body>
  <div class="toolbar bar">
    <div class="group scope">
      <h1>Variables</h1>
      <select id="scope" aria-label="Scope"></select>
    </div>
    <div class="group actions">
      <span class="hint" id="dirty" role="status"></span>
      <button class="secondary" id="add">+ Add variable</button>
      <button class="primary" id="save" disabled title="Save (Ctrl+S)">Save</button>
    </div>
  </div>

  <div class="scroll">
    <table class="grid" id="table">
      <thead>
        <tr><th class="key">Name</th><th>Value</th><th class="secret">Secret</th><th class="act"></th></tr>
      </thead>
      <tbody id="rows"></tbody>
    </table>
    <div class="empty-state" id="empty" hidden>
      <p>Nothing defined in this scope yet. Add one, then use it anywhere in a request
      as <span class="mono">{{name}}</span>.</p>
      <button class="secondary" id="add-first">+ Add the first variable</button>
    </div>
  </div>

  <div class="note">
    A space's variables override globals of the same name. Mark a value
    <strong>secret</strong> and it moves to the OS keychain: left out of exports,
    and recorded in history as <span class="mono">{{name}}</span> rather than the value.
  </div>

<script nonce="${n}" type="application/json" id="data">${embed(data)}</script>
<script nonce="${n}">
${baseScript}
  const vscode = acquireVsCodeApi();
  const state = JSON.parse(document.getElementById('data').textContent);
  let variables = state.variables;
  // What is saved, as far as this page knows. Only the edits after it are saved,
  // because another window can change the same variables.
  let loaded = structuredClone(variables);
  let dirty = false;

  const EYE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  const el = (id) => document.getElementById(id);
  const MOD = navigator.userAgent.includes('Mac') ? 'Cmd' : 'Ctrl';

  function markDirty() {
    dirty = true;
    el('dirty').textContent = 'Unsaved changes';
    el('dirty').className = 'hint dirty';
    el('save').disabled = false;
  }

  function clean() {
    dirty = false;
    el('dirty').textContent = '';
    el('save').disabled = true;
  }

  function render() {
    const body = el('rows');
    body.innerHTML = '';
    el('table').hidden = variables.length === 0;
    el('empty').hidden = variables.length > 0;

    variables.forEach((variable, index) => {
      const tr = document.createElement('tr');
      tr.className = 'row';

      const kd = document.createElement('td');
      kd.className = 'key';
      const k = document.createElement('input');
      k.value = variable.key;
      k.placeholder = 'name';
      k.spellcheck = false;
      k.setAttribute('aria-label', 'Variable name');
      k.addEventListener('input', () => { variable.key = k.value; markDirty(); });
      kd.appendChild(k);
      tr.appendChild(kd);

      const vd = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'valwrap';
      const v = document.createElement('input');
      v.type = variable.secret ? 'password' : 'text';
      v.value = variable.value;
      v.spellcheck = false;
      v.setAttribute('aria-label', 'Variable value');
      v.placeholder = variable.secret ? 'hidden. Leave empty to revoke' : 'value';
      v.addEventListener('input', () => { variable.value = v.value; markDirty(); });
      // Enter on the last row starts a new one, so a list can be typed straight through.
      v.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && index === variables.length - 1) { e.preventDefault(); addVariable(); }
      });
      wrap.appendChild(v);

      const eye = document.createElement('button');
      eye.className = 'eye' + (variable.secret ? '' : ' blank');
      eye.title = 'Show or hide this value';
      eye.setAttribute('aria-label', 'Show or hide this value');
      eye.innerHTML = EYE;
      eye.addEventListener('click', () => {
        v.type = v.type === 'password' ? 'text' : 'password';
        eye.innerHTML = v.type === 'password' ? EYE : EYE_OFF;
      });
      wrap.appendChild(eye);
      vd.appendChild(wrap);
      tr.appendChild(vd);

      const sd = document.createElement('td');
      sd.className = 'secret';
      sd.appendChild(toggle(variable.secret, 'Keep in the OS keychain and out of exports', (on) => {
        variable.secret = on;
        markDirty();
        render();
      }));
      tr.appendChild(sd);

      const ad = document.createElement('td');
      ad.className = 'act';
      const x = document.createElement('button');
      x.className = 'x';
      x.innerHTML = ICON_CLOSE;
      x.title = 'Remove variable';
      x.setAttribute('aria-label', 'Remove variable');
      x.addEventListener('click', () => { variables.splice(index, 1); markDirty(); render(); });
      ad.appendChild(x);
      tr.appendChild(ad);

      body.appendChild(tr);
    });

    const addRow = document.createElement('tr');
    addRow.className = 'add-row';
    const td = document.createElement('td');
    td.colSpan = 4;
    const add = document.createElement('button');
    add.textContent = '+ Add variable';
    add.addEventListener('click', addVariable);
    td.appendChild(add);
    addRow.appendChild(td);
    body.appendChild(addRow);
  }

  function addVariable() {
    variables.push({ key: '', value: '', secret: false });
    markDirty();
    render();
    const names = el('rows').querySelectorAll('tr.row td.key input');
    if (names.length) { names[names.length - 1].focus(); }
  }

  function save() {
    if (!dirty) { return; }
    vscode.postMessage({ type: 'save', loaded, variables, scopeId: state.scopeId });
    clean();
  }

  // The tested function itself. Bound to a name here because the minified build renames it.
  const applyEdits = ${applyEdits.toString()};

  function fields() {
    return [...el('rows').querySelectorAll('tr.row')].map((tr) => [...tr.querySelectorAll('input')]);
  }

  // render() builds every field anew, so the cursor goes back to the variable it was in.
  function replaceRows(rows) {
    const field = document.hasFocus() ? document.activeElement : null;
    const index = fields().findIndex((row) => row.includes(field));
    const column = fields()[index]?.indexOf(field);
    const before = variables[index];
    variables = rows;
    render();
    const now = rows.includes(before) ? before : rows.find((v) => v.key === before?.key);
    const next = fields()[rows.indexOf(now)]?.[column];
    next?.focus();
    if (next && next.type !== 'checkbox') {
      next.setSelectionRange(field.selectionStart, field.selectionEnd);
    }
  }

  function leaveFor(scopeId) {
    save();
    vscode.postMessage({ type: 'switch', scopeId });
  }

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m.scopeId !== state.scopeId) { return; }
    if (m.type === 'leave') { leaveFor(m.to); }
    if (m.type === 'unsaved') { markDirty(); }
    if (m.type === 'saved') {
      const rows = applyEdits(loaded, variables, m.variables);
      loaded = structuredClone(m.variables);
      if (JSON.stringify(rows) !== JSON.stringify(variables)) { replaceRows(rows); }
    }
  });

  const scope = el('scope');
  for (const option of state.scopes) {
    const o = document.createElement('option');
    o.value = option.id;
    o.textContent = option.name;
    if (option.id === state.scopeId) { o.selected = true; }
    scope.appendChild(o);
  }
  scope.addEventListener('change', () => leaveFor(scope.value));

  el('add').addEventListener('click', addVariable);
  el('add-first').addEventListener('click', addVariable);
  el('save').addEventListener('click', save);
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); }
  });

  el('save').title = 'Save (' + MOD + '+S)';
  render();
  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}
