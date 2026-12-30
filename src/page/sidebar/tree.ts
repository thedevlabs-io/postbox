// ABOUTME: A tree with the keyboard of VS Code's own: arrows, Home, End, Enter, and typing the first letters.
// ABOUTME: Its rows come from nodes.ts. The menu of a row is VS Code's, opened by right click, "…" or Shift+F10.

import { bringIntoView, h, icon, iconButton } from "../dom";

export interface TreeNode {
  id: string;
  /** What a screen reader says, and what typing letters looks for. */
  name: string;
  title?: string;
  className?: string;
  /** What is in the row, after the arrow of a folder. */
  content: HTMLElement[];
  tools: HTMLElement[];
  /** VS Code gives this to the commands of the menu. Without it the row has no menu. */
  context?: Record<string, string>;
  /** A folder has them, also when it is empty. */
  children?: TreeNode[];
  /** Said inside of an empty folder. */
  none?: string;
  isSelected?: boolean;
}

export interface TreeHost {
  open(id: string): void;
  /** Returns whether the key did something. */
  key(id: string, event: KeyboardEvent): boolean;
  /** The folders that are closed changed. */
  folded(closed: string[]): void;
}

/** Opens the menu that VS Code has for the element. It asks for one like a right click does. */
export function openMenu(of: Element): void {
  const { left, bottom } = of.getBoundingClientRect();
  of.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: left, clientY: bottom }));
}

const TYPING_PAUSE = 800;

