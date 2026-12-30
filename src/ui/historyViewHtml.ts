// ABOUTME: Markup and styles of the view of one recorded call. src/page/history.ts fills it.
// ABOUTME: The call comes from the history, so there is no secret value in the data.

import type { HistoryEntry } from "../core/types";
import { answerStyles } from "./answerStyle";
import { pageHtml } from "./pageHtml";
import type { PageAssets } from "./theme";

const styles = /* css */ `
  /* The window scrolls, not a part of the page: that takes the keyboard without a click. */
  body { height: auto; overflow: visible; }
  .actions {
    position: sticky; top: 0; z-index: 3;
    gap: var(--sp-2) var(--sp-3);
    background: var(--background);
    border-bottom: 1px solid var(--border);
  }
  .head { padding: var(--sp-4); background: var(--panel); border-bottom: 1px solid var(--border); }
  .call { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-1) var(--sp-3); }
  .method { font-weight: 500; }
  .url { overflow-wrap: anywhere; min-width: 0; }
  .facts { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-1) var(--sp-3); margin-top: var(--sp-2); font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
  section { padding: var(--sp-4) var(--sp-4) 0; }
  section:last-child { padding-bottom: var(--sp-4); }
  h2 { margin: 0 0 var(--sp-2); }
  section > .card { padding: var(--sp-3) 0; border-radius: 8px; overflow: hidden; }
  section > .failure { margin: 0; padding: var(--sp-3) var(--sp-4); }
`;

const body = /* html */ `
<div class="toolbar actions">
  <button class="primary" id="again">Run again</button>
  <span class="hint">Sends this call again, with the values that the variables have now.</span>
</div>
<div id="root"></div>
`;

export function historyViewHtml(assets: PageAssets, entry: HistoryEntry): string {
  return pageHtml({ assets, styles: answerStyles + styles, body, data: entry });
}
