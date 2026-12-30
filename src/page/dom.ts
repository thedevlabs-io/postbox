// ABOUTME: Small helpers for the scripts of the pages: elements, icons, sizes and messages to the extension.
// ABOUTME: Text goes in as text. Only our own icons are ever set as markup.

import { ICONS } from "../ui/icons";

interface Host {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

declare function acquireVsCodeApi(): Host;

/** VS Code gives it out once for each page. */
export const host = acquireVsCodeApi();

/** What `pageHtml` was given as data. */
export function pageData<T>(): T {
  return JSON.parse(el("data").textContent ?? "null") as T;
}

export function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`No element "${id}"`);
  }
  return found as T;
}

type Child = Node | string | undefined | false;

export interface Props {
  class?: string;
  title?: string;
  id?: string;
  hidden?: boolean;
  disabled?: boolean;
  tabIndex?: number;
  /** Every other attribute, such as "aria-label" or "data-id". */
  attributes?: Record<string, string>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  { class: className, attributes = {}, ...props }: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  if (className) {
    element.className = className;
  }
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  element.append(...children.filter((child): child is Node | string => Boolean(child)));
  return element;
}

export function icon(name: keyof typeof ICONS): Node {
  const template = document.createElement("template");
  template.innerHTML = ICONS[name];
  return template.content;
}

/** A button that shows only an icon. The label is its name and its tooltip. */
export function iconButton(name: keyof typeof ICONS, label: string, onClick: () => void): HTMLButtonElement {
  const button = h("button", { class: "icon", title: label, attributes: { "aria-label": label } }, icon(name));
  button.addEventListener("click", onClick);
  return button;
}

export function button(label: string, onClick: () => void, props: Props = {}): HTMLButtonElement {
  const element = h("button", props, label);
  element.addEventListener("click", onClick);
  return element;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  return bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

/**
 * Scrolls `scroller` until `target` is in view, or in the middle of it. `scrollIntoView` would
 * also move the page around ours, which VS Code owns.
 */
export function bringIntoView(target: Element, scroller: HTMLElement, isCentred = false): void {
  const { top, bottom } = target.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  if (top < view.top || bottom > view.bottom) {
    if (isCentred) {
      scroller.scrollTop += (top + bottom - view.top - view.bottom) / 2;
    } else {
      scroller.scrollTop += top < view.top ? top - view.top : bottom - view.bottom;
    }
  }
}

export const isMac = navigator.userAgent.includes("Mac");
/** The name of the key that starts a shortcut here. */
export const MOD = isMac ? "Cmd" : "Ctrl";
export const hasMod = (event: KeyboardEvent): boolean => event.metaKey || event.ctrlKey;

/**
 * Arrow keys move along a row of tabs, and Tab leaves it. `open` is told which one is chosen.
 * The buttons name themselves in `data-tab`.
 */
export function tabList(list: HTMLElement, open: (name: string) => void): (name: string) => void {
  const tabs = (): HTMLButtonElement[] =>
    [...list.querySelectorAll<HTMLButtonElement>("[role=tab]")].filter((tab) => !tab.hidden);
  const select = (name: string): void => {
    for (const tab of list.querySelectorAll<HTMLButtonElement>("[role=tab]")) {
      const isOpen = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", String(isOpen));
      tab.tabIndex = isOpen ? 0 : -1;
    }
  };
  const choose = (tab: HTMLButtonElement | undefined): void => {
    if (tab?.dataset.tab) {
      select(tab.dataset.tab);
      open(tab.dataset.tab);
    }
  };
  list.addEventListener("click", (event) =>
    choose((event.target as Element).closest<HTMLButtonElement>("[role=tab]") ?? undefined)
  );
  list.addEventListener("keydown", (event) => {
    const all = tabs();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: all.length - 1 }[event.key];
    if (at >= 0 && to !== undefined) {
      event.preventDefault();
      const next = all[(to + all.length) % all.length];
      next.focus();
      choose(next);
    }
  });
  return select;
}
