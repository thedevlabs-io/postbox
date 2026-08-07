// ABOUTME: Markup, styles and browser-side script for the Variables tab.
// ABOUTME: Secret values render as password fields with a per-row reveal, never as plain text.

import { csp, embed, nonce } from "./webview";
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

  .bar { display: flex; gap: var(--sp-2); align-items: center; padding: var(--sp-3); flex: none; }
  .bar h1 { font-size: 14px; font-weight: 600; margin: 0; }
  .bar .spacer { margin-left: auto; }
  .bar select { min-width: 160px; }

  .scroll { flex: 1; overflow: auto; padding: 0 var(--sp-3) var(--sp-3); }
  .grid td.secret { width: 92px; text-align: center; }
  .grid td.key { width: 32%; }
  .valwrap { display: flex; align-items: center; gap: var(--sp-1); }
  .valwrap input { flex: 1; }
  .eye {
    background: transparent; color: var(--muted); padding: 3px 6px; line-height: 1;
    display: inline-flex; align-items: center;
  }
  .eye:hover { background: var(--hover); color: var(--vscode-foreground); }
  .eye.hidden { visibility: hidden; }

  .note {
    padding: var(--sp-3);
    font-size: 12px;
    color: var(--muted);
    border-top: 1px solid var(--hairline);
    flex: none;
  }
  .note .mono { color: var(--vscode-foreground); }
  .empty-state { padding: var(--sp-4) var(--sp-3); color: var(--faint); max-width: 52ch; }
  .dirty { color: var(--vscode-charts-orange, #f47c20); }
</style>
</head>
<body>
  <div class="bar">
    <h1>Variables</h1>
    <select id="scope" aria-label="Scope"></select>
    <span class="spacer"></span>
    <span class="hint" id="dirty"></span>
    <button class="secondary" id="add">+ Add variable</button>
    <button id="save">Save</button>
  </div>

  <div class="scroll">
    <table class="grid">
      <thead>
        <tr><th>Name</th><th>Value</th><th style="text-align:center">Secret</th><th></th></tr>
      </thead>
      <tbody id="rows"></tbody>
    </table>
    <div class="empty-state" id="empty" style="display:none">
      Nothing defined in this scope yet. Add one, then use it anywhere in a request
      as <span class="mono">{{name}}</span>.
    </div>
  </div>

  <div class="note">
    A space's variables override globals of the same name. Mark a value
    <strong>secret</strong> and it moves to the OS keychain — left out of exports,
    and recorded in history as <span class="mono">{{name}}</span> rather than the value.
  </div>

<script nonce="${n}" type="application/json" id="data">${embed(data)}</script>
<script nonce="${n}">
  const vscode = acquireVsCodeApi();
  const state = JSON.parse(document.getElementById('data').textContent);
  let variables = state.variables;
  let dirty = false;

  const EYE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  const el = (id) => document.getElementById(id);

  function markDirty() {
    dirty = true;
    el('dirty').textContent = 'Unsaved';
    el('dirty').className = 'hint dirty';
  }

  function clean() {
    dirty = false;
    el('dirty').textContent = '';
  }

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

  function render() {
    const body = el('rows');
    body.innerHTML = '';
    el('empty').style.display = variables.length ? 'none' : '';

    variables.forEach((variable, index) => {
      const tr = document.createElement('tr');
      tr.className = 'row';

      const kd = document.createElement('td');
      kd.className = 'key';
      const k = document.createElement('input');
      k.value = variable.key;
      k.placeholder = 'name';
      k.addEventListener('input', () => { variable.key = k.value; markDirty(); });
      kd.appendChild(k);
      tr.appendChild(kd);

      const vd = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'valwrap';
      const v = document.createElement('input');
      v.type = variable.secret ? 'password' : 'text';
      v.value = variable.value;
      v.placeholder = variable.secret ? 'hidden — leave empty to revoke' : 'value';
      v.addEventListener('input', () => { variable.value = v.value; markDirty(); });
      wrap.appendChild(v);

      const eye = document.createElement('button');
      eye.className = 'eye' + (variable.secret ? '' : ' hidden');
      eye.title = 'Show / hide this value';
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
      x.textContent = '✕';
      x.title = 'Remove variable';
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
    add.textContent = '+  Add variable';
    add.addEventListener('click', addVariable);
    td.appendChild(add);
    addRow.appendChild(td);
    body.appendChild(addRow);
  }

  function addVariable() {
    variables.push({ key: '', value: '', secret: false });
    markDirty();
    render();
    const inputs = el('rows').querySelectorAll('tr.row input');
    if (inputs.length) { inputs[inputs.length - 2].focus(); }
  }

  function save() {
    vscode.postMessage({ type: 'save', variables, scopeId: state.scopeId });
    clean();
  }

  const scope = el('scope');
  for (const option of state.scopes) {
    const o = document.createElement('option');
    o.value = option.id;
    o.textContent = option.name;
    if (option.id === state.scopeId) { o.selected = true; }
    scope.appendChild(o);
  }
  scope.addEventListener('change', () => {
    if (dirty) { save(); }
    vscode.postMessage({ type: 'switch', scopeId: scope.value });
  });

  el('add').addEventListener('click', addVariable);
  el('save').addEventListener('click', save);
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); }
  });

  render();
</script>
</body>
</html>`;
}
