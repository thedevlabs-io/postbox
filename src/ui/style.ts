// ABOUTME: The shared visual language for Postbox's webviews: type, controls, tables.
// ABOUTME: Every page starts with it. The colours are tokens from theme.ts.

import { fontFaces, theme, type PageAssets } from "./theme";

/**
 * One spacing rhythm (4/8/12/16/24), one control height (34px) and one type scale, so
 * panels built at different times still line up.
 */
const controls = /* css */ `
  body {
    --sp-1: 4px;
    --sp-2: 8px;
    --sp-3: 12px;
    --sp-4: 16px;
    --sp-5: 24px;
    --control: 34px;
    --control-small: 28px;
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
    font-size: 14px;
    font-weight: 400;
    line-height: 1.5;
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

  /* A key or an address must show every character that it has, so no ligatures. */
  .mono, .label, .pill, kbd, pre, .grid th {
    font-family: var(--mono);
    font-variant-ligatures: none;
  }
  .label, .grid th {
    font-size: 12px;
    font-weight: 500;
    line-height: 16px;
    color: var(--muted);
  }
  h1 { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: -.025em; }
  .muted, .empty { color: var(--muted); }
  .hint { color: var(--muted); font-size: 13px; line-height: 1.5; }
  .hint + .hint { margin-top: var(--sp-2); }

  kbd {
    font-size: 12px;
    padding: 1px 6px;
    color: var(--foreground);
    background: var(--secondary);
    border: 1px solid var(--field-line);
    border-radius: 4px;
    box-shadow: none;
    white-space: nowrap;
  }

  pre {
    margin: 0;
    font-size: 13px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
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
  .scroll { flex: 1; overflow: auto; min-height: 0; }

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
  input.mono, textarea.mono, select.mono, .grid input { font-size: 13px; }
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
    font-weight: 600;
    letter-spacing: -.01em;
    white-space: nowrap;
    cursor: pointer;
    color: var(--foreground);
    background: transparent;
    border: 1px solid var(--field-line);
    transition: background-color .12s ease, border-color .12s ease, color .12s ease, transform .12s ease;
  }
  button:hover { border-color: var(--field-line-hover); }
  button:active { transform: scale(.98); }
  button:disabled { opacity: .5; cursor: default; transform: none; }
  button.primary {
    min-width: 72px;
    color: var(--on-accent);
    background: var(--accent);
    border-color: var(--fill-line);
  }
  button.primary:hover:not(:disabled) { background: var(--accent-hover); }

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

  /* Tabs, and a segmented control for small, mutually exclusive choices. */
  .tabs, .segmented { display: flex; flex-wrap: wrap; gap: 2px; }
  .segmented {
    display: inline-flex;
    padding: 2px;
    border-radius: 8px;
    border: 1px solid var(--field-line);
  }
  .tabs button, .segmented button {
    min-height: var(--control-small);
    padding: 2px 8px;
    font-size: 13px;
    color: var(--muted);
    border-color: transparent;
  }
  .tabs button:hover, .segmented button:hover { color: var(--foreground); background: var(--hover); }
  .tabs button[aria-selected="true"], .segmented button[aria-pressed="true"] {
    color: var(--background);
    background: var(--foreground);
    border-color: var(--on-line);
  }

  /* Labelled form field. */
  .field { display: block; }
  .field + .field { margin-top: var(--sp-3); }
  .field > span { display: block; margin-bottom: 6px; }
  .field input { width: 100%; }

  /* ---- tables ---------------------------------------------------------- */

  .grid {
    width: 100%;
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0;
    background: var(--card);
    border: 1px solid var(--card-line);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow);
  }
  .grid th {
    text-align: left;
    padding: 9px 15px;
    background: var(--table-head);
    border-bottom: 1px solid var(--card-line);
  }
  .grid th:first-child { border-top-left-radius: 11px; }
  .grid th:last-child { border-top-right-radius: 11px; }
  .grid td { padding: 4px; vertical-align: middle; border-bottom: 1px solid var(--card-line); }
  .grid tr.row:hover td { background: var(--hover); }
  .grid .check { width: 56px; text-align: center; }
  .grid .act { width: 40px; }
  .grid input {
    width: 100%;
    min-height: 30px;
    font-family: var(--mono);
    font-variant-ligatures: none;
    background: transparent;
    border-color: transparent;
  }
  .grid input:hover { border-color: var(--field-line); }
  .grid input:focus { background: var(--background); border-color: var(--field-line); }
  .grid tr.row .x { opacity: 0; transition: opacity .1s ease; }
  .grid tr.row:hover .x, .grid tr.row:focus-within .x { opacity: 1; }
  .grid .x:hover { color: var(--red); }
  .grid .add-row td { padding: var(--sp-2); border-bottom: 0; }
  .add-row button { min-height: var(--control-small); font-size: 13px; }

  /* ---- meaning --------------------------------------------------------- */

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 24px;
    padding: 0 10px;
    font-size: 13px;
    font-weight: 500;
    line-height: 18px;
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

  .json { color: var(--muted); }
  .k-json { color: var(--foreground); }
  .s-json { color: var(--green); }
  .n-json { color: var(--yellow); }
  .b-json { color: var(--violet); }

  .banner {
    padding: var(--sp-2) var(--sp-4);
    font-size: 13px;
    color: var(--muted);
    flex: none;
    border-bottom: 1px solid var(--border);
  }
  .banner.warn {
    color: var(--foreground);
    background: color-mix(in srgb, var(--yellow) var(--tint), transparent);
    border-bottom-color: color-mix(in srgb, var(--yellow) var(--tone-line), transparent);
  }
  .banner.warn::before, .failure strong::before {
    content: "!" / "";
    display: inline-grid;
    place-items: center;
    width: 16px;
    height: 16px;
    margin-right: var(--sp-2);
    font: 600 11px/1 var(--mono);
    border: 1.5px solid currentColor;
    border-radius: 50%;
    color: var(--yellow);
  }
  .bad-var, .grid .bad-var { border-color: var(--red) !important; }

  /* ---- high contrast and motion ---------------------------------------- */

  /* These themes have no colour for hover, so it shows as a border. */
  .vscode-high-contrast button:hover:not(:disabled):not(:focus-visible) {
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
