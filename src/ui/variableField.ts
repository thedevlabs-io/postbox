// ABOUTME: Styles of a field that colours the {{variables}} in it, and of the card that says what one is.
// ABOUTME: The coloured text lies under a field with transparent text, see src/page/variableField.ts.

export const variableFieldStyles = /* css */ `
  .var-field { position: relative; display: block; min-width: 0; }
  .var-field input { width: 100%; }
  .var-field input, .var-paint { font: 400 var(--code)/1.5 var(--mono); font-variant-ligatures: none; letter-spacing: 0; }
  .var-field.painted input { position: relative; background: transparent; color: transparent; caret-color: var(--foreground); }
  .var-field.painted input::selection { color: var(--on-selection); }
  .var-paint {
    position: absolute; inset: 0;
    display: flex; align-items: center;
    padding: 0 11px;
    border-radius: var(--radius);
    background: var(--background);
    overflow: hidden;
    pointer-events: none;
  }
  .grid .var-paint { background: transparent; }
  .var-paint > span { flex: none; width: 100%; overflow: hidden; white-space: pre; }
  .var-known { color: var(--green); background: color-mix(in srgb, var(--green) var(--tint), transparent); border-radius: 3px; }
  .var-unknown {
    color: var(--red); background: color-mix(in srgb, var(--red) var(--tint), transparent); border-radius: 3px;
    text-decoration: underline wavy 1px; text-underline-offset: 3px;
  }
  /* The colours of the system would make both texts visible. */
  @media (forced-colors: active) { .var-paint { display: none; } }

  .var-card {
    position: fixed; z-index: 20;
    max-width: min(360px, calc(100vw - 16px));
    padding: var(--sp-2) var(--sp-3);
    font-size: 12px;
    background: var(--card);
    border: 1px solid var(--field-line);
    border-radius: 8px;
    box-shadow: var(--shadow-over);
  }
  .var-card dl { display: grid; grid-template-columns: auto 1fr; gap: 2px var(--sp-3); margin: 0; }
  .var-card dt { color: var(--muted); }
  .var-card dd { margin: 0; overflow-wrap: anywhere; max-height: 6em; overflow: hidden; }
  .var-card .mono { font-size: 12px; }
`;
