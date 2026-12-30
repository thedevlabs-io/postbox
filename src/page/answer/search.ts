// ABOUTME: The search bar over the body of an answer.
// ABOUTME: Enter goes to the next place, Shift+Enter to the one before, and Escape closes it.

import { h, iconButton } from "../dom";
import type { CodeView, Match } from "./codeView";

export class Search {
  private readonly input = h("input", {
    attributes: { "aria-label": "Search in the body", placeholder: "Search in the body", spellcheck: "false", autocomplete: "off" },
  });
  private readonly count = h("span", { class: "hint", attributes: { role: "status" } });
  readonly element = h(
    "div",
    { class: "search", hidden: true, attributes: { role: "search" } },
    this.input,
    this.count,
    iconButton("up", "Previous (Shift+Enter)", () => this.go(-1)),
    iconButton("down", "Next (Enter)", () => this.go(1)),
    iconButton("close", "Close the search (Escape)", () => this.close())
  );
  private matches: Match[] = [];
  private at = -1;

  constructor(
    private readonly code: CodeView,
    private readonly onClose: () => void
  ) {
    this.input.addEventListener("input", () => this.run());
    this.element.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        this.close();
      } else if (event.key === "Enter" && event.target === this.input && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        this.go(event.shiftKey ? -1 : 1);
      }
    });
  }

  open(): void {
    this.element.hidden = false;
    this.input.focus();
    this.input.select();
    this.run();
  }

  /** The lines are new, so the places are too. */
  again(): void {
    if (!this.element.hidden) {
      this.run(false);
    }
  }

  close(): void {
    this.element.hidden = true;
    this.code.search("");
    this.onClose();
  }

  private run(reveals = true): void {
    this.matches = this.code.search(this.input.value);
    this.at = -1;
    if (reveals && this.matches.length > 0) {
      this.go(1);
    } else {
      this.tell();
    }
  }

  private go(step: number): void {
    const { length } = this.matches;
    if (length > 0) {
      this.at = (this.at + step + length) % length;
      this.code.reveal(this.matches[this.at]);
    }
    this.tell();
  }

  private tell(): void {
    const { length } = this.matches;
    if (this.input.value === "") {
      this.count.textContent = "";
    } else if (length === 0) {
      this.count.textContent = "Not found";
    } else {
      this.count.textContent = this.at < 0 ? `${length}` : `${this.at + 1} of ${length}`;
    }
  }
}
