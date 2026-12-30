// ABOUTME: Colours the {{variables}} in a field in place, and says on hover what each one stands for.
// ABOUTME: The page has no value of a secret, so the card can only say where it is kept.

import { TOKEN, type KnownVariable } from "../core/vars";
import { h } from "./dom";

export function namesIn(text: string): string[] {
  return [...new Set([...text.matchAll(TOKEN)].map(([, name]) => name))];
}

export class Variables {
  private known = new Map<string, KnownVariable>();
  private readonly paints = new WeakMap<Element, () => void>();
  private readonly card = h("div", { class: "var-card", id: "var-card", hidden: true, attributes: { role: "tooltip" } });

  constructor(private collection = "") {
    document.body.append(this.card);
    document.addEventListener("keydown", (event) => event.key === "Escape" && this.hide());
    document.addEventListener("scroll", () => this.hide(), true);
  }

  set(collection: string, variables: KnownVariable[]): void {
    this.collection = collection;
    this.known = new Map(variables.map((one) => [one.name, one]));
    document.querySelectorAll(".var-field input").forEach((input) => this.paints.get(input)?.());
  }

  /** The names in it that are not defined, or are a secret without a value here. */
  unknownIn(text: string): string[] {
    return namesIn(text).filter((name) => !this.hasValue(name));
  }

  private hasValue(name: string): boolean {
    const known = this.known.get(name);
    return known !== undefined && !known.isBlank;
  }

  /** Puts `input` into a frame that colours its text. Call `paint` after setting its value. */
  field(input: HTMLInputElement): { frame: HTMLElement; paint: () => void } {
    const text = h("span");
    const frame = h("span", { class: "var-field painted" }, h("span", { class: "var-paint", attributes: { "aria-hidden": "true" } }, text));
    // Does nothing for an input that is in no page yet.
    input.replaceWith(frame);
    frame.append(input);

    const paint = (): void => {
      const pieces: (Node | string)[] = [];
      let at = 0;
      for (const match of input.value.matchAll(TOKEN)) {
        const isKnown = this.hasValue(match[1]);
        const variable = h("span", { class: isKnown ? "var-known" : "var-unknown", attributes: { "data-name": match[1] } }, match[0]);
        pieces.push(input.value.slice(at, match.index), variable);
        at = match.index + match[0].length;
      }
      text.replaceChildren(...pieces, input.value.slice(at));
      input.setAttribute("aria-invalid", String(this.unknownIn(input.value).length > 0));
      follow();
    };
    const follow = (): void => void (text.scrollLeft = input.scrollLeft);
    // The text of a field lies above the colours, so the pointer never meets a coloured part itself.
    const variableAt = (x: number): HTMLElement | undefined =>
      [...text.querySelectorAll<HTMLElement>("[data-name]")].find((one) => {
        const { left, right } = one.getBoundingClientRect();
        return x >= left && x <= right;
      });
    input.addEventListener("input", paint);
    input.addEventListener("scroll", follow);
    // A browser scrolls a field back to its start when it is left.
    input.addEventListener("blur", () => {
      requestAnimationFrame(follow);
      this.hide();
    });
    input.addEventListener("mousemove", ({ clientX }) => this.show(variableAt(clientX), input));
    input.addEventListener("mouseleave", () => this.hide());
    // The same card for the keyboard: when the cursor stands in a variable.
    input.addEventListener("keyup", (event) => {
      if (/^(Arrow|Home|End)/.test(event.key)) {
        const at = input.selectionStart ?? 0;
        const match = [...input.value.matchAll(TOKEN)].findIndex((one) => at > one.index && at < one.index + one[0].length);
        this.show(text.querySelectorAll<HTMLElement>("[data-name]")[match], input);
      }
    });
    input.addEventListener("input", () => this.hide());
    this.paints.set(input, paint);
    paint();
    return { frame, paint };
  }

  private show(variable: HTMLElement | undefined, input: HTMLInputElement): void {
    const name = variable?.dataset.name;
    if (!variable || !name) {
      this.hide();
      return;
    }
    if (!this.card.hidden && this.card.dataset.name === name) {
      return;
    }
    const known = this.known.get(name);
    const rows: [string, Node | string][] = known
      ? [
          ["Scope", known.isGlobal ? "Global" : `Collection: ${this.collection}`],
          ["Value", valueOf(known)],
        ]
      : [["Value", h("span", { class: "bad" }, "Not defined in this collection or globally")]];
    this.card.replaceChildren(
      h("div", { class: "mono" }, name),
      h("dl", {}, ...rows.flatMap(([term, value]) => [h("dt", {}, term), h("dd", {}, value)]))
    );
    this.card.dataset.name = name;
    this.card.hidden = false;
    input.setAttribute("aria-describedby", this.card.id);
    const field = input.getBoundingClientRect();
    const { left } = variable.getBoundingClientRect();
    const { width, height } = this.card.getBoundingClientRect();
    const fitsBelow = field.bottom + 6 + height < window.innerHeight;
    this.card.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
    this.card.style.top = `${fitsBelow ? field.bottom + 6 : Math.max(8, field.top - height - 6)}px`;
  }

  private hide(): void {
    if (!this.card.hidden) {
      this.card.hidden = true;
      document.querySelectorAll("[aria-describedby=var-card]").forEach((one) => one.removeAttribute("aria-describedby"));
    }
  }
}

function valueOf({ isSecret, isBlank, value }: KnownVariable): Node | string {
  if (isBlank) {
    return h("span", { class: "bad" }, "Secret without a value here. Enter it again under Variables.");
  }
  if (isSecret) {
    return "Secret. It is kept in VS Code's secret storage and not shown here.";
  }
  return value ? h("span", { class: "mono" }, value) : h("span", { class: "muted" }, "Empty");
}
