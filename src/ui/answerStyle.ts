// ABOUTME: Styles of an answer: its tabs, the lines of its body, its headers and cookies.
// ABOUTME: The request tab and the view of a recorded call share them, like src/page/answer does.

export const answerStyles = /* css */ `
  .answer { display: flex; flex-direction: column; flex: 1 0 auto; min-width: 0; }
  .split.beside .answer { flex: 1 1 0; min-height: 0; }
  .answer-head {
    display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--sp-3);
    padding: 0 var(--sp-3) 0 6px;
    border-bottom: 1px solid var(--border);
    flex: none;
  }
  .answer-head .facts {
    display: flex; flex-wrap: wrap; align-items: center; gap: 2px var(--sp-3);
    margin-left: auto; min-height: 36px;
    font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums;
  }
  .answer-head .title { padding-left: 9px; font-size: 13px; }
  .answer-head .facts .icons { display: flex; gap: 2px; }
  .answer-tools {
    display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2);
    padding: var(--sp-2) var(--sp-3);
    flex: none;
  }
  .answer-tools .spacer { flex: 1; }
  .answer-tools .icons { display: flex; gap: 2px; }
  .answer-tools select { min-height: 28px; padding-block: 1px; font-size: 12px; }
  .answer .icon[aria-pressed="true"] { color: var(--foreground); background: var(--hover); border-color: var(--on-line); }

  .search { display: flex; align-items: center; gap: 2px; padding: 0 var(--sp-3) var(--sp-2); flex: none; }
  .search input { flex: 0 1 260px; min-width: 80px; min-height: 28px; }
  .search .hint { min-width: 64px; padding: 0 var(--sp-2); font-variant-numeric: tabular-nums; }

  .answer-body { flex: 1 0 0; height: 0; min-height: 110px; overflow: auto; }
  .answer-body.framed { display: flex; flex-direction: column; overflow: hidden; }
  .answer-body .grid-frame { margin: var(--sp-3); }
  .answer-note { padding: var(--sp-4); color: var(--muted); }
  .answer-note button { margin-top: var(--sp-3); }
  .cookies { min-width: 760px; }

  /* ---- lines ------------------------------------------------------------- */

  .code { font: 400 var(--code)/1.55 var(--mono); font-variant-ligatures: none; padding-bottom: var(--sp-3); }
  /* A part that is out of sight costs no layout. Its text is there, so it can be selected. */
  .code .part { content-visibility: auto; contain-intrinsic-block-size: auto calc(var(--lines) * var(--code) * 1.55); }
  .code .line, .code .part.plain { white-space: pre; }
  .code.wrap .line, .code.wrap .part.plain { white-space: pre-wrap; overflow-wrap: anywhere; }
  .code .part.plain, .code .line { padding-left: calc(var(--digits) * 1ch + 34px); padding-right: var(--sp-3); }
  .code .line { position: relative; min-height: 1.55em; }
  .code .line::before {
    content: attr(data-number);
    position: absolute; left: 10px; width: calc(var(--digits) * 1ch);
    text-align: right; color: var(--placeholder);
  }
  .code.unnumbered .line, .code.unnumbered .part.plain { padding-left: var(--sp-3); }
  .code.unnumbered .line::before { content: none; }
  .code .fold {
    position: absolute; left: calc(var(--digits) * 1ch + 13px); top: 0;
    width: 18px; height: 1.55em; min-height: 0; padding: 0;
    color: var(--muted); border-color: transparent; border-radius: 3px;
    user-select: none;
  }
  .code .fold:hover { color: var(--foreground); }
  .code .fold:focus-visible { outline-offset: -2px; }
  .code .fold svg { transform: rotate(90deg); width: 14px; height: 14px; }
  .code .fold[aria-expanded="false"] svg { transform: none; }
  .code .folded { color: var(--muted); user-select: none; }
  .code mark * { color: inherit; }
  .code mark { color: var(--foreground); background: var(--mark); border-radius: 2px; outline: 1px solid var(--yellow); }
  .code mark.current { color: var(--on-selection); background: var(--selection); outline-color: var(--selection); }

  .failure { margin: var(--sp-4); padding: var(--sp-3) var(--sp-4); border-color: color-mix(in srgb, var(--red) var(--tone-line), transparent); }
  .failure h2 { display: flex; align-items: center; margin-bottom: var(--sp-1); }
  .failure h2::before { color: var(--red); }
`;
