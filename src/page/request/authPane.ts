// ABOUTME: The Authorization tab: the type at the left, and its fields.
// ABOUTME: Its fields hold what was typed, which should be the name of a secret variable.

import type { AuthKind } from "../../core/types";
import { el } from "../dom";
import type { Editor, Part } from "./editor";

const FIELDS = [
  ["auth-token", "token"],
  ["auth-user", "username"],
  ["auth-pass", "password"],
  ["auth-header", "headerName"],
  ["auth-key", "token"],
] as const;

export class AuthPane implements Part {
  private readonly kind = el<HTMLSelectElement>("authkind");
  private readonly fields;

  constructor(private readonly editor: Editor) {
    this.fields = FIELDS.map(([id, name]) => {
      const input = el<HTMLInputElement>(id);
      input.addEventListener("input", () => {
        editor.request.auth[name] = input.value;
        editor.changed();
      });
      return { input, name, paint: editor.variables.field(input).paint };
    });
    this.kind.addEventListener("change", () => {
      editor.request.auth.kind = this.kind.value as AuthKind;
      // The token and the key are one value.
      this.load();
      editor.changed();
    });
  }

  load(): void {
    const { auth } = this.editor.request;
    this.kind.value = auth.kind;
    for (const { input, name, paint } of this.fields) {
      input.value = auth[name];
      paint();
    }
    for (const kind of ["none", "bearer", "basic", "apiKey"]) {
      el(`f-${kind}`).hidden = kind !== auth.kind;
    }
    el("auth-secret").hidden = auth.kind === "none";
    el("auth-hint").hidden = auth.kind === "none";
  }
}
