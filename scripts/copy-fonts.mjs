// ABOUTME: Copies the two fonts of the panels, and their licence, beside the scripts of the pages.
// ABOUTME: They come from development packages, so the extension has no runtime dependency.

import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("dist/page", { recursive: true });
const packages = "node_modules/@fontsource-variable";
copyFileSync(`${packages}/geist/files/geist-latin-wght-normal.woff2`, "dist/page/geist.woff2");
copyFileSync(`${packages}/geist-mono/files/geist-mono-latin-wght-normal.woff2`, "dist/page/geist-mono.woff2");
// The two packages have the same text.
copyFileSync(`${packages}/geist/LICENSE`, "dist/page/OFL.txt");
