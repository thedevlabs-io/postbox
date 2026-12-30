// ABOUTME: Markup and styles of the Variables tab. Its rows are made in src/page/variables.ts.
// ABOUTME: The page gets the values as data. A secret one is shown in a password field.

import type { VariablesPageData } from "./messages";
import { pageHtml } from "./pageHtml";
import type { PageAssets } from "./theme";

const styles = /* css */ `
  body { display: flex; flex-direction: column; }

  .bar { border-bottom: 1px solid var(--border); }
  .bar .scope { flex: 1 1 200px; min-width: 0; gap: var(--sp-3); }
  .bar select { flex: 1 1 160px; min-width: 0; max-width: 320px; }
  .bar .actions { margin-left: auto; }

  .scroll { padding: var(--sp-4); }
  .grid { min-width: 420px; }
  .grid td input:not([type="checkbox"]) { font: 400 var(--code)/1.5 var(--mono); }
  .grid .secret { width: 72px; text-align: center; }
  .grid .key { width: 34%; }
  .valwrap { display: flex; align-items: center; gap: var(--sp-1); }
  .valwrap input { flex: 1; min-width: 0; }
  .valwrap .eye { margin-right: 4px; }
  .eye.blank { visibility: hidden; }

  .note {
    padding: var(--sp-3) var(--sp-4);
    font-size: 12px;
    color: var(--muted);
    background: var(--panel);
    border-top: 1px solid var(--border);
    flex: none;
  }
  .note p { max-width: 90ch; }
  .note .mono { font-size: 12px; color: var(--foreground); }
  .dirty { color: var(--yellow); }
`;

const body = /* html */ `
  <div class="toolbar bar">
    <div class="group scope">
      <h1>Variables</h1>
      <select id="scope" aria-label="Collection"></select>
    </div>
    <div class="group actions">
      <span class="hint dirty" id="dirty" role="status"></span>
      <button class="primary" id="save" aria-disabled="true">Save</button>
    </div>
  </div>

  <div class="scroll">
    <div class="grid-frame">
      <table class="grid" aria-label="Variables">
        <thead>
          <tr>
            <th class="key" scope="col">Name</th><th scope="col">Value</th><th class="secret" scope="col">Secret</th>
            <th class="act"><span class="visually-hidden">Delete</span></th>
          </tr>
        </thead>
        <tbody id="rows"></tbody>
      </table>
    </div>
  </div>

  <div class="note">
    <p>Use a variable anywhere in a request as <span class="mono">{{name}}</span>. One of a collection counts
    before a global one with the same name. The value of a secret one moves to VS Code's secret storage, which is the
    keychain of the OS on a desktop. It is left out of exports, and the history shows
    <span class="mono">{{name}}</span> in its place.</p>
  </div>
`;

export function variablesPanelHtml(assets: PageAssets, data: VariablesPageData): string {
  return pageHtml({ assets, styles, body, data });
}
