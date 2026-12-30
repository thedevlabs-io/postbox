// ABOUTME: Shows the lines of a body with colours, line numbers, folding and the marks of a search.
// ABOUTME: Only the parts near the visible ones get their colours, so a large answer opens at once.

import { textOf, type Line, type Piece } from "../../core/pretty";
import { bringIntoView, h, icon } from "../dom";

const LINES_PER_PART = 100;
/** One line can be the whole answer. Its colours would need an element for each piece. */
const MOST_PIECES = 2000;

export interface Match {
  line: number;
  start: number;
  end: number;
}

interface Part {
  element: HTMLElement;
  lines: number[];
  isPlain: boolean;
}

export class CodeView {
  readonly element = h("div", { class: "code" });
  private lines: Line[] = [];
  private readonly folded = new Set<number>();
  private parts: Part[] = [];
  private matchesIn = new Map<number, Match[]>();
  private firstFold = -1;
  private current: Match | undefined;
  private readonly nearby: IntersectionObserver;

  /** `scroller` is what scrolls the lines. Without one it is the window. */
  constructor(private readonly scroller?: HTMLElement) {
    this.nearby = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          const part = isIntersecting && this.parts.find(({ element }) => element === target);
          if (part) {
            this.colour(part);
          }
        }
      },
      { root: scroller ?? null, rootMargin: "800px 0px" }
    );
    this.element.addEventListener("click", (event) => {
      const fold = (event.target as Element).closest<HTMLElement>(".fold");
      if (fold) {
        this.toggle(Number(fold.dataset.line));
      }
    });
    this.element.addEventListener("keydown", (event) => this.onKey(event));
  }

  show(lines: Line[], { wrap, numbered }: { wrap: boolean; numbered: boolean }): void {
    this.lines = lines;
    this.folded.clear();
    this.matchesIn = new Map();
    this.firstFold = lines.findIndex(({ foldsTo }) => foldsTo !== undefined);
    this.current = undefined;
    this.element.classList.toggle("unnumbered", !numbered);
    this.element.style.setProperty("--digits", String(Math.max(2, String(lines.length).length)));
    this.wrap(wrap);
    this.lay();
  }

  wrap(on: boolean): void {
    this.element.classList.toggle("wrap", on);
  }

  /** The places of `query`, whatever its case. */
  search(query: string): Match[] {
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const matches =
      query === ""
        ? []
        : this.lines.flatMap((line, i) =>
            [...textOf(line).matchAll(pattern)].map((found) => ({
              line: i,
              start: found.index,
              end: found.index + found[0].length,
            }))
          );
    this.matchesIn = new Map();
    for (const match of matches) {
      const others = this.matchesIn.get(match.line);
      if (others) {
        others.push(match);
      } else {
        this.matchesIn.set(match.line, [match]);
      }
    }
    this.current = undefined;
    this.repaint();
    return matches;
  }

  /** Opens what hides the match, and brings it into view. */
  reveal(match: Match): void {
    const hiding = [...this.folded].filter((at) => at < match.line && match.line <= (this.lines[at].foldsTo ?? at));
    if (hiding.length > 0) {
      hiding.forEach((at) => this.folded.delete(at));
      this.lay();
    }
    this.current = match;
    const part = this.parts.find(({ lines }) => lines.includes(match.line));
    if (part) {
      this.colour(part);
      this.repaint();
      const found = part.element.querySelector(".current");
      if (found && this.scroller) {
        // A part that was never in view has only a guessed height, so its place moves once.
        bringIntoView(part.element, this.scroller, true);
        bringIntoView(found, this.scroller, true);
      }
    }
  }

  private toggle(line: number): void {
    if (!this.folded.delete(line)) {
      this.folded.add(line);
    }
    this.lay();
    this.foldButton(line)?.focus({ preventScroll: true });
  }

  private foldButton(line: number): HTMLElement | null {
    const part = this.parts.find(({ lines }) => lines.includes(line));
    if (part) {
      this.colour(part);
    }
    return this.element.querySelector(`.fold[data-line="${line}"]`);
  }

  /** Tab reaches one fold. The arrows go from there to the others. */
  private onKey(event: KeyboardEvent): void {
    const from = (event.target as Element).closest<HTMLElement>(".fold");
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!from || !step) {
      return;
    }
    event.preventDefault();
    const visible = this.parts.flatMap(({ lines }) => lines).filter((i) => this.lines[i].foldsTo !== undefined);
    const next = visible[visible.indexOf(Number(from.dataset.line)) + step];
    if (next !== undefined) {
      this.foldButton(next)?.focus();
    }
  }

  /** Puts the lines that are not folded away into parts. */
  private lay(): void {
    const visible: number[] = [];
    for (let i = 0; i < this.lines.length; i++) {
      visible.push(i);
      if (this.folded.has(i)) {
        // The line that closes it stays, right behind the one that opens it.
        i = (this.lines[i].foldsTo ?? i) - 1;
      }
    }
    this.nearby.disconnect();
    this.parts = [];
    for (let at = 0; at < visible.length; at += LINES_PER_PART) {
      const lines = visible.slice(at, at + LINES_PER_PART);
      const element = h("div", { class: "part plain" }, lines.map((i) => textOf(this.lines[i])).join("\n"));
      element.style.setProperty("--lines", String(lines.length));
      this.parts.push({ element, lines, isPlain: true });
    }
    this.element.replaceChildren(...this.parts.map(({ element }) => element));
    this.parts.forEach(({ element }) => this.nearby.observe(element));
  }

  private colour(part: Part): void {
    if (part.isPlain) {
      part.isPlain = false;
      part.element.classList.remove("plain");
      part.element.replaceChildren(...part.lines.map((i) => this.lineElement(i)));
    }
  }

  private repaint(): void {
    for (const part of this.parts.filter((one) => !one.isPlain)) {
      part.isPlain = true;
      this.colour(part);
    }
  }

  private lineElement(i: number): HTMLElement {
    const line = this.lines[i];
    const element = h("div", { class: "line", attributes: { "data-number": String(i + 1) } });
    if (line.foldsTo !== undefined) {
      const isFolded = this.folded.has(i);
      const label = `${isFolded ? "Unfold" : "Fold"} lines ${i + 1} to ${line.foldsTo + 1}`;
      const fold = h("button", { class: "fold", title: label, tabIndex: i === this.firstFold ? 0 : -1 }, icon("chevron"));
      fold.setAttribute("aria-label", label);
      fold.setAttribute("aria-expanded", String(!isFolded));
      fold.dataset.line = String(i);
      element.append(fold);
    }
    const text = textOf(line);
    const own = line.pieces.reduce((sum, [, piece]) => sum + piece.length, 0);
    const pieces: Piece[] =
      line.pieces.length > MOST_PIECES ? [["text", text]] : [["text", text.slice(0, text.length - own)], ...line.pieces];
    element.append(...this.marked(pieces, this.matchesIn.get(i) ?? []));
    if (this.folded.has(i)) {
      element.append(h("span", { class: "folded" }, " … "));
    }
    return element;
  }

  /** The pieces with their colours, cut where a match starts or ends. */
  private marked(pieces: Piece[], matches: Match[]): Node[] {
    const nodes: Node[] = [];
    let at = 0;
    for (const [kind, text] of pieces) {
      const cuts = matches.flatMap(({ start, end }) => [start - at, end - at]).filter((cut) => cut > 0 && cut < text.length);
      const edges = [0, ...new Set(cuts), text.length];
      for (let e = 0; e + 1 < edges.length; e++) {
        const from = at + edges[e];
        const match = matches.find(({ start, end }) => start <= from && from < end);
        const content = text.slice(edges[e], edges[e + 1]);
        const node = kind === "text" ? document.createTextNode(content) : h("span", { class: `k-${kind}` }, content);
        nodes.push(match ? h("mark", { class: match === this.current ? "current" : "" }, node) : node);
      }
      at += text.length;
    }
    return nodes;
  }
}
