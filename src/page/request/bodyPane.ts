// ABOUTME: The Body tab: none, form fields, or raw text as JSON or plain text.
// ABOUTME: Changing the kind keeps what was typed for the others.

import type { BodyMode } from "../../core/types";
import { prettyJson, textOf } from "../../core/pretty";
import { el, formatBytes } from "../dom";
import type { Editor, Part } from "./editor";
import { RowsTable } from "./rowsTable";

const FORMAT_FAILED = "It can't be formatted, because it is not valid JSON.";

export class BodyPane implements Part {
  private readonly text = el<HTMLTextAreaElement>("body-text");
  private readonly rawType = el<HTMLSelectElement>("rawtype");
  private readonly radios = [...document.querySelectorAll<HTMLInputElement>("[name=bodymode]")];
  private readonly form: RowsTable;
  private failure = "";

  constructor(private readonly editor: Editor) {
    this.form = new RowsTable(el("form"), el<HTMLButtonElement>("form-bulk"), "field", editor.variables, () => editor.changed());
    const choose = (): void => {
      const checked = this.radios.find((radio) => radio.checked)?.value;
      const mode = checked === "raw" ? this.rawType.value : checked;
      editor.request.body.mode = (mode ?? "none") as BodyMode;
      this.failure = "";
      editor.changed();
    };
    [...this.radios, this.rawType].forEach((control) => control.addEventListener("change", choose));
    this.text.addEventListener("input", () => {
      editor.request.body.text = this.text.value;
      this.failure = "";
      editor.changed();
    });
    el("format").addEventListener("click", () => this.format());
  }

  load(): void {
    const { mode, text, form } = this.editor.request.body;
    const shown = mode === "json" || mode === "text" ? "raw" : mode;
    this.radios.forEach((radio) => (radio.checked = radio.value === shown));
    if (shown === "raw") {
      this.rawType.value = mode;
    }
    // Setting it moves the cursor, also when it is the same.
    if (this.text.value !== text) {
      this.text.value = text;
    }
    this.form.show(form);
  }

  paint(): void {
    const { method, body } = this.editor.request;
    const isRaw = body.mode === "json" || body.mode === "text";
    el("body-none").hidden = body.mode !== "none";
    el("body-editor").hidden = !isRaw;
    el("form").hidden = body.mode !== "form";
    el("form-bulk").hidden = body.mode !== "form";
    el("format").hidden = body.mode !== "json";
    this.rawType.hidden = !isRaw;
    el("body-hint").hidden = body.mode === "none" || (method !== "GET" && method !== "HEAD");
    const unknown = this.editor.variables.unknownIn(body.text);
    const names = unknown.map((name) => `{{${name}}}`).join(", ");
    const note = el("body-note");
    note.textContent = this.failure || (names && `No value for: ${names}`);
    note.classList.toggle("bad", note.textContent !== "");
    const bytes = new TextEncoder().encode(body.text).length;
    el("body-size").textContent = bytes > 0 ? formatBytes(bytes) : "";
  }

  private format(): void {
    const { body } = this.editor.request;
    // Not with `JSON.stringify`, which would round a long number.
    const lines = prettyJson(body.text);
    if (lines) {
      body.text = lines.map(textOf).join("\n");
      this.text.value = body.text;
    } else {
      this.failure = FORMAT_FAILED;
    }
    this.editor.changed();
  }
}
