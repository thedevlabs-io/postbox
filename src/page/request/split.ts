// ABOUTME: The split between request and answer: one under the other or side by side, and the line between them.
// ABOUTME: The line can be dragged, or moved with the arrow keys. A narrow tab has them always one under the other.

import { el, h, iconButton } from "../dom";

const LEAST = 15;
const MOST = 85;
const START = { under: 45, beside: 50 };
/** Below it, two columns are too narrow to work in. */
const NARROW = 640;

export class Split {
  private readonly split = el("split");
  private readonly gutter = el("gutter");
  private readonly sizes = { ...START };
  private isBeside = false;
  private isNarrow = false;
  private isGrown = false;
  private readonly besideButton: HTMLButtonElement;
  private readonly growButton: HTMLButtonElement;
  /** The buttons for the corner of the answer. */
  readonly corner: HTMLElement;

  constructor(onBeside: (isBeside: boolean) => void) {
    this.besideButton = iconButton("beside", "", () => {
      this.isBeside = !this.isBeside;
      this.paint();
      onBeside(this.isBeside);
    });
    this.growButton = iconButton("grow", "", () => {
      this.isGrown = !this.isGrown;
      this.paint();
    });
    this.corner = h("span", { class: "icons" }, this.besideButton, this.growButton);
    new ResizeObserver(([{ contentRect }]) => {
      this.isNarrow = contentRect.width < NARROW;
      this.paint();
    }).observe(this.split);
    this.wireGutter();
  }

  set beside(isBeside: boolean) {
    this.isBeside = isBeside;
    this.paint();
  }

  private get way(): "beside" | "under" {
    return this.isBeside && !this.isNarrow ? "beside" : "under";
  }

  private paint(): void {
    const { way, isGrown } = this;
    this.split.classList.toggle("beside", way === "beside");
    this.split.style.setProperty("--part", `${this.sizes[way]}%`);
    this.gutter.setAttribute("aria-orientation", way === "beside" ? "vertical" : "horizontal");
    this.gutter.setAttribute("aria-valuenow", String(Math.round(this.sizes[way])));
    el("requestCol").hidden = isGrown;
    this.gutter.hidden = isGrown;
    this.besideButton.hidden = this.isNarrow || isGrown;
    relabel(this.besideButton, way === "beside" ? "under" : "beside", way === "beside" ? "Show the response under the request" : "Show the response beside the request");
    relabel(this.growButton, isGrown ? "shrink" : "grow", isGrown ? "Show the request again" : "Give the response the whole tab");
  }

  private resize(size: number): void {
    this.sizes[this.way] = Math.min(Math.max(size, LEAST), MOST);
    this.paint();
  }

  private wireGutter(): void {
    const { gutter } = this;
    gutter.addEventListener("pointerdown", (event) => {
      // A pointer that is captured also moves the line over the frame of a preview.
      gutter.setPointerCapture(event.pointerId);
      gutter.classList.add("dragging");
      event.preventDefault();
    });
    gutter.addEventListener("pointermove", ({ clientX, clientY, pointerId }) => {
      if (gutter.hasPointerCapture(pointerId)) {
        const { left, top, width, height } = this.split.getBoundingClientRect();
        this.resize(100 * (this.way === "beside" ? (clientX - left) / width : (clientY - top) / height));
      }
    });
    gutter.addEventListener("lostpointercapture", () => gutter.classList.remove("dragging"));
    gutter.addEventListener("dblclick", () => this.resize(START[this.way]));
    gutter.addEventListener("keydown", (event) => {
      const size = this.sizes[this.way];
      const to = {
        ArrowUp: size - 5,
        ArrowLeft: size - 5,
        ArrowDown: size + 5,
        ArrowRight: size + 5,
        Home: LEAST,
        End: MOST,
        Enter: START[this.way],
      }[event.key];
      if (to !== undefined && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        this.resize(to);
      }
    });
  }
}

function relabel(button: HTMLButtonElement, name: Parameters<typeof iconButton>[0], label: string): void {
  if (button.title !== label) {
    const { title, childNodes } = iconButton(name, label, () => undefined);
    button.title = title;
    button.setAttribute("aria-label", label);
    button.replaceChildren(...childNodes);
  }
}
