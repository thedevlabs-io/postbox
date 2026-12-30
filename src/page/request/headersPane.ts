// ABOUTME: The Headers tab: the typed ones, and behind a button those that are added by themselves.
// ABOUTME: Of the Authorization tab it shows only which header it makes, never what is in it.

import { autoHeaders } from "../../core/autoHeaders";
import { el, h, icon } from "../dom";
import type { Editor, Part } from "./editor";
import { RowsTable } from "./rowsTable";

export class HeadersPane implements Part {
  private readonly table: RowsTable;
  private isOpen = false;

  constructor(private readonly editor: Editor) {
    this.table = new RowsTable(el("headers"), el<HTMLButtonElement>("headers-bulk"), "header", editor.variables, () => editor.changed());
    el("auto").addEventListener("click", () => {
      this.isOpen = !this.isOpen;
      this.paint();
    });
  }

  load(): void {
    this.table.show(this.editor.request.headers);
  }

  /** They depend on the method, the body and the authorization. */
  paint(): void {
    const all = autoHeaders(this.editor.request);
    const toggle = el("auto");
    toggle.replaceChildren(icon(this.isOpen ? "eyeOff" : "eye"), this.isOpen ? "Hide auto-generated headers" : `${all.length} hidden`);
    toggle.setAttribute("aria-expanded", String(this.isOpen));
    toggle.title = this.isOpen ? "" : "Show the headers that are added by themselves";
    el("auto-rows").hidden = !this.isOpen;
    if (this.isOpen) {
      const head = (text: string): HTMLElement => h("th", { attributes: { scope: "col" } }, text);
      el("auto-rows").replaceChildren(
        h(
          "table",
          { class: "grid", attributes: { "aria-label": "Headers that are added by themselves" } },
          h("thead", {}, h("tr", {}, head("Key"), head("Value"), head("Description"))),
          h(
            "tbody",
            {},
            ...all.map(({ name, value, why }) =>
              h(
                "tr",
                {},
                h("td", { class: "text mono" }, name),
                h("td", { class: value ? "text mono" : "text muted" }, value || "Made when you send"),
                h("td", { class: "text muted" }, why)
              )
            )
          )
        )
      );
    }
  }
}
