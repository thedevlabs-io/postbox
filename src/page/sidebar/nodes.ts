// ABOUTME: Turns collections and recorded calls into the rows of the tree, and keeps those that match the filter.
// ABOUTME: The contexts name what the menus in package.json ask for.

import type { Method } from "../../core/types";
import type { SidebarAction, SidebarCall, SidebarCollection, SidebarRequest, SidebarState } from "../../ui/messages";
import { h, iconButton } from "../dom";
import type { TreeNode } from "./tree";

export type Do = (action: SidebarAction, id?: string) => void;

const SHORT: Partial<Record<Method, string>> = { DELETE: "DEL", OPTIONS: "OPT" };

const methodLabel = (method: Method): HTMLElement =>
  h("span", { class: `method m-${method}` }, SHORT[method] ?? method);

const text = (content: string): HTMLElement => h("span", { class: "text" }, content);

/** Every word has to be somewhere in it. */
export function matches(filter: string, ...texts: string[]): boolean {
  const all = texts.join(" ").toLowerCase();
  return filter.toLowerCase().split(/\s+/).every((word) => all.includes(word));
}

function requestNode({ id, name, method, url }: SidebarRequest, activeId: string | undefined): TreeNode {
  return {
    id,
    name: `${name}, ${method}`,
    title: url ? `${name}\n${method} ${url}` : name,
    className: "request",
    content: [methodLabel(method), text(name)],
    tools: [],
    context: { webviewSection: "request", requestId: id },
    isSelected: id === activeId,
  };
}

export function collectionNodes({ collections, activeId }: SidebarState, filter: string, act: Do): TreeNode[] {
  const node = ({ id, name, requests }: SidebarCollection): TreeNode | undefined => {
    // The name of a collection finds all that is in it.
    const isNamed = matches(filter, name);
    const found = requests.filter((one) => isNamed || matches(filter, one.name, one.method, one.url));
    if (!isNamed && found.length === 0) {
      return undefined;
    }
    return {
      id,
      name,
      className: "collection",
      content: [text(name)],
      tools: [iconButton("plus", `Add a request to ${name}`, () => act("newRequest", id))],
      context: { webviewSection: "collection", spaceId: id },
      children: found.map((one) => requestNode(one, activeId)),
      none: "No requests yet",
    };
  };
  return collections.map(node).filter((one) => one !== undefined);
}

function dayOf(at: number, now: Date): string {
  const day = new Date(at).toDateString();
  if (day === now.toDateString()) {
    return "Today";
  }
  if (day === new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString()) {
    return "Yesterday";
  }
  const isThisYear = new Date(at).getFullYear() === now.getFullYear();
  return new Date(at).toLocaleDateString("en", { month: "long", day: "numeric", year: isThisYear ? undefined : "numeric" });
}

function callNode({ id, at, method, name, url, status }: SidebarCall, act: Do): TreeNode {
  const time = new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const outcome = status === undefined ? "Failed" : String(status);
  const isOk = status !== undefined && status < 400;
  return {
    id,
    name: `${method} ${url}, ${outcome}, ${time}`,
    title: `${name}, ${time}\n${method} ${url}\n${outcome}`,
    className: "request",
    content: [
      methodLabel(method),
      text(url.replace(/^https?:\/\//, "")),
      h("span", { class: isOk ? "meta" : "meta bad" }, outcome),
    ],
    tools: [iconButton("again", "Run again", () => act("runAgain", id))],
    context: { webviewSection: "call", entryId: id },
  };
}

export function historyNodes({ history }: SidebarState, filter: string, act: Do, now = new Date()): TreeNode[] {
  const days = new Map<string, TreeNode[]>();
  for (const call of history) {
    if (matches(filter, call.name, call.method, call.url, String(call.status ?? "Failed"))) {
      const day = dayOf(call.at, now);
      days.set(day, [...(days.get(day) ?? []), callNode(call, act)]);
    }
  }
  return [...days].map(([day, children]) => ({
    id: `day ${day}`,
    name: day,
    className: "day",
    content: [text(day)],
    tools: [],
    children,
  }));
}
