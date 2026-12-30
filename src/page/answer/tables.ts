// ABOUTME: Read-only tables: the headers of a call, and the cookies that an answer sets.
// ABOUTME: The request tab and the view of a recorded call share them.

import type { Cookie } from "../../core/cookies";
import { h } from "../dom";

function table(name: string, heads: string[], rows: string[][], isWide = false): HTMLElement {
  return h(
    "div",
    // It can be wider than the page. The arrow keys scroll what has the focus.
    { class: "grid-frame", tabIndex: 0, attributes: { role: "group", "aria-label": name } },
    h(
      "table",
      { class: isWide ? "grid cookies" : "grid", attributes: { "aria-label": name } },
      h("thead", {}, h("tr", {}, ...heads.map((head) => h("th", { attributes: { scope: "col" } }, head)))),
      h("tbody", {}, ...rows.map((cells) => h("tr", {}, ...cells.map((cell) => h("td", { class: "text mono" }, cell)))))
    )
  );
}

export function headersTable(name: string, headers: [string, string][]): HTMLElement {
  return table(name, ["Key", "Value"], headers);
}

export function cookiesTable(cookies: Cookie[]): HTMLElement {
  return table(
    "Cookies",
    ["Name", "Value", "Domain", "Path", "Expires", "HttpOnly", "Secure", "SameSite"],
    cookies.map((one) => [
      one.name,
      one.value,
      one.domain,
      one.path,
      one.expires || "Session",
      one.httpOnly ? "Yes" : "No",
      one.secure ? "Yes" : "No",
      one.sameSite,
    ]),
    true
  );
}

export const headerLines = (headers: [string, string][]): string =>
  headers.map(([name, value]) => `${name}: ${value}`).join("\n");
