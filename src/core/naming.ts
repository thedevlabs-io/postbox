// ABOUTME: The name of a request that nobody has named yet: the path of its URL.
// ABOUTME: Pure. The commands layer decides when to save a name.

export const UNTITLED = "Untitled";

/** The path, or the host when there is no path. Empty while there is no URL. */
export function nameFromUrl(url: string): string {
  const address = url.trim().split(/[?#]/)[0];
  if (address === "") {
    return "";
  }
  const withoutScheme = address.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const slash = withoutScheme.indexOf("/");
  const host = slash < 0 ? withoutScheme : withoutScheme.slice(0, slash);
  const path = slash < 0 ? "" : withoutScheme.slice(slash).replace(/\/+$/, "");
  const name = path === "" ? host : path;
  return name.length > 60 ? name.slice(0, 59) + "…" : name;
}

/** A name that someone typed never matches the URL it was saved with, so it stays. */
export function nameAfterEdit(name: string, savedUrl: string, newUrl: string): string {
  if (name === UNTITLED || name === nameFromUrl(savedUrl)) {
    return nameFromUrl(newUrl) || UNTITLED;
  }
  return name;
}
