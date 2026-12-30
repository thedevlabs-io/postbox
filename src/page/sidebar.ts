// ABOUTME: The script of the sidebar: collections or history, a filter, and what a row does.
// ABOUTME: It keeps which folders are closed. What was typed in the filter is not kept anywhere.

import type { SidebarAction, SidebarPageMessage, SidebarState, ToSidebarPage } from "../ui/messages";
import { button, el, h, host, isMac, tabList } from "./dom";
import { collectionNodes, historyNodes } from "./sidebar/nodes";
import { openMenu, Tree } from "./sidebar/tree";

type Mode = "collections" | "history";
interface Kept {
  mode: Mode;
  closed: string[];
}

const post = (message: SidebarPageMessage): void => host.postMessage(message);
const act = (action: SidebarAction, id?: string): void => post({ type: "do", action, id });

const kept: Kept = { mode: "collections", closed: [], ...(host.getState() as Partial<Kept> | undefined) };
const keep = (): void => host.setState(kept);

let state: SidebarState | undefined;
const filter = el<HTMLInputElement>("filter");
const list = el("list");

const tree = new Tree(
  list,
  {
    open: (id) => act(kept.mode === "history" ? "openCall" : "openRequest", id),
    key: (id, event) => {
      const isDelete = event.key === "Delete" || (isMac && event.metaKey && event.key === "Backspace");
      if (id.startsWith("day ") || (!isDelete && event.key !== "F2")) {
        return false;
      }
      if (kept.mode === "history") {
        if (isDelete) {
          act("deleteCall", id);
        }
      } else {
        act(isDelete ? "delete" : "rename", id);
      }
      return true;
    },
    folded: (closed) => {
      kept.closed = closed;
      keep();
    },
  },
  kept.closed
);

function emptyState(title: string, text: string, ...buttons: HTMLElement[]): HTMLElement {
  return h("div", { class: "empty-state" }, h("strong", {}, title), h("p", {}, text), ...buttons);
}

function render(): void {
  if (!state) {
    return;
  }
  const typed = filter.value.trim();
  const isHistory = kept.mode === "history";
  const hadFocus = list.contains(document.activeElement);
  const nodes = (isHistory ? historyNodes : collectionNodes)(state, typed, act);
  el("foot").hidden = !isHistory || state.history.length === 0;
  list.setAttribute("aria-labelledby", `tab-${kept.mode}`);
  filter.placeholder = isHistory ? "Filter history" : "Filter collections";
  if (nodes.length > 0) {
    tree.render(isHistory ? "History" : "Collections", nodes, typed !== "");
  } else if (typed !== "") {
    list.replaceChildren(emptyState("No match", `Nothing here has "${typed}" in it.`));
  } else if (isHistory) {
    list.replaceChildren(emptyState("No calls yet", "Every call that you send is listed here, without the values of your secrets."));
  } else {
    list.replaceChildren(
      emptyState(
        "No collections yet",
        "A collection holds requests that belong together, and the variables that they use.",
        button("Create a collection", () => act("newCollection"), { class: "primary" })
      )
    );
  }
  // The last row is gone, so there is none that could take the focus.
  if (hadFocus && nodes.length === 0 && document.hasFocus()) {
    filter.focus();
  }
}

function sayResults(): void {
  const found = list.querySelectorAll(".request").length;
  el("said").textContent = filter.value.trim() === "" ? "" : `${found} found`;
}

const selectTab = tabList(document.querySelector<HTMLElement>(".switcher") as HTMLElement, (name) => {
  kept.mode = name as Mode;
  keep();
  // It belongs to the list that it was typed for.
  filter.value = "";
  render();
  list.scrollTop = 0;
});
selectTab(kept.mode);

el("new").addEventListener("click", (event) => {
  event.stopPropagation();
  openMenu(el("new"));
  // When the menu closes, the page gets the focus back, but not the button.
  const back = (): void => void (document.activeElement === document.body && el("new").focus());
  window.addEventListener("focus", back, { once: true });
});
el("import").addEventListener("click", () => act("import"));
el("clear").addEventListener("click", () => act("clearHistory"));
filter.addEventListener("input", () => {
  render();
  sayResults();
});
filter.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    tree.focusFirst();
  } else if (event.key === "Escape" && filter.value !== "") {
    filter.value = "";
    render();
    sayResults();
  }
});
// A right click beside a row has no menu, and not the one for cut, copy and paste.
document.body.dataset.vscodeContext = JSON.stringify({ preventDefaultContextMenuItems: true });

window.addEventListener("message", ({ data }) => {
  const message = data as ToSidebarPage;
  if (message.type === "state") {
    const { activeId } = message.state;
    const isOther = activeId !== undefined && activeId !== state?.activeId;
    ({ state } = message);
    render();
    if (isOther && kept.mode === "collections") {
      tree.reveal(activeId);
    }
  }
});
post({ type: "ready" });
