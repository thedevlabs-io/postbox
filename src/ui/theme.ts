// ABOUTME: The Dev Labs look for the webviews: colours for dark, light and high contrast, and the two fonts.
// ABOUTME: The only place with a colour in it. Everything else asks for a token by name.

/** What a page needs to load its fonts, see `pageAssets` in webview.ts. */
export interface PageAssets {
  cspSource: string;
  /** Webview addresses of Geist and Geist Mono. */
  sans: string;
  mono: string;
}

export function fontFaces({ sans, mono }: PageAssets): string {
  const face = (family: string, url: string): string =>
    `@font-face { font-family: "${family}"; src: url("${url}") format("woff2"); ` +
    "font-weight: 100 900; font-display: swap; }";
  return `${face("Geist", sans)}\n${face("Geist Mono", mono)}`;
}

/**
 * VS Code puts the kind of the active theme on the body as a class, and changes it live.
 * A high-contrast theme gets VS Code's own colours: somebody chose it to be able to read.
 * It comes last, because a light one has both high-contrast classes.
 *
 * test/style.test.ts checks the contrast of these colours, and that no `--vscode-` colour
 * is used outside of the high-contrast block.
 */
export const theme = /* css */ `
  body {
    color-scheme: dark;
    --background: #0e0e10;
    --panel: #131316;
    --card: #1c1c1f;
    --secondary: #1f1f24;
    --table-head: #232327;
    --foreground: #f4f3f1;
    --muted: #b9b6af;
    --placeholder: #98958e;
    --border: #2b2b31;
    --accent: #f47c20;
    --accent-hover: #ff9140;
    --accent-ink: #ff9140;
    --accent-soft: #f47c2024;
    --on-accent: #0e0e10;
    --ring: #f47c20;
    --shadow: 0 1px 2px #00000066;

    /* Only where a colour carries meaning: an outcome, a method, a kind of JSON value. */
    --green: #5cc98b;
    --red: #ff8a80;
    --yellow: #e6c34a;
    --blue: #7fb8e6;
    --violet: #c9a5ea;
  }

  body.vscode-light {
    color-scheme: light;
    --background: #f4f3f1;
    --panel: #ebe9e4;
    --card: #fffdfa;
    --secondary: #eceae6;
    --table-head: #f4f2ee;
    --foreground: #0e0e10;
    --muted: #4b4a50;
    --placeholder: #626167;
    --border: #dcdad5;
    --accent-hover: #d9660c;
    --accent-ink: #ab4f08;
    --accent-soft: #fdebdc;
    --ring: #ab4f08;
    --shadow: 0 1px 2px #0e0e100f;

    --green: #17693f;
    --red: #b0271c;
    --yellow: #705400;
    --blue: #22608f;
    --violet: #74429a;
  }

  body {
    --field-line: color-mix(in srgb, var(--foreground) 20%, transparent);
    --field-line-hover: color-mix(in srgb, var(--foreground) 40%, transparent);
    --card-line: color-mix(in srgb, var(--border) 60%, transparent);
    --hover: color-mix(in srgb, var(--foreground) 7%, transparent);
    /* How much of a colour is in the fill and in the border of a pill or a notice. */
    --tint: 12%;
    --tone-line: 45%;
    --selection: var(--accent);
    --on-selection: var(--on-accent);
    /* A border that only high contrast shows, around what is filled or selected. */
    --fill-line: transparent;
    --on-line: transparent;
  }

  body.vscode-high-contrast, body.vscode-high-contrast-light {
    --background: var(--vscode-editor-background);
    --panel: var(--vscode-editor-background);
    --card: var(--vscode-editor-background);
    --secondary: var(--vscode-editor-background);
    --table-head: var(--vscode-editor-background);
    --foreground: var(--vscode-foreground);
    --muted: var(--vscode-foreground);
    --placeholder: var(--vscode-descriptionForeground);
    --border: var(--vscode-contrastBorder);
    --accent: var(--vscode-button-background);
    --accent-hover: var(--vscode-button-hoverBackground);
    --accent-ink: var(--vscode-foreground);
    --accent-soft: transparent;
    --on-accent: var(--vscode-button-foreground);
    --ring: var(--vscode-focusBorder);
    --shadow: none;

    --green: var(--vscode-charts-green);
    --red: var(--vscode-charts-red);
    --yellow: var(--vscode-charts-yellow);
    --blue: var(--vscode-charts-blue);
    --violet: var(--vscode-charts-purple);

    --field-line: var(--vscode-contrastBorder);
    --field-line-hover: var(--vscode-contrastActiveBorder);
    --card-line: var(--vscode-contrastBorder);
    --hover: transparent;
    --tint: 0%;
    --tone-line: 100%;
    --selection: var(--vscode-editor-selectionBackground);
    --on-selection: var(--vscode-editor-selectionForeground);
    --fill-line: var(--vscode-contrastBorder);
    --on-line: var(--vscode-contrastActiveBorder);
  }
  body.vscode-high-contrast { color-scheme: dark; }
  body.vscode-high-contrast-light { color-scheme: light; }

  /* The scrollbar of the window is outside of the body, where the tokens are not known. */
  html { color-scheme: dark; scrollbar-color: GrayText Canvas; }
  html:has(> body.vscode-light), html:has(> body.vscode-high-contrast-light) { color-scheme: light; }
`;
