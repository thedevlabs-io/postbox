// ABOUTME: Layout of the request tab: the bar, the panes and the split between request and answer.
// ABOUTME: Shared controls are in style.ts, and the answer itself is in answerStyle.ts.

export const requestStyles = /* css */ `
  body { display: flex; flex-direction: column; }

  /* ---- name line --------------------------------------------------------- */

  .name-line {
    position: relative;
    display: flex; align-items: center; gap: 6px;
    padding: var(--sp-2) var(--sp-4) 0;
    flex: none;
  }
  .name-line .crumb { flex: 0 1 auto; color: var(--muted); }
  .name-line .crumb, .name-line h1 button { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name-line h1 { display: flex; min-width: 0; font-size: 13px; font-weight: 500; letter-spacing: 0; }
  .name-line h1 button { display: block; padding: 2px 6px; margin-left: -4px; min-height: 26px; border-color: transparent; }
  .name-line h1 button:hover { background: var(--hover); }
  #name-edit { flex: 1 1 200px; min-width: 80px; max-width: 420px; min-height: 26px; padding: 2px 6px; }
  .name-line .spacer { flex: 1; }
  .name-line .hint { flex: none; margin-right: var(--sp-1); }
  .name-line > button { min-height: var(--control-small); padding: 2px 10px; font-size: 12px; flex: none; }

  .menu {
    position: absolute; z-index: 20; right: var(--sp-4); top: calc(100% + 4px);
    display: flex; flex-direction: column;
    padding: 4px;
    background: var(--card);
    border: 1px solid var(--field-line);
    border-radius: 8px;
    box-shadow: var(--shadow-over);
  }
  .menu button { justify-content: flex-start; font-weight: 400; border-color: transparent; }
  .menu button:hover { background: var(--hover); }
  .menu button:focus-visible { outline-offset: -2px; }

  /* ---- address bar ------------------------------------------------------- */

  .bar { display: flex; gap: var(--sp-2); padding: var(--sp-2) var(--sp-4) var(--sp-3); flex: none; }
  .bar > select, .bar input, .bar .primary { min-height: 34px; }
  .bar > select { flex: none; min-width: 98px; font-weight: 500; border-radius: var(--radius) 0 0 var(--radius); }
  .bar .var-field { flex: 1; margin-left: calc(-1 * var(--sp-2) - 1px); }
  .bar .var-field input, .bar .var-paint { border-radius: 0 var(--radius) var(--radius) 0; }
  .bar > select:focus-visible, .bar .var-field:focus-within { z-index: 1; }
  .bar .primary { min-width: 78px; }
  .bar .stop { color: var(--foreground); background: transparent; border-color: var(--field-line-hover); }
  .bar .stop:hover:not([aria-disabled="true"]) { background: var(--hover); }

  @media (max-width: 420px) {
    .name-line, .bar { padding-inline: var(--sp-3); }
    .bar > select { min-width: 0; width: 82px; padding-inline: 6px 0; font-size: 12px; }
    .bar .primary, .bar .stop { min-width: 62px; padding-inline: 8px; }
    .name-line .hint { margin-right: 0; }
  }

  /* ---- split ------------------------------------------------------------- */

  /* In a low tab the two keep a size that one can work in, and scroll together. */
  .split { position: relative; flex: 1; display: flex; flex-direction: column; min-height: 0; overflow: auto; --part: 45%; border-top: 1px solid var(--border); }
  .split.beside { flex-direction: row; }
  .col { position: relative; display: flex; flex-direction: column; min-width: 0; }
  .col.request { flex: 0 1 var(--part); min-height: 140px; }
  /* Never less than its bars and a few lines: .answer-body and .start say how much that is. */
  .col.response { flex: 1 0 auto; background: var(--background); }
  .split.beside .col { min-height: 260px; }
  .split.beside .col.response { flex: 1 1 0; }

  /* A hairline with a wide invisible grab area: thin to look at, easy to hit. */
  .gutter { position: relative; z-index: 2; flex: none; height: 1px; background: var(--border); }
  .gutter::after { content: ""; position: absolute; inset: -4px 0; cursor: row-resize; }
  .split.beside .gutter { width: 1px; height: auto; }
  .split.beside .gutter::after { inset: 0 -4px; cursor: col-resize; }
  .gutter:hover, .gutter.dragging, .gutter:focus-visible { background: var(--ring); outline: 1px solid var(--ring); outline-offset: 0; }

  .col.request > .tabs { flex: none; padding: 0 7px; border-bottom: 1px solid var(--border); }
  .tabs .mark { display: inline-flex; align-items: center; }

  /* ---- panes ------------------------------------------------------------- */

  .pane { padding: var(--sp-3) var(--sp-4) var(--sp-4); }
  .pane-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-1) var(--sp-2); min-height: 28px; margin-bottom: 6px; }
  .pane-head .spacer { flex: 1; }
  .pane-head h2 { color: var(--muted); font-size: 12px; }
  button.quiet { min-height: 24px; padding: 1px 8px; font-size: 12px; font-weight: 400; color: var(--muted); border-color: transparent; }
  button.quiet:hover { color: var(--foreground); background: var(--hover); }
  .rows .grid { min-width: 420px; }
  .rows textarea { display: block; width: 100%; min-height: 150px; resize: vertical; line-height: 1.6; }
  .rows .hint { margin-top: 6px; }
  #auto-rows { margin-bottom: var(--sp-2); }

  .auth { display: flex; flex-wrap: wrap; gap: var(--sp-4) var(--sp-5); }
  .auth-type { flex: 0 1 220px; }
  .auth-type select { width: 100%; }
  .auth-type label { display: block; margin-bottom: 6px; font-weight: 500; }
  .auth-type .hint { margin-top: var(--sp-2); }
  .auth-fields { flex: 1 1 300px; max-width: 560px; min-width: 0; }
  .form-row { display: grid; grid-template-columns: 90px minmax(0, 1fr); align-items: center; gap: var(--sp-2); margin-bottom: var(--sp-2); }
  .form-row label { font-weight: 500; }

  .radios { display: flex; flex-wrap: wrap; align-items: center; gap: 6px var(--sp-4); }
  .radios label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
  .radios select { min-height: 26px; padding-block: 1px; font-size: 12px; }
  .editor { border: 1px solid var(--field-line); border-radius: var(--radius); background: var(--background); }
  .editor:hover { border-color: var(--field-line-hover); }
  .editor:focus-within { outline: 2px solid var(--ring); outline-offset: 2px; }
  .editor textarea { display: block; width: 100%; min-height: 150px; resize: vertical; border: 0; padding: 10px; background: transparent; line-height: 1.55; }
  .editor textarea:focus-visible { outline: none; }
  .editor-foot { display: flex; gap: var(--sp-2); padding: 4px 10px; border-top: 1px solid var(--border); }
  .editor-foot .spacer { flex: 1; }

  .setting { display: flex; align-items: center; gap: var(--sp-4); max-width: 640px; padding: var(--sp-3) 0; border-bottom: 1px solid var(--border); }
  .setting:last-child { border-bottom: 0; }
  .setting > div { flex: 1; min-width: 0; }
  .setting label { font-weight: 500; }
  .setting input[type="number"] { width: 110px; flex: none; text-align: right; font-variant-numeric: tabular-nums; }

  /* ---- answer ------------------------------------------------------------ */

  .start { min-height: 110px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--sp-3); flex: 1; padding: var(--sp-4); text-align: center; color: var(--muted); }
  .start h2 { font-size: 14px; color: var(--foreground); }
  .start dl { display: grid; grid-template-columns: auto auto; gap: 6px var(--sp-3); margin: 0; text-align: left; font-size: 12px; align-items: center; }
  .start dt { text-align: right; }
  .start dd { margin: 0; }

  /* Somebody else's page. Nothing of our look goes in, so it keeps the white paper of a browser. */
  iframe { flex: 1; width: 100%; min-height: 240px; border: 0; background: #fff; color-scheme: normal; }

  /* An indeterminate bar along the top of the response, the same cue VS Code views use. */
  .progress { position: relative; height: 2px; overflow: hidden; flex: none; margin-bottom: -2px; }
  .progress::before {
    content: ""; position: absolute; inset: 0 auto 0 0; width: 30%;
    background: var(--ring);
    animation: progress 1.2s ease-in-out infinite;
  }
  @keyframes progress { from { transform: translateX(-100%); } to { transform: translateX(340%); } }
  @media (prefers-reduced-motion: reduce) {
    .progress::before { animation: none; width: 100%; }
  }
  .vscode-reduce-motion .progress::before { animation: none; width: 100%; }
`;
