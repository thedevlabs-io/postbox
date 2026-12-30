// ABOUTME: The answer of a call: status, time and size, and its body, headers and cookies in tabs.
// ABOUTME: It only shows. What copies, saves or remembers is told through `Actions`.

import { BODY_TYPES, bodyTypeOf, contentTypeIn, isBinary, type BodyType } from "../../core/bodyType";
import { cookiesIn } from "../../core/cookies";
import { plainLines, prettyLines } from "../../core/pretty";
import type { ResponseSummary } from "../../core/types";
import { button, formatBytes, formatDuration, h, hasMod, iconButton, MOD, tabList } from "../dom";
import { CodeView } from "./codeView";
import { preview } from "./preview";
import { Search } from "./search";
import { cookiesTable, headerLines, headersTable } from "./tables";

type Look = "pretty" | "raw" | "preview";
type Tab = "body" | "headers" | "cookies";

export interface Actions {
  copy(text: string): void;
  save(): void;
  wrap(on: boolean): void;
}

export class AnswerView {
  private response: ResponseSummary | undefined;
  private tab: Tab = "body";
  private look: Look = "pretty";
  private type: BodyType = "Text";
  private isWrapped = true;

  private readonly body = h("div", { class: "answer-body scroll", id: "answer-body", tabIndex: 0 });
  private readonly code = new CodeView(this.body);
  private readonly search = new Search(this.code, () => this.body.focus());
  private readonly tools = h("div", { class: "answer-tools" });
  private readonly said = h("div", { class: "visually-hidden", attributes: { role: "status" } });
  private readonly notice = h("div", { class: "banner warn", hidden: true });

  /** `corner` holds the buttons for the layout, which stay when the answer changes. */
  constructor(
    private readonly host: HTMLElement,
    private readonly corner: HTMLElement,
    private readonly actions: Actions
  ) {
    host.tabIndex = -1;
    host.addEventListener("keydown", (event) => {
      if (hasMod(event) && event.key.toLowerCase() === "f" && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        this.openSearch();
      }
    });
  }

  wrap(on: boolean): void {
    this.isWrapped = on;
    this.code.wrap(on);
  }

  /** Before the first call. */
  empty(): void {
    const key = (...keys: string[]): HTMLElement => h("dt", {}, ...keys.map((one) => h("kbd", {}, one)));
    this.plain(
      h(
        "div",
        { class: "start" },
        h("h2", {}, "No answer yet"),
        h("p", {}, "Enter an address and press Send."),
        h(
          "dl",
          {},
          key(`${MOD}+Enter`),
          h("dd", {}, "Send from anywhere in this tab"),
          key(`${MOD}+F`),
          h("dd", {}, "Search in the answer")
        )
      )
    );
  }

  wait(): void {
    this.plain(h("div", { class: "start" }, h("p", {}, "Waiting for the server…")));
    this.said.textContent = "Sending";
  }

  fail(message: string): void {
    const pre = h("pre", {}, message);
    this.plain(
      h("div", { class: "answer-body scroll", tabIndex: 0 }, h("div", { class: "failure card" }, h("h2", {}, "The request did not complete"), pre)),
      h("span", { class: "pill bad" }, "Failed")
    );
    this.said.textContent = `The request did not complete. ${message}`;
  }

  show(response: ResponseSummary, warning: string): void {
    this.response = response;
    this.type = bodyTypeOf(contentTypeIn(response.headers), response.body);
    if (this.look === "preview" && this.type !== "HTML") {
      this.look = "pretty";
    }
    const { status, statusText, durationMs, sizeBytes } = response;
    const facts = [`${status} ${statusText}`.trim(), formatDuration(durationMs), formatBytes(sizeBytes)];
    const shown = new TextEncoder().encode(response.body).length;
    const cut = response.bodyTruncated
      ? `Only the first ${formatBytes(shown)} are shown. Save the body to a file to get all of it.`
      : "";
    const notice = [warning, cut].filter(Boolean).join(" ");
    this.notice.textContent = notice;
    this.notice.hidden = notice === "";
    this.replaceAll(
      this.body,
      h(
        "div",
        { class: "answer-head" },
        this.tabs(response),
        h(
          "div",
          { class: "facts" },
          h("span", { class: `pill ${status < 400 ? "ok" : "bad"}`, id: "status" }, facts[0]),
          h("span", { title: "Time" }, facts[1]),
          h("span", { title: "Size of the body" }, facts[2]),
          this.corner
        )
      ),
      this.notice,
      this.tools,
      this.search.element,
      this.body,
      this.said
    );
    this.said.textContent = [facts.join(", "), notice].filter(Boolean).join(". ");
    this.paint();
    this.body.scrollTop = 0;
  }

  /** Whoever was in here with the keyboard stays: where they were, or in `next` when that is gone. */
  private replaceAll(next: HTMLElement, ...content: Node[]): void {
    const focused = this.host.contains(document.activeElement) ? (document.activeElement as HTMLElement) : undefined;
    this.host.replaceChildren(...content);
    if (focused) {
      (focused.isConnected && focused !== this.host ? focused : next).focus({ preventScroll: true });
    }
  }

  private plain(content: HTMLElement, state?: HTMLElement): void {
    this.response = undefined;
    this.replaceAll(
      this.host,
      h(
        "div",
        { class: "answer-head" },
        h("h2", { class: "title" }, "Response"),
        h("div", { class: "facts" }, state, this.corner)
      ),
      content,
      this.said
    );
  }

