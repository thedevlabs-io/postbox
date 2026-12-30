// ABOUTME: Markup and styles of the sidebar. Its rows are made in src/page/sidebar.
// ABOUTME: The menus are VS Code's own: a row names itself in `data-vscode-context`, see package.json.

import { pageHtml } from "./pageHtml";
import type { PageAssets } from "./theme";

const styles = /* css */ `
  body { display: flex; flex-direction: column; min-width: 180px; }

  .top { display: flex; flex-direction: column; gap: var(--sp-2); padding: var(--sp-2) var(--sp-3); flex: none; }
  .top .group { display: flex; gap: 6px; }
  .top .group button { flex: 1; }
  .switcher { display: flex; }
  .switcher button { flex: 1; }
  .filter { position: relative; }
  .filter input { width: 100%; padding-left: 28px; }
  .filter input::-webkit-search-cancel-button { cursor: pointer; }
  .filter svg { position: absolute; left: 9px; top: 9px; color: var(--muted); pointer-events: none; }

  .list { flex: 1; overflow: auto; min-height: 0; padding: 0 var(--sp-1) var(--sp-3); }
  .list ul { list-style: none; margin: 0; padding: 0; }

  .row {
    display: flex; align-items: center; gap: 6px;
    min-height: 28px; padding: 0 4px 0 8px;
    border: 1px solid transparent;
    border-radius: var(--radius);
    cursor: pointer;
    user-select: none;
  }
  .row:hover { background: var(--hover); border-color: var(--hover-line); }
  [role="treeitem"] { outline: none; }
  [role="treeitem"]:focus-visible > .row { outline: 2px solid var(--ring); outline-offset: -2px; }
  [aria-selected="true"] > .row { background: var(--accent-soft); border-color: var(--on-line); }

  .row .text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row .meta { flex: none; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .row .meta.bad { color: var(--red); }
  .row .method { flex: none; width: 42px; text-align: right; font: 500 11px/16px var(--mono); }
  .row .chevron { flex: none; color: var(--muted); transition: transform .12s ease; }
  [aria-expanded="true"] > .row .chevron { transform: rotate(90deg); }
  .request .row { padding-left: 14px; }
  .none { padding: 4px 8px 4px 28px; color: var(--muted); font-size: 12px; }

  /* They take the place of the status, so a name has all of the width until then. Not with
     display: none, because Tab could not go from the row to a button in it. */
  .row .tools { flex: none; display: flex; width: 0; margin-left: -6px; overflow: hidden; opacity: 0; }
  .row:hover .tools, [role="treeitem"]:focus > .row .tools, .row .tools:focus-within { width: auto; margin-left: 0; overflow: visible; opacity: 1; }
  .row:hover .meta, [role="treeitem"]:focus > .row .meta, .row:focus-within .meta { display: none; }
  .row .tools button { width: 24px; min-height: 24px; }

  .empty-state { display: flex; flex-direction: column; gap: var(--sp-3); padding: var(--sp-3) var(--sp-2); color: var(--muted); }
  .empty-state strong { font-weight: 500; color: var(--foreground); }
  .empty-state button { align-self: flex-start; }
  .foot { padding: var(--sp-2) var(--sp-3); border-top: 1px solid var(--border); flex: none; }
  .foot button { width: 100%; }
`;

const body = /* html */ `
  <div class="top">
    <div class="group">
      <button id="new" aria-haspopup="menu"
        data-vscode-context='{"webviewSection":"new","preventDefaultContextMenuItems":true}'>New</button>
      <button id="import">Import</button>
    </div>
    <div class="segmented switcher" role="tablist" aria-label="What to show">
      <button role="tab" id="tab-collections" data-tab="collections" aria-controls="list">Collections</button>
      <button role="tab" id="tab-history" data-tab="history" aria-controls="list">History</button>
    </div>
    <div class="filter">
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>
      <input type="search" id="filter" data-vscode-context='{"preventDefaultContextMenuItems":false}' placeholder="Filter" aria-label="Filter" spellcheck="false" autocomplete="off">
    </div>
  </div>
  <div class="list" id="list" role="tabpanel"></div>
  <div class="foot" id="foot" hidden><button id="clear">Clear history</button></div>
  <div class="visually-hidden" id="said" role="status"></div>
`;

export function sidebarHtml(assets: PageAssets): string {
  return pageHtml({ assets, styles, body });
}
