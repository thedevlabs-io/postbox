// ABOUTME: What the parts of the request tab share: the request, the known variables, and how to tell a change.
// ABOUTME: A part fills itself from the request, and writes into it what is typed.

import type { RequestDef } from "../../core/types";
import type { Variables } from "../variableField";

export interface Editor {
  request: RequestDef;
  readonly variables: Variables;
  /** Saves, and repaints what depends on more than one part. */
  changed(): void;
}

export interface Part {
  /** The request is another one, or it was changed elsewhere. */
  load(): void;
}