  private tabs({ headers }: ResponseSummary): HTMLElement {
    const cookies = cookiesIn(headers).length;
    if (this.tab === "cookies" && cookies === 0) {
      this.tab = "body";
    }
    const tab = (name: Tab, label: string, count?: number): HTMLElement =>
      h(
        "button",
        { id: `tab-answer-${name}`, attributes: { role: "tab", "data-tab": name, "aria-controls": this.body.id } },
        label,
        count !== undefined && h("span", { class: "count" }, String(count))
      );
    const list = h(
      "div",
      { class: "tabs", attributes: { role: "tablist", "aria-label": "Response" } },
      tab("body", "Body"),
      tab("headers", "Headers", headers.length),
      cookies > 0 && tab("cookies", "Cookies", cookies)
    );
    const select = tabList(list, (name) => {
      this.tab = name as Tab;
      this.paint();
      this.body.scrollTop = 0;
    });
    select(this.tab);
    return list;
  }

  private paint(): void {
    const { response } = this;
    if (!response) {
      return;
    }
    this.body.setAttribute("role", "tabpanel");
    this.body.setAttribute("aria-labelledby", `tab-answer-${this.tab}`);
    this.body.classList.remove("framed");
    this.tools.hidden = false;
    if (this.tab !== "body") {
      this.search.element.hidden = true;
      this.tools.hidden = this.tab === "cookies";
      this.tools.replaceChildren(h("span", { class: "spacer" }), this.copyButton(headerLines(response.headers)));
      this.body.replaceChildren(
        this.tab === "headers" ? headersTable("Response headers", response.headers) : cookiesTable(cookiesIn(response.headers))
      );
      return;
    }
    const note = noteFor(response);
    if (note) {
      this.search.element.hidden = true;
      this.tools.hidden = true;
      const canSave = response.sizeBytes > 0;
      this.body.replaceChildren(
        h("div", { class: "answer-note" }, h("p", {}, note), canSave && button("Save to a file", () => this.actions.save()))
      );
      return;
    }
    this.paintTools(response);
    if (this.look === "preview") {
      this.search.element.hidden = true;
      this.body.classList.add("framed");
      this.body.replaceChildren(...preview(response.body));
      return;
    }
    const isPretty = this.look === "pretty";
    const lines = isPretty ? prettyLines(response.body, this.type) : plainLines(response.body);
    this.body.replaceChildren(this.code.element);
    this.code.show(lines, { wrap: this.isWrapped, numbered: isPretty });
    this.search.again();
  }

  private paintTools(response: ResponseSummary): void {
    const looks: [Look, string][] = [["pretty", "Pretty"], ["raw", "Raw"], ["preview", "Preview"]];
    const choice = h(
      "div",
      { class: "segmented", attributes: { role: "group", "aria-label": "How to show the body" } },
      ...looks
        .filter(([look]) => look !== "preview" || this.type === "HTML")
        .map(([look, label]) =>
          button(label, () => this.choose(look), {
            attributes: { "data-look": look, "aria-pressed": String(look === this.look) },
          })
        )
    );
    const types = h("select", { id: "type", attributes: { "aria-label": "Type of the body" } }, ...BODY_TYPES.map((one) => h("option", {}, one)));
    types.value = this.type;
    types.addEventListener("change", () => {
      this.type = types.value as BodyType;
      this.repaint("#type");
    });
    const wrap = iconButton("wrap", "Wrap long lines", () => {
      this.wrap(!this.isWrapped);
      wrap.setAttribute("aria-pressed", String(this.isWrapped));
      this.actions.wrap(this.isWrapped);
    });
    wrap.setAttribute("aria-pressed", String(this.isWrapped));
    const isText = this.look !== "preview";
    this.tools.replaceChildren(
      ...[
        choice,
        this.look === "pretty" && types,
        isText && wrap,
        h("span", { class: "spacer" }),
        h(
          "span",
          { class: "icons" },
          isText && iconButton("search", `Search in the body (${MOD}+F)`, () => this.openSearch()),
          this.copyButton(response.body),
          iconButton("save", "Save the body to a file", () => this.actions.save())
        ),
      ].filter((one) => one !== false)
    );
  }

  private copyButton(text: string): HTMLElement {
    return iconButton("copy", this.tab === "headers" ? "Copy all headers" : "Copy the body", () => this.actions.copy(text));
  }

  private choose(look: Look): void {
    this.look = look;
    this.repaint(`[data-look=${look}]`);
    this.body.scrollTop = 0;
  }

  /** The buttons are new after it, so the focus goes back to the one that was used. */
  private repaint(used: string): void {
    this.paint();
    this.tools.querySelector<HTMLElement>(used)?.focus();
  }

  private openSearch(): void {
    if (!this.response || noteFor(this.response)) {
      return;
    }
    if (this.tab !== "body" || this.look === "preview") {
      this.look = this.look === "preview" ? "pretty" : this.look;
      this.host.querySelector<HTMLElement>("#tab-answer-body")?.click();
    }
    this.search.open();
  }
}

/** Why there is no text to show. */
function noteFor({ headers, sizeBytes }: ResponseSummary): string | undefined {
  if (sizeBytes === 0) {
    return "The answer has no body.";
  }
  const type = contentTypeIn(headers);
  return isBinary(type) ? `The answer is not text (${type.split(";")[0]}, ${formatBytes(sizeBytes)}).` : undefined;
}