export class Tree {
  private readonly closed: Set<string>;
  private nodes: TreeNode[] = [];
  /** While something is filtered, every folder with a result is open. */
  private isFiltered = false;
  private currentId: string | undefined;
  private hadFocus = false;
  private typed = "";
  private typedAt = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly events: TreeHost,
    closed: string[]
  ) {
    this.closed = new Set(closed);
    host.addEventListener("click", (event) => {
      const item = this.itemOf(event.target);
      if (item && !(event.target as Element).closest("button")) {
        this.focus(item);
        this.activate(item);
      }
    });
    host.addEventListener("keydown", (event) => this.onKey(event));
    host.addEventListener("focusin", ({ target }) => {
      const item = this.itemOf(target);
      if (item) {
        this.setCurrent(item);
        this.hadFocus = true;
      }
    });
    host.addEventListener("focusout", ({ relatedTarget }) => {
      // Without a next one the page itself lost the focus, for example to the menu of a row.
      if (relatedTarget) {
        this.hadFocus = false;
      }
    });
    // When the menu closes, VS Code gives the focus back to the page, but not to the row.
    window.addEventListener("focus", () => {
      if (this.hadFocus && document.activeElement === document.body) {
        this.focus(this.current);
      }
    });
  }

  render(name: string, nodes: TreeNode[], isFiltered: boolean): void {
    const hadFocus = this.host.contains(document.activeElement);
    const { scrollTop } = this.host;
    const before = this.visible.findIndex((item) => item.dataset.id === this.currentId);
    this.nodes = nodes;
    this.isFiltered = isFiltered;
    this.host.replaceChildren(
      h("ul", { attributes: { role: "tree", "aria-label": name } }, ...nodes.map((node) => this.item(node, 1)))
    );
    this.host.scrollTop = scrollTop;
    const items = this.visible;
    const current =
      items.find((item) => item.dataset.id === this.currentId) ??
      // The row is gone, so the one that took its place is next.
      items[Math.min(before, items.length - 1)] ??
      items.find((item) => item.ariaSelected === "true") ??
      items.at(0);
    if (current) {
      this.setCurrent(current);
      // Never out of another page. There, the listener for "focus" brings it back.
      if (hadFocus && document.hasFocus()) {
        current.focus({ preventScroll: true });
      }
    }
  }

  /** Opens the folder around it, and scrolls to it. */
  reveal(id: string): void {
    const parent = this.nodes.find(({ children }) => children?.some((node) => node.id === id));
    if (parent) {
      this.fold(parent.id, false);
    }
    const item = this.visible.find((one) => one.dataset.id === id);
    if (item) {
      this.setCurrent(item);
      this.show(item);
    }
  }

  focusFirst(): void {
    this.focus(this.visible.at(0));
  }

  private item(node: TreeNode, level: number): HTMLElement {
    const { id, name, title, className, content, tools, context, children, none, isSelected } = node;
    const isOpen = this.isFiltered || !this.closed.has(id);
    const menu = context && iconButton("more", `More for ${name}`, () => openMenu(menuButton()));
    const row = h(
      "div",
      { class: "row", title: title ?? "" },
      children && h("span", { class: "chevron" }, icon("chevron")),
      ...content,
      h("span", { class: "tools" }, ...tools, menu)
    );
    const menuButton = (): Element => menu ?? row;
    const item = h(
      "li",
      { class: className, tabIndex: -1, attributes: { role: "treeitem", "aria-label": name, "aria-level": String(level), "data-id": id, "data-name": name.toLowerCase() } },
      row,
      children &&
        h(
          "ul",
          { hidden: !isOpen, attributes: { role: "group" } },
          ...children.map((child) => this.item(child, level + 1)),
          children.length === 0 && none !== undefined && h("li", { class: "none", attributes: { role: "none" } }, none)
        )
    );
    if (children) {
      item.setAttribute("aria-expanded", String(isOpen));
    } else {
      item.setAttribute("aria-selected", String(Boolean(isSelected)));
    }
    if (context) {
      // On the row: a menu that is asked for inside of it takes the nearest one.
      row.dataset.vscodeContext = JSON.stringify({ ...context, preventDefaultContextMenuItems: true });
    }
    // Only those of the current row can be reached with Tab, see `setCurrent`.
    row.querySelectorAll("button").forEach((one) => (one.tabIndex = -1));
    return item;
  }

  private itemOf(target: EventTarget | null): HTMLElement | undefined {
    return (target as Element | null)?.closest<HTMLElement>("[role=treeitem]") ?? undefined;
  }

  private get current(): HTMLElement | undefined {
    return this.visible.find((item) => item.tabIndex === 0);
  }

  private get visible(): HTMLElement[] {
    return [...this.host.querySelectorAll<HTMLElement>("[role=treeitem]")].filter((item) => !item.closest("[hidden]"));
  }

  private setCurrent(item: HTMLElement): void {
    const reach = (one: Element, isCurrent: boolean): void => {
      (one as HTMLElement).tabIndex = isCurrent ? 0 : -1;
      one.querySelectorAll<HTMLElement>(":scope > .row button").forEach((button) => (button.tabIndex = isCurrent ? 0 : -1));
    };
    this.host.querySelectorAll("[role=treeitem][tabindex='0']").forEach((one) => reach(one, false));
    reach(item, true);
    this.currentId = item.dataset.id;
  }

  private focus(item: HTMLElement | undefined): void {
    if (item) {
      item.focus({ preventScroll: true });
      this.show(item);
    }
  }

  /** Its own row, and not all that is in a folder. */
  private show(item: HTMLElement): void {
    bringIntoView(item.querySelector(".row") ?? item, this.host);
  }

  private activate(item: HTMLElement): void {
    const { id = "" } = item.dataset;
    if (item.ariaExpanded === null) {
      this.events.open(id);
    } else {
      this.fold(id, item.ariaExpanded === "true");
    }
  }

  private fold(id: string, isClosed: boolean): void {
    const item = this.host.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    const group = item?.querySelector<HTMLElement>(":scope > ul");
    if (item && group) {
      item.setAttribute("aria-expanded", String(!isClosed));
      group.hidden = isClosed;
      // What opens for a filter is no choice.
      if (!this.isFiltered) {
        this.closed[isClosed ? "add" : "delete"](id);
        this.events.folded([...this.closed]);
      }
    }
  }

  private onKey(event: KeyboardEvent): void {
    const item = this.itemOf(event.target);
    // A button in the row has its own Enter and Space.
    if (!item || event.target !== item || event.isComposing) {
      return;
    }
    const isPlain = !event.metaKey && !event.ctrlKey && !event.altKey;
    if (this.events.key(item.dataset.id ?? "", event) || (isPlain && this.move(item, event))) {
      event.preventDefault();
    }
  }

  private move(item: HTMLElement, { key, shiftKey }: KeyboardEvent): boolean {
    const items = this.visible;
    const at = items.indexOf(item);
    switch (key) {
      case "ArrowDown":
        this.focus(items[at + 1]);
        return true;
      case "ArrowUp":
        this.focus(items[at - 1]);
        return true;
      case "Home":
        this.focus(items[0]);
        return true;
      case "End":
        this.focus(items.at(-1));
        return true;
      case "ArrowRight":
        if (item.ariaExpanded === "false") {
          this.activate(item);
        } else if (item.ariaExpanded === "true" && item.contains(items[at + 1] ?? null)) {
          this.focus(items[at + 1]);
        }
        return true;
      case "ArrowLeft":
        if (item.ariaExpanded === "true") {
          this.activate(item);
        } else {
          this.focus(this.itemOf(item.parentElement));
        }
        return true;
      case "Enter":
      case " ":
        this.activate(item);
        return true;
      case "ContextMenu":
      case "F10":
        if (key === "ContextMenu" || shiftKey) {
          openMenu(item.querySelector(".row") ?? item);
          return true;
        }
        return false;
    }
    return key.length === 1 && this.find(items, at, key);
  }

  /** Goes to the next row that starts with what was typed just now. */
  private find(items: HTMLElement[], at: number, letter: string): boolean {
    const now = Date.now();
    this.typed = (now - this.typedAt < TYPING_PAUSE ? this.typed : "") + letter.toLowerCase();
    this.typedAt = now;
    // The first letter goes on from here. More of them can still mean this row.
    const from = this.typed.length > 1 ? at : at + 1;
    this.focus(
      [...items.slice(from), ...items.slice(0, from)].find((item) => item.dataset.name?.startsWith(this.typed))
    );
    return true;
  }
}
