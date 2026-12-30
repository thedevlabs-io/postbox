// ABOUTME: The script of the Variables tab: a table of names and values that is saved as a whole.
// ABOUTME: The one page that has secret values. They stay in password fields until someone asks to see one.

import type { Variable } from "../core/types";
import { applyEdits } from "../core/variableEdits";
import type { VariablesPageData } from "../ui/messages";
import { el, h, hasMod, host, icon, iconButton, MOD, pageData } from "./dom";

const { scopeId, scopes, variables: given } = pageData<VariablesPageData>();
let variables: Variable[] = given;
// What is saved, as far as this page knows. Only the edits after it are saved,
// because another window can change the same variables.
let loaded = structuredClone(variables);
let isDirty = false;

const rows = el("rows");
const saveButton = el<HTMLButtonElement>("save");

function setDirty(on: boolean): void {
  isDirty = on;
  el("dirty").textContent = on ? "Unsaved changes" : "";
  // Not `disabled`: that would take the focus away from whoever just pressed it.
  saveButton.setAttribute("aria-disabled", String(!on));
}

function valueCell(variable: Variable): { cell: HTMLElement; mask: () => void } {
  const input = h("input", { attributes: { "aria-label": "Value", autocomplete: "off" } });
  input.spellcheck = false;
  const eye = h("button", { class: "icon eye" });
  const show = (isShown: boolean): void => {
    input.type = isShown ? "text" : "password";
    eye.replaceChildren(icon(isShown ? "eyeOff" : "eye"));
    eye.title = isShown ? "Hide this value" : "Show this value";
    eye.setAttribute("aria-label", eye.title);
  };
  const mask = (): void => {
    show(!variable.secret);
    input.placeholder = variable.secret ? "No value here. Type it to use it" : "Value";
    eye.classList.toggle("blank", !variable.secret);
  };
  // Before the value is in it.
  mask();
  input.value = variable.value;
  input.addEventListener("input", () => {
    variable.value = input.value;
    setDirty(true);
  });
  eye.addEventListener("click", () => show(input.type === "password"));
  return { cell: h("div", { class: "valwrap" }, input, eye), mask };
}

function rowOf(variable: Variable): HTMLElement {
  const name = h("input", { attributes: { "aria-label": "Name", placeholder: "Name", autocomplete: "off" } });
  name.spellcheck = false;
  name.value = variable.key;
  name.addEventListener("input", () => {
    variable.key = name.value;
    setDirty(true);
  });
  const { cell, mask } = valueCell(variable);
  const secret = h("input", { attributes: { type: "checkbox", role: "switch", "aria-label": "Secret" } });
  secret.checked = variable.secret;
  secret.addEventListener("change", () => {
    variable.secret = secret.checked;
    mask();
    setDirty(true);
  });
  const remove = iconButton("close", "Delete variable", () => {
    const at = variables.indexOf(variable);
    variables.splice(at, 1);
    rows.children[at].remove();
    fields()[at]?.[0].focus();
    setDirty(true);
  });
  remove.classList.add("x");
  return h(
    "tr",
    { class: "row" },
    h("td", { class: "key" }, name),
    h("td", {}, cell),
    h(
      "td",
      { class: "secret" },
      h("label", { class: "switch", title: "Keep it in VS Code's secret storage and out of exports" }, secret, h("span", { class: "slider" }))
    ),
    h("td", { class: "act" }, remove)
  );
}

/** The empty row at the end. It counts from the first key on, and then there is another one. */
function freeRow(): HTMLElement {
  const variable: Variable = { key: "", value: "", secret: false };
  const row = rowOf(variable);
  row.classList.add("free");
  row.addEventListener(
    "input",
    () => {
      row.classList.remove("free");
      variables.push(variable);
      rows.append(freeRow());
    },
    { once: true, capture: true }
  );
  return row;
}

const render = (): void => rows.replaceChildren(...variables.map(rowOf), freeRow());

const fields = (): HTMLInputElement[][] =>
  [...rows.children].map((row) => [...row.querySelectorAll("input")]);

/** `render` builds every field anew, so the cursor goes back to the variable it was in. */
function replaceRows(next: Variable[]): void {
  const field = document.hasFocus() ? (document.activeElement as HTMLInputElement) : undefined;
  const index = field ? fields().findIndex((row) => row.includes(field)) : -1;
  const isFree = index >= 0 && index === variables.length;
  const before = variables.at(index);
  const column = field ? (fields()[index]?.indexOf(field) ?? 0) : 0;
  variables = next;
  render();
  if (!field || index < 0) {
    return;
  }
  const now = before && next.includes(before) ? before : next.find((one) => one.key === before?.key);
  const target = fields()[isFree || !now ? next.length : next.indexOf(now)]?.[column];
  target?.focus();
  if (target && target.type !== "checkbox") {
    target.setSelectionRange(field.selectionStart, field.selectionEnd);
  }
}

function save(): void {
  if (isDirty) {
    host.postMessage({ type: "save", loaded, variables, scopeId });
    setDirty(false);
  }
}

function leaveFor(id: string): void {
  save();
  host.postMessage({ type: "switch", scopeId: id });
}

type Message =
  | { type: "leave"; scopeId: string; to: string }
  | { type: "unsaved"; scopeId: string }
  | { type: "saved"; scopeId: string; variables: Variable[] };

window.addEventListener("message", ({ data }) => {
  const message = data as Message;
  if (message.scopeId !== scopeId) {
    return;
  }
  if (message.type === "leave") {
    leaveFor(message.to);
  } else if (message.type === "unsaved") {
    setDirty(true);
  } else if (message.type === "saved") {
    const merged = applyEdits(loaded, variables, message.variables);
    loaded = structuredClone(message.variables);
    if (JSON.stringify(merged) !== JSON.stringify(variables)) {
      replaceRows(merged);
    }
  }
});

const scope = el<HTMLSelectElement>("scope");
for (const { id, name } of scopes) {
  scope.append(new Option(name, id, id === scopeId, id === scopeId));
}
scope.addEventListener("change", () => leaveFor(scope.value));
saveButton.title = `Save (${MOD}+S)`;
saveButton.addEventListener("click", save);
window.addEventListener("keydown", (event) => {
  if (hasMod(event) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    save();
  }
});
/** Enter goes to the name in the next row, so a list can be typed straight through. */
rows.addEventListener("keydown", (event) => {
  const at = fields().findIndex((row) => row.includes(event.target as HTMLInputElement));
  if (event.key === "Enter" && !hasMod(event) && !event.isComposing && at >= 0) {
    event.preventDefault();
    fields()[at + 1]?.[0].focus();
  }
});

render();
host.postMessage({ type: "ready" });
