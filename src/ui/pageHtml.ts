// ABOUTME: The document around every page: the policy, the shared styles, the data and the script.
// ABOUTME: A page brings its own styles and markup. Data goes in as JSON and never as markup.

import { baseStyles } from "./style";
import type { PageAssets } from "./theme";
import { csp, embed, nonce } from "./webview";

export interface Page {
  assets: PageAssets;
  styles: string;
  body: string;
  /** What the page starts with. `pageData()` in src/page/dom.ts reads it. */
  data?: unknown;
  /** More of the policy. */
  policy?: string;
}

export function pageHtml({ assets, styles, body, data, policy = "" }: Page): string {
  const n = nonce();
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(n, assets)}${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
${baseStyles(assets)}
${styles}
</style>
</head>
<body>
${body}
<script nonce="${n}" type="application/json" id="data">${embed(data ?? null)}</script>
<script nonce="${n}" src="${assets.script}"></script>
</body>
</html>`;
}
