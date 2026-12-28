// ABOUTME: The shared visual language for Postbox's webviews: tokens, controls, tables.
// ABOUTME: Every colour is a VS Code theme token, so the panels look native in any theme.

/**
 * One spacing rhythm (4/8/12/16/24), one control height (28px) and one type
 * scale, so panels built at different times still line up. Fallbacks are
 * given for tokens older themes may not set.
 */
export const baseStyles = /* css */ `
  :root {
    --sp-1: 4px;
    --sp-2: 8px;
    --sp-3: 12px;
    --sp-4: 16px;
    --sp-5: 24px;
    --control: 28px;
    --radius: 6px;
    --radius-sm: 4px;
    --hairline: var(--vscode-panel-border, rgba(128,128,128,.35));
    --label: 11px;
    --muted: color-mix(in srgb, var(--vscode-foreground) 65%, transparent);
    --faint: color-mix(in srgb, var(--vscode-foreground) 45%, transparent);
    --hover: var(--vscode-list-hoverBackground, rgba(128,128,128,.12));
    --ok: var(--vscode-charts-green, #2ea043);
    --bad: var(--vscode-charts-red, #f85149);
    --warn: var(--vscode-charts-orange, #f47c20);
    --info: var(--vscode-charts-blue, #4a9eff);
  }

  html, body { height: 100%; }
  body {
    margin: 0;
    font-family: var(--vscode-font-family);
    font-size: 13px;
    line-height: 1.5;
    color: var(--vscode-foreground);
    background: var(--vscode-editor-background);
    overflow: hidden;
  }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden] { display: none !important; }
  p { margin: 0; }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition: none !important; }
  }

  /* ---- type ------------------------------------------------------------ */

  .label {
    font-size: var(--label);
    font-weight: 600;
    letter-spacing: .06em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .mono { font-family: var(--vscode-editor-font-family); }
  .muted { color: var(--muted); }
  .hint { color: var(--muted); font-size: 12px; line-height: 1.5; }
  .hint + .hint { margin-top: var(--sp-2); }
  .ok { color: var(--ok); }
  .bad { color: var(--bad); }

  kbd {
    font-family: var(--vscode-editor-font-family);
    font-size: 11px;
    padding: 0 5px;
    border: 1px solid var(--hairline);
    border-bottom-width: 2px;
    border-radius: 3px;
    white-space: nowrap;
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

  /* ---- controls -------------------------------------------------------- */

  input, textarea, select, button {
    font: inherit;
    min-height: var(--control);
  }
  input, textarea, select {
    color: var(--vscode-input-foreground);
    background: var(--vscode-input-background);
    border: 1px solid var(--vscode-input-border, transparent);
    border-radius: var(--radius-sm);
    padding: 4px 10px;
  }
  input::placeholder, textarea::placeholder { color: var(--faint); }
  select {
    background: var(--vscode-dropdown-background);
    color: var(--vscode-dropdown-foreground);
    border-color: var(--vscode-dropdown-border, transparent);
    padding-right: var(--sp-2);
  }
  input:focus-visible, textarea:focus-visible, select:focus-visible, button:focus-visible,
  [tabindex]:focus-visible {
    outline: 1px solid var(--vscode-focusBorder);
    outline-offset: -1px;
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    padding: 4px 12px;
    cursor: pointer;
    white-space: nowrap;
    color: var(--vscode-button-foreground);
    background: var(--vscode-button-background);
  }
  button:hover { background: var(--vscode-button-hoverBackground, var(--vscode-button-background)); }
  button:disabled { opacity: .55; cursor: default; }
  /* Some themes draw filled buttons with a border and no background. Dark Modern does this
     for secondary buttons, and high-contrast themes do it for all buttons. */
  button.primary, button.secondary { border-color: var(--vscode-button-border, transparent); }
  button.secondary {
    color: var(--vscode-button-secondaryForeground);
    background: var(--vscode-button-secondaryBackground);
  }
  button.secondary:hover {
    background: var(--vscode-button-secondaryHoverBackground, var(--vscode-button-secondaryBackground));
  }
  button.ghost {
    background: transparent;
    color: var(--muted);
    padding: 4px 10px;
  }
  button.ghost:hover { background: var(--hover); color: var(--vscode-foreground); }
  button.primary { font-weight: 600; min-width: 72px; }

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
    background: var(--vscode-input-background);
    border: 1px solid var(--vscode-checkbox-border, var(--vscode-input-border, #6b6b6b));
    transition: background .12s ease, border-color .12s ease;
  }
  .slider::before {
    content: ""; position: absolute; width: 12px; height: 12px; border-radius: 50%;
    left: 2px; top: 2px; background: var(--vscode-foreground); opacity: .6;
    transition: transform .12s ease, background .12s ease, opacity .12s ease;
  }
  .switch input:checked + .slider {
    background: var(--vscode-button-background);
    border-color: var(--vscode-button-background);
  }
  .switch input:checked + .slider::before {
    transform: translateX(14px);
    background: var(--vscode-button-foreground);
    opacity: 1;
  }
  .switch input:focus-visible + .slider { outline: 1px solid var(--vscode-focusBorder); outline-offset: 1px; }

  /* Segmented control, for small, mutually exclusive choices. */
  .segmented {
    display: inline-flex;
    flex-wrap: wrap;
    padding: 2px;
    gap: 2px;
    border-radius: var(--radius);
    background: var(--vscode-input-background);
    border: 1px solid var(--vscode-input-border, transparent);
  }
  .segmented button {
    min-height: 22px;
    background: transparent;
    color: var(--muted);
    padding: 2px 10px;
    border-radius: 3px;
    font-size: 12px;
  }
  .segmented button:hover { background: var(--hover); color: var(--vscode-foreground); }
  .segmented button[aria-pressed="true"] {
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
  }

  /* Labelled form field. */
  .field { display: block; }
  .field + .field { margin-top: var(--sp-3); }
  .field > span { display: block; margin-bottom: var(--sp-1); }
  .field input { width: 100%; }

  /* ---- tables ---------------------------------------------------------- */

  .grid { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .grid th {
    text-align: left;
    padding: 0 var(--sp-2) var(--sp-2);
    font-size: var(--label);
    font-weight: 600;
    letter-spacing: .06em;
    text-transform: uppercase;
    color: var(--faint);
    border-bottom: 1px solid var(--hairline);
  }
  .grid td { padding: 3px var(--sp-1); vertical-align: middle; }
  .grid tr.row:hover { background: var(--hover); }
  .grid .check { width: 48px; padding-left: var(--sp-2); text-align: center; }
  .grid .act { width: 36px; }
  .grid input {
    width: 100%;
    background: transparent;
    border-color: transparent;
    font-family: var(--vscode-editor-font-family);
    padding: 4px 8px;
  }
  .grid input:hover { border-color: var(--vscode-input-border, var(--hairline)); }
  .grid input:focus {
    background: var(--vscode-input-background);
    border-color: var(--vscode-focusBorder);
  }
  .grid tr.row .x { opacity: 0; transition: opacity .1s ease; }
  .grid tr.row:hover .x, .grid tr.row:focus-within .x { opacity: 1; }
  .x {
    background: transparent;
    color: var(--muted);
    padding: 0;
    width: 28px;
    line-height: 1;
  }
  .x:hover { background: transparent; color: var(--bad); }
  .x svg { display: block; }
  .add-row td { padding: var(--sp-2) var(--sp-1) 0; }
  .add-row button {
    width: 100%;
    justify-content: flex-start;
    background: transparent;
    color: var(--faint);
    border: 1px dashed var(--hairline);
    border-radius: var(--radius-sm);
    padding: 4px 12px;
  }
  .add-row button:hover { color: var(--vscode-foreground); border-color: var(--vscode-focusBorder); }

  /* Method colour is the one bit of non-neutral language: it makes a tab
     identifiable at a glance without reading the URL. */
  .m-GET { color: var(--ok); }
  .m-POST { color: var(--info); }
  .m-PUT, .m-PATCH { color: var(--warn); }
  .m-DELETE { color: var(--bad); }

  .k-json { color: var(--vscode-symbolIcon-variableForeground); }
  .s-json { color: var(--vscode-debugTokenExpression-string, #ce9178); }
  .n-json { color: var(--vscode-debugTokenExpression-number, #b5cea8); }
  .b-json { color: var(--vscode-debugTokenExpression-boolean, #569cd6); }

  /* ---- misc ------------------------------------------------------------ */

  .empty { color: var(--faint); }
  .banner {
    padding: var(--sp-2) var(--sp-4);
    font-size: 12px;
    flex: none;
    border-bottom: 1px solid var(--hairline);
  }
  .banner.warn {
    background: var(--vscode-inputValidation-warningBackground, transparent);
    border-bottom-color: var(--vscode-inputValidation-warningBorder, var(--hairline));
  }
  .bad-var { border-color: var(--vscode-inputValidation-errorBorder, #f85149) !important; }

  /* ---- high contrast --------------------------------------------------- */

  /* High-contrast themes leave most backgrounds unset. State shows as a border instead. */
  .vscode-high-contrast button:hover:not(:disabled):not(:focus-visible) {
    outline: 1px dashed var(--vscode-contrastActiveBorder);
    outline-offset: -1px;
  }
  .vscode-high-contrast .segmented button[aria-pressed="true"],
  .vscode-high-contrast .switch input:checked + .slider {
    border-color: var(--vscode-contrastActiveBorder);
  }
`;
