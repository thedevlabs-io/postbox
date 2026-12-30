// ABOUTME: The first line of the request tab: collection and name, the save state, and the Code menu.
// ABOUTME: A click on the name lets you rename it in place.

import type { Target } from "../../core/codegen";
import { el } from "../dom";

export class NameLine {
  private readonly name = el<HTMLButtonElement>("name");
  private readonly edit = el<HTMLInputElement>("name-edit");
  private readonly menu = el("code-menu");
  private readonly code = el<HTMLButtonElement>("code");

  constructor(rename: (name: string) => void, copy: (target: Target) => void) {
    const leave = (saves: boolean, focuses: boolean): void => {
      // Hiding the field makes it lose the focus, which ends here again.
      if (this.edit.hidden) {
        return;
      }
      const typed = this.edit.value.trim();
      this.show(false);
      if (saves && typed !== "" && typed !== this.name.textContent) {
        this.name.textContent = typed;
        rename(typed);
      }
      if (focuses) {
        this.name.focus();
      }
    };
    this.name.addEventListener("click", () => {
      this.edit.value = this.name.textContent ?? "";
      this.show(true);
      this.edit.focus();
      this.edit.select();
    });
    this.edit.addEventListener("blur", () => leave(true, false));
    this.edit.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        // With Ctrl or Cmd it also sends, see request.ts.
        event.preventDefault();
        leave(true, true);
      } else if (event.key === "Escape") {
        leave(false, true);
      }
    });
    this.wireMenu(copy);
  }

  set place({ collection, name }: { collection: string; name: string }) {
    el("collection").textContent = collection;
    el("collection").title = collection;
    this.name.textContent = name;
  }

  set state(text: string) {
    const saved = el("saved");
    if (saved.textContent !== text) {
      saved.textContent = text;
      saved.classList.toggle("bad", text === "Not saved");
    }
  }

  private show(isEditing: boolean): void {
    this.edit.hidden = !isEditing;
    this.name.hidden = isEditing;
  }

  private wireMenu(copy: (target: Target) => void): void {
    const items = [...this.menu.querySelectorAll<HTMLButtonElement>("[role=menuitem]")];
    const open = (isOpen: boolean): void => {
      this.menu.hidden = !isOpen;
      this.code.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        items[0].focus();
      }
    };
    this.code.addEventListener("click", () => open(this.menu.hidden));
    this.code.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        open(true);
      }
    });
    items.forEach((item, at) => {
      item.tabIndex = -1;
      item.addEventListener("click", () => {
        open(false);
        this.code.focus();
        copy(item.dataset.target as Target);
      });
      item.addEventListener("keydown", (event) => {
        const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
        if (to !== undefined) {
          event.preventDefault();
          items[(to + items.length) % items.length].focus();
        } else if (event.key === "Escape") {
          open(false);
          this.code.focus();
        }
      });
    });
    this.menu.addEventListener("focusout", (event) => {
      const to = event.relatedTarget as Node | null;
      if (!this.menu.contains(to) && to !== this.code) {
        open(false);
      }
    });
  }
}
