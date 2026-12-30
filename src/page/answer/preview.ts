// ABOUTME: Shows an HTML answer as a page, in a frame that can neither run a script nor load anything.
// ABOUTME: It is somebody else's page, so it gets no style of ours. test/style.test.ts guards the two locks.

import { h } from "../dom";

/**
 * The frame inherits the policy of our page, and this takes back what only our own fonts
 * need. Not with the csp attribute of the frame: Firefox and Safari ignore that.
 */
export const PREVIEW_POLICY =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`;

export function preview(body: string): HTMLElement[] {
  const note = h("div", { class: "banner" }, "Shown in a sandbox. Scripts, forms and everything from other places are blocked.");
  const frame = h("iframe", { title: "Preview of the answer", attributes: { sandbox: "" } });
  frame.srcdoc = PREVIEW_POLICY + body;
  return [note, frame];
}
