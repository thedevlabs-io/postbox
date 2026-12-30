// ABOUTME: Finds what does not fit into a page: cut off, one over the other, or out of reach of the keyboard.
// ABOUTME: It runs in the page, so it uses nothing from outside of itself.

export function findMisfits(): string[] {
  const found = new Set<string>();
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const isShown = (one: Element): boolean =>
    one.checkVisibility({ visibilityProperty: true }) && !one.closest(".visually-hidden");
  const nameOf = (one: Element): string =>
    one.id || one.getAttribute("aria-label") || (one as HTMLElement).title || one.className;
  const around = (one: Element): Element[] => {
    const all: Element[] = [];
    for (let parent = one.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      all.push(parent);
    }
    return all;
  };
  const scrolls = (one: Element, way: "X" | "Y"): boolean => {
    const room = way === "X" ? one.scrollWidth - one.clientWidth : one.scrollHeight - one.clientHeight;
    return room > 1 && /auto|scroll/.test(getComputedStyle(one)[`overflow${way}`]);
  };
  const pageScrolls = getComputedStyle(document.body).overflowY === "visible";

  const { scrollWidth } = document.scrollingElement ?? document.body;
  if (scrollWidth > width) {
    found.add(`the page is ${scrollWidth} wide`);
  }

  const seen: { one: Element; left: number; top: number; right: number; bottom: number }[] = [];
  for (const one of document.querySelectorAll("button, input, select, textarea, [role=treeitem] > .row")) {
    const { left, top, right, bottom } = one.getBoundingClientRect();
    if (!isShown(one) || right === left || Number(getComputedStyle(one.closest(".tools") ?? one).opacity) === 0) {
      continue;
    }
    const parents = around(one);
    if ((left < 0 || right > width + 0.5) && !parents.some((parent) => scrolls(parent, "X"))) {
      found.add(`${nameOf(one)} is outside, from ${left} to ${right}`);
    }
    if ((top < 0 || bottom > height + 0.5) && !pageScrolls && !parents.some((parent) => scrolls(parent, "Y"))) {
      found.add(`${nameOf(one)} is outside, down to ${bottom}`);
    }
    const part = { one, left, top, right, bottom };
    for (const parent of parents) {
      const { overflowX, overflowY } = getComputedStyle(parent);
      const edge = parent.getBoundingClientRect();
      if (overflowX === "hidden" && right > edge.right + 1) {
        found.add(`${nameOf(one)} is cut off`);
      }
      if (overflowX !== "visible" || overflowY !== "visible") {
        part.left = Math.max(part.left, edge.left);
        part.top = Math.max(part.top, edge.top);
        part.right = Math.min(part.right, edge.right);
        part.bottom = Math.min(part.bottom, edge.bottom);
      }
    }
    // What lies over the page on purpose.
    if (!one.closest(".menu, .actions") && part.right - part.left > 1 && part.bottom - part.top > 1) {
      seen.push(part);
    }
  }
  seen.forEach((a, i) => {
    for (const b of seen.slice(i + 1)) {
      const isApart =
        Math.min(a.right, b.right) - Math.max(a.left, b.left) <= 1.5 ||
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 1.5;
      if (!isApart && !a.one.contains(b.one) && !b.one.contains(a.one)) {
        found.add(`${nameOf(a.one)} is over ${nameOf(b.one)}`);
      }
    }
  });

  for (const id of ["send", "save", "vars", "again", "new", "import"]) {
    const one = document.getElementById(id);
    const box = one?.getBoundingClientRect();
    if (one && box && (box.width < 20 || box.right > width || box.bottom > height || one.scrollWidth > one.clientWidth + 1)) {
      found.add(`${id} must always be there as a whole`);
    }
  }
  for (const one of document.querySelectorAll<HTMLElement>("body *")) {
    if (isShown(one) && (scrolls(one, "X") || scrolls(one, "Y"))) {
      const hasFocus = one.tabIndex >= 0 || one.querySelector("button, input, select, textarea, [tabindex='0']");
      if (!hasFocus) {
        found.add(`${nameOf(one)} scrolls, but not with the keyboard`);
      }
    }
  }
  const answer = document.querySelector(".answer-body, .start")?.getBoundingClientRect();
  if (answer && answer.height < 100) {
    found.add(`the answer has only ${answer.height} pixels`);
  }
  return [...found];
}
