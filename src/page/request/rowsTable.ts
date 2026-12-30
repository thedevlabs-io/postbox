// ABOUTME: The table for params, headers and form fields: check, key, value, description, and a free row.
// ABOUTME: Bulk Edit shows the same rows as text. Both write into the array that they were given.

import { rowsToText, textToRows } from "../../core/bulkEdit";
import type { KeyValue } from "../../core/types";
import { h, iconButton } from "../dom";
import type { Variables } from "../variableField";

const COLUMNS = ["key", "value", "description"] as const;

export class RowsTable {
  private rows: KeyValue[] = [];
  private isBulk = false;
  private readonly body = h("tbody");
  private readonly text = h("textarea", { class: "mono" });

  constructor(
    private readonly host: HTMLElement,
    /** Switches to Bulk Edit and back. */
    private readonly toggle: HTMLButtonElement,
    /** What one row is, such as "param". */
    private readonly noun: string,
    private readonly variables: Variables,
    private readonly onChange: () => void
  ) {
    this.switchTo(false);
    toggle.addEventListener("click", () => this.switchTo(!this.isBulk));
    this.text.spellcheck = false;
    this.text.setAttribute("aria-label", `All ${noun}s as text`);
    this.body.addEventListener("keydown", (event) => this.onKey(event));
  }

  show(rows: KeyValue[]): void {
    this.rows = rows;
    if (this.isBulk) {
      this.fillText();
    } else {
      this.fillTable();
    }
  }

  private switchTo(isBulk: boolean): void {
    this.isBulk = isBulk;
    this.toggle.textContent = isBulk ? "Key-Value Edit" : "Bulk Edit";
    this.show(this.rows);
  }

  private fillText(): void {
    const before = [...this.rows];
    this.text.value = rowsToText(before);
    this.text.oninput = () => {
      this.rows.splice(0, this.rows.length, ...textToRows(this.text.value, before));
      this.onChange();
    };
    const hint = h("p", { class: "hint" }, "One row in each line, as ", h("span", { class: "mono" }, "key:value"), ". Start a line with ", h("span", { class: "mono" }, "//"), " to turn it off.");
    this.host.replaceChildren(this.text, hint);
  }

  private fillTable(): void {
    const head = (text: string, className = ""): HTMLElement =>
      h("th", { class: className, attributes: { scope: "col" } }, text);
    const hiddenHead = (text: string, className: string): HTMLElement =>
      h("th", { class: className }, h("span", { class: "visually-hidden" }, text));
    this.body.replaceChildren(...this.rows.map((row) => this.row(row)), this.freeRow());
    this.host.replaceChildren(
      h(
        "div",
        { class: "grid-frame" },
        h(
          "table",
          { class: "grid", attributes: { "aria-label": `${this.noun}s` } },
          h("thead", {}, h("tr", {}, hiddenHead("Send", "check"), head("Key"), head("Value"), head("Description"), hiddenHead("Delete", "act"))),
          this.body
        )
      )
    );
  }

  /** The empty row at the end. It counts from the first key on, and then there is another one. */
  private freeRow(): HTMLElement {
    const row: KeyValue = { key: "", value: "", enabled: true };
    const element = this.row(row);
    element.classList.add("free");
    element.addEventListener(
      "input",
      () => {
        element.classList.remove("free");
        this.rows.push(row);
        this.body.append(this.freeRow());
      },
      // Before the field tells the change.
      { once: true, capture: true }
    );
    return element;
  }

  private row(row: KeyValue): HTMLElement {
    const check = h("input", { attributes: { type: "checkbox", "aria-label": `Send this ${this.noun}` } });
    check.checked = row.enabled;
    const element = h(
      "tr",
      { class: row.enabled ? "row" : "row off" },
      h("td", { class: "check" }, check),
      ...COLUMNS.map((column) => h("td", {}, this.cell(row, column))),
      h("td", { class: "act" }, this.deleteButton(row))
    );
    check.addEventListener("change", () => {
      row.enabled = check.checked;
      element.classList.toggle("off", !row.enabled);
      this.onChange();
    });
    return element;
  }

  private cell(row: KeyValue, column: (typeof COLUMNS)[number]): HTMLElement {
    const label = `${column[0].toUpperCase()}${column.slice(1)}`;
    const input = h("input", { attributes: { "data-column": column, "aria-label": label, placeholder: label, autocomplete: "off" } });
    input.spellcheck = column === "description";
    input.value = row[column] ?? "";
    input.addEventListener("input", () => {
      if (column === "description" && input.value === "") {
        delete row.description;
      } else {
        row[column] = input.value;
      }
      this.onChange();
    });
    return column === "description" ? input : this.variables.field(input).frame;
  }

  private deleteButton(row: KeyValue): HTMLElement {
    const element = iconButton("close", `Delete ${this.noun}`, () => {
      const at = this.rows.indexOf(row);
      this.rows.splice(at, 1);
      this.body.children[at].remove();
      this.field(at, "key")?.focus();
      this.onChange();
    });
    element.classList.add("x");
    return element;
  }

  private field(row: number, column: string): HTMLInputElement | null | undefined {
    return this.body.children[row]?.querySelector<HTMLInputElement>(`[data-column=${column}]`);
  }

  /** Enter and the arrows go from row to row, so a list can be typed straight through. */
  private onKey(event: KeyboardEvent): void {
    const { column } = (event.target as HTMLElement).dataset;
    if (!column || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.isComposing) {
      return;
    }
    const at = [...this.body.children].findIndex((one) => one.contains(event.target as Node));
    const next = {
      Enter: this.field(at + 1, "key"),
      ArrowDown: this.field(at + 1, column),
      ArrowUp: at > 0 ? this.field(at - 1, column) : null,
    }[event.key];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  }
}
