// ABOUTME: The Settings tab: timeout and redirects of this request.
// ABOUTME: Only what differs from the default is written into the request.

import { MAX_REDIRECTS, type CallSettings } from "../../core/types";
import { el } from "../dom";
import type { Editor, Part } from "./editor";

export class SettingsPane implements Part {
  private readonly timeout = el<HTMLInputElement>("set-timeout");
  private readonly follow = el<HTMLInputElement>("set-follow");
  private readonly max = el<HTMLInputElement>("set-max");

  constructor(private readonly editor: Editor) {
    this.max.placeholder = String(MAX_REDIRECTS);
    for (const control of [this.timeout, this.follow, this.max]) {
      control.addEventListener("input", () => {
        this.max.disabled = !this.follow.checked;
        this.write();
        editor.changed();
      });
    }
  }

  set defaultTimeout(ms: number) {
    this.timeout.placeholder = String(ms);
  }

  load(): void {
    const { settings } = this.editor.request;
    this.timeout.value = String(settings?.timeoutMs ?? "");
    this.follow.checked = settings?.followRedirects !== false;
    this.max.value = String(settings?.maxRedirects ?? "");
    this.max.disabled = !this.follow.checked;
  }

  private write(): void {
    const number = ({ valueAsNumber }: HTMLInputElement): number | undefined =>
      valueAsNumber >= 1 ? Math.floor(valueAsNumber) : undefined;
    const settings: CallSettings = {
      timeoutMs: number(this.timeout),
      followRedirects: this.follow.checked ? undefined : false,
      maxRedirects: number(this.max),
    };
    const changed = Object.entries(settings).filter(([, value]) => value !== undefined);
    if (changed.length > 0) {
      this.editor.request.settings = Object.fromEntries(changed);
    } else {
      delete this.editor.request.settings;
    }
  }
}
