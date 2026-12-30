// ABOUTME: Copies the two fonts of the panels, and their licence, beside the bundle.
// ABOUTME: They come from development packages, so the extension has no runtime dependency.

import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("dist/fonts", { recursive: true });
const packages = "node_modules/@fontsource-variable";
copyFileSync(`${packages}/geist/files/geist-latin-wght-normal.woff2`, "dist/fonts/geist.woff2");
copyFileSync(`${packages}/geist-mono/files/geist-mono-latin-wght-normal.woff2`, "dist/fonts/geist-mono.woff2");
// The two packages have the same text.
copyFileSync(`${packages}/geist/LICENSE`, "dist/fonts/OFL.txt");
