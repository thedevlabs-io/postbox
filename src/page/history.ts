// ABOUTME: The script of the view of one recorded call: what was sent, and what came back.
// ABOUTME: Everything in it comes from the history, where each secret is already written as {{name}}.

import { bodyTypeOf, contentTypeIn } from "../core/bodyType";
import { prettyLines } from "../core/pretty";
import type { HistoryEntry } from "../core/types";
import { CodeView } from "./answer/codeView";
import { headersTable } from "./answer/tables";
import { el, formatBytes, formatDuration, h, host, pageData } from "./dom";

const entry = pageData<HistoryEntry>();
const { response } = entry;

function section(title: string, content: HTMLElement): HTMLElement {
  return h("section", {}, h("h2", {}, title), content);
}

function code(body: string, headers: [string, string][]): HTMLElement {
  // The window scrolls, and not a part of the page.
  const view = new CodeView();
  view.show(prettyLines(body, bodyTypeOf(contentTypeIn(headers), body)), { wrap: true, numbered: true });
  return h("div", { class: "card" }, view.element);
}

const facts = response
  ? [
      h("span", { class: `pill ${response.status < 400 ? "ok" : "bad"}` }, `${response.status} ${response.statusText}`.trim()),
      h("span", {}, formatDuration(response.durationMs)),
      h("span", {}, formatBytes(response.sizeBytes)),
    ]
  : [h("span", { class: "pill bad" }, "Failed")];

const sent = [
  entry.requestHeaders.length > 0 && section("Request headers", headersTable("Request headers", entry.requestHeaders)),
  entry.requestBody !== "" && section("Request body", code(entry.requestBody, entry.requestHeaders)),
];
const received = response
  ? [
      section("Response headers", headersTable("Response headers", response.headers)),
      response.body === ""
        ? section("Response body", h("p", { class: "muted" }, response.sizeBytes > 0 ? "The body was not kept." : "The answer has no body."))
        : section(response.bodyTruncated ? "Response body, the first part" : "Response body", code(response.body, response.headers)),
    ]
  : [h("section", {}, h("div", { class: "failure card" }, h("h2", {}, "The request did not complete"), h("pre", {}, entry.error ?? "Unknown error")))];

el("root").append(
  h(
    "div",
    { class: "head" },
    h("div", { class: "line" }, h("span", { class: `method mono m-${entry.method}` }, entry.method), h("span", { class: "url mono" }, entry.url)),
    h("div", { class: "facts" }, ...facts, h("span", {}, `${entry.spaceName} / ${entry.name}`), h("span", {}, new Date(entry.at).toLocaleString()))
  ),
  ...[response?.notice !== undefined && h("div", { class: "banner warn" }, response.notice), ...sent, ...received].filter(
    (one) => one !== false
  )
);
el("again").addEventListener("click", () => host.postMessage({ type: "again" }));
