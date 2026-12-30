// ABOUTME: The shared visual language for Postbox's webviews: type, controls, tables.
// ABOUTME: Every page starts with it. The colours are tokens from theme.ts.

import { fontFaces, theme, type PageAssets } from "./theme";

/**
 * One spacing rhythm (4/8/12/16/24), one control height (30px) and one type scale, so
 * panels built at different times still line up.
 */
const controls = /* css */ `
  body {
    --sp-1: 4px;
    --sp-2: 8px;
    --sp-3: 12px;
    --sp-4: 16px;
    --sp-5: 24px;
    --control: 30px;
    --control-small: 26px;
    --radius: 6px;
    --radius-card: 12px;
    --sans: "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    --mono: "Geist Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  }

  html, body { height: 100%; }
  body {
    margin: 0;
    padding: 0;
    font-family: var(--sans);
    font-size: 13px;
    font-weight: 400;
    line-height: 1.5;
    /* Without it, macOS draws the same weight bolder than our sites do. */
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
    color: var(--foreground);
    background: var(--background);
    overflow: hidden;
  }
  *, *::before, *::after { box-sizing: border-box; scrollbar-width: thin; }
  body * { scrollbar-color: var(--field-line) transparent; }
  ::selection { background: var(--selection); color: var(--on-selection); }
  [hidden] { display: none !important; }
  p { margin: 0; }

  /* ---- type ------------------------------------------------------------ */

  /* 400 for everything that is read, 500 for controls and small structure, 600 only for
     the title of a page. A text is never bold to stand out from its neighbour. */

  /* A key or an address must show every character that it has, so no ligatures. */
  .mono, kbd, pre { font-family: var(--mono); font-variant-ligatures: none; }
  .mono, pre { font-size: var(--code); }
  .label, .grid th { font-size: 12px; font-weight: 500; line-height: 16px; color: var(--muted); }
  h1 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -.02em; }
  h2 { margin: 0; font-size: 13px; font-weight: 500; }
  strong { font-weight: 500; }
  .muted, .empty { color: var(--muted); }
  .hint { color: var(--muted); font-size: 12px; line-height: 1.5; }
  .hint .mono { font-size: 12px; }

  kbd {
    font-size: 11px;
    padding: 1px 6px;
    color: var(--foreground);
    background: var(--secondary);
    border: 1px solid var(--field-line);
    border-radius: 4px;
    box-shadow: none;
    white-space: nowrap;
  }

  pre { margin: 0; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }

  /* For screen readers only. */
  .visually-hidden {
    position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0;
    overflow: hidden; clip-path: inset(50%); white-space: nowrap;
  }

  /* ---- layout ---------------------------------------------------------- */

  /* A row of controls that wraps instead of squashing its children. */
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    flex: none;
  }
  .toolbar .group { display: flex; align-items: center; gap: var(--sp-2); }
  .toolbar .spacer { flex: 1 1 auto; }
  /* Positioned, or what only screen readers get would scroll the page around it. */
  .scroll { position: relative; flex: 1; overflow: auto; min-height: 0; }

  /* Readable line lengths for forms and prose, even in a full-width tab. */
  .narrow { max-width: 64ch; }

  .card {
    background: var(--card);
    border: 1px solid var(--card-line);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow);
  }

  /* ---- controls -------------------------------------------------------- */

  input, textarea, select, button {
    font: inherit;
    min-height: var(--control);
    border-radius: var(--radius);
  }
  input, textarea, select {
    color: var(--foreground);
    background: var(--background);
    border: 1px solid var(--field-line);
    padding: 4px 10px;
  }
  input:hover, textarea:hover, select:hover { border-color: var(--field-line-hover); }
  input::placeholder, textarea::placeholder { color: var(--placeholder); opacity: 1; }
  select { padding-right: var(--sp-2); }
  option { color: var(--foreground); background: var(--card); }

  /* Up to 1.103, VS Code has rules for a focused input, select and textarea that are
     stronger than a bare :focus-visible. */
  :focus, input:focus, textarea:focus, select:focus { outline: none; }
  :focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
    outline: 2px solid var(--ring);
    outline-offset: 2px;
  }
  /* A scrolling area reaches the edge of the page, where a ring around it is cut off. */
  .scroll:focus-visible { outline-offset: -2px; }

  /* Quiet, unless it says otherwise. An area has one primary button: its main action. */
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 4px 12px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    color: var(--foreground);
    background: transparent;
    border: 1px solid var(--field-line);
    transition: background-color .12s ease, border-color .12s ease, color .12s ease, transform .12s ease;
  }
  button:hover { border-color: var(--field-line-hover); }
  button:active { transform: scale(.98); }
  button[aria-disabled="true"] { opacity: .5; cursor: default; transform: none; }
  button.primary {
    color: var(--on-accent);
    background: var(--accent);
    border-color: var(--fill-line);
  }
  button.primary:hover:not([aria-disabled="true"]) { background: var(--accent-hover); }

  /* Only an icon, inside a row that says what it belongs to. */
  button.icon {
    flex: none;
    width: var(--control-small);
    min-height: var(--control-small);
    padding: 0;
    color: var(--muted);
    border-color: transparent;
  }
  button.icon:hover { color: var(--foreground); background: var(--hover); }
  button.icon svg { display: block; }

  input[type="checkbox"], input[type="radio"] {
    width: 15px; height: 15px; min-height: 0; margin: 0; padding: 0; flex: none;
    accent-color: var(--check);
    cursor: pointer;
  }
  input[type="number"] { appearance: textfield; }

  /* Toggle switch: a real checkbox underneath, so keyboard and a11y still work. */
  .switch {
    position: relative; display: inline-flex; width: 32px; height: 18px;
    vertical-align: middle; flex: none;
  }
  .switch input {
    position: absolute; inset: -5px; opacity: 0; width: auto; height: auto;
    min-height: 0; margin: 0; cursor: pointer;
  }
  .slider {
    position: absolute; inset: 0; border-radius: 999px; pointer-events: none;
    background: var(--background);
    border: 1px solid var(--field-line-hover);
    transition: background-color .12s ease, border-color .12s ease;
  }
  .slider::before {
    content: ""; position: absolute; width: 12px; height: 12px; border-radius: 50%;
    left: 2px; top: 2px; background: var(--muted);
    transition: transform .12s ease, background-color .12s ease;
  }
  .switch input:checked + .slider { background: var(--accent); border-color: var(--accent); }
  .switch input:checked + .slider::before { transform: translateX(14px); background: var(--on-accent); }
  .switch input:focus-visible + .slider { outline: 2px solid var(--ring); outline-offset: 2px; }

  /* A segmented control for small, mutually exclusive choices. */
  .segmented {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--radius);
    border: 1px solid var(--field-line);
  }
  .segmented button {
    min-height: 24px;
    padding: 1px 10px;
    font-size: 12px;
    font-weight: 400;
    color: var(--muted);
    border-color: transparent;
    border-radius: 4px;
  }
  .segmented button:hover { color: var(--foreground); background: var(--hover); }
  .segmented [aria-pressed="true"], .segmented [aria-selected="true"],
  .segmented [aria-pressed="true"]:hover, .segmented [aria-selected="true"]:hover {
    font-weight: 500;
    color: var(--background);
    background: var(--foreground);
    border-color: var(--on-line);
  }

  /* Tabs over a pane. The line under the open one is the one that everybody knows. */
  .tabs { display: flex; align-items: stretch; gap: 2px; overflow-x: auto; scrollbar-width: none; }
  .tabs button {
    position: relative;
    flex: none;
    min-height: 36px;
    padding: 0 9px;
    font-weight: 400;
    color: var(--muted);
    border: 0;
    border-radius: 0;
  }
  .tabs button:hover { color: var(--foreground); }
  .tabs button:active { transform: none; }
  .tabs button[aria-selected="true"] { font-weight: 500; color: var(--foreground); }
  .tabs button[aria-selected="true"]::after {
    content: ""; position: absolute; inset: auto 9px 0; height: 2px; background: var(--ring);
  }
  .tabs button:focus-visible { outline-offset: -3px; }
  .tabs .count { font-size: 12px; color: var(--accent-ink); font-variant-numeric: tabular-nums; }
  .tabs .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--ring); }

  /* Labelled form field. */
  .field { display: block; }
  .field + .field { margin-top: var(--sp-3); }
  .field > span { display: block; margin-bottom: 6px; }
  .field input { width: 100%; }

  /* ---- tables ---------------------------------------------------------- */

  /* A narrow page scrolls a table sideways instead of hiding a column. */
  .grid-frame {
    position: relative;
    overflow-x: auto;
    background: var(--card);
    border: 1px solid var(--card-line);
    border-radius: 8px;
  }
  .grid { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
  .grid th {
    text-align: left;
    padding: 7px 10px;
    background: var(--table-head);
    border-bottom: 1px solid var(--card-line);
  }
  .grid td { padding: 0; vertical-align: middle; border-bottom: 1px solid var(--card-line); }
  .grid td + td, .grid th + th { border-left: 1px solid var(--card-line); }
  .grid tr:last-child td { border-bottom: 0; }
  .grid tr.row:hover td { background: var(--hover); }
  .grid .check { width: 36px; text-align: center; }
  .grid .check input { vertical-align: middle; }
  .grid .act { width: 34px; border-left: 0; }
  .grid td.text { padding: 6px 10px; overflow-wrap: anywhere; }
  .grid td input:not([type="checkbox"]) {
    width: 100%;
    background: transparent;
    border-color: transparent;
    border-radius: 0;
  }
  .grid input:focus-visible { outline-offset: -2px; }
  .grid tr.off input:not([type="checkbox"]), .grid tr.off .var-paint { opacity: .6; }
  .grid tr.row .x { opacity: 0; transition: opacity .1s ease; }
  .grid tr.row:hover .x, .grid tr.row:focus-within .x { opacity: 1; }
  /* The empty row at the end has nothing to turn off or to delete yet. */
  .grid tr.free .check input, .grid tr.free .switch, .grid tr.free .x { visibility: hidden; }
  .grid .x:hover { color: var(--red); }

  /* ---- meaning --------------------------------------------------------- */

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 22px;
    padding: 0 9px;
    font: 500 12px/18px var(--mono);
    border: 1px solid var(--field-line);
    border-radius: 999px;
    color: var(--muted);
  }
  .pill svg { flex: none; }
  .pill.ok, .pill.bad {
    background: color-mix(in srgb, currentColor var(--tint), transparent);
    border-color: color-mix(in srgb, currentColor var(--tone-line), transparent);
  }
  .ok { color: var(--green); }
  .bad { color: var(--red); }

  /* A method has a colour of its own, so that a tab is recognised without reading the URL. */
  .m-GET { color: var(--green); }
  .m-POST { color: var(--blue); }
  .m-PUT { color: var(--yellow); }
  .m-PATCH { color: var(--violet); }
  .m-DELETE { color: var(--red); }
  .m-HEAD, .m-OPTIONS { color: var(--muted); }

  /* The kinds of src/core/pretty.ts. */
  .k-key { color: var(--foreground); }
  .k-string { color: var(--green); }
  .k-number { color: var(--yellow); }
  .k-word { color: var(--violet); }
  .k-mark { color: var(--muted); }

  .banner {
    padding: var(--sp-2) var(--sp-4);
    font-size: 12px;
    color: var(--muted);
    flex: none;
    border-bottom: 1px solid var(--border);
  }
  .banner.warn {
    color: var(--foreground);
    background: color-mix(in srgb, var(--yellow) var(--tint), transparent);
    border-bottom-color: color-mix(in srgb, var(--yellow) var(--tone-line), transparent);
  }
  .banner.warn::before, .failure h2::before {
    content: "!" / "";
    display: inline-grid;
    place-items: center;
    width: 16px;
    height: 16px;
    margin-right: var(--sp-2);
    font: 500 11px/1 var(--mono);
    border: 1.5px solid currentColor;
    border-radius: 50%;
    color: var(--yellow);
  }

  /* ---- high contrast and motion ---------------------------------------- */

  /* These themes have no colour for hover, so it shows as a border. */
  .vscode-high-contrast button:hover:not([aria-disabled="true"]):not(:focus-visible) {
    outline: 1px dashed var(--on-line);
    outline-offset: -1px;
  }
  .vscode-high-contrast .slider { border-color: var(--field-line); }
  .vscode-high-contrast .switch input:checked + .slider { border-color: var(--on-line); }
  .vscode-high-contrast .switch input:not(:checked) + .slider::before { opacity: .6; }

  /* VS Code has a setting of its own for this, beside the one of the system. */
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition: none !important; }
    button:active { transform: none; }
  }
  .vscode-reduce-motion *, .vscode-reduce-motion *::before, .vscode-reduce-motion *::after {
    transition: none !important;
  }
  .vscode-reduce-motion button:active { transform: none; }
`;

/** The start of the style element of every page. */
export const baseStyles = (assets: PageAssets): string =>
  `${fontFaces(assets)}\n${theme}\n${controls}`;
