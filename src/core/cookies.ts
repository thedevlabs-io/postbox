// ABOUTME: Reads the cookies that an answer sets, for the Cookies tab.
// ABOUTME: Only to look at. Postbox keeps no cookies and sends none by itself.

export interface Cookie {
  name: string;
  value: string;
  /** Empty when the server names none: then it is the host, and the folder, of the call. */
  domain: string;
  path: string;
  /** The date as the server wrote it, or for how long. Empty means until the session ends. */
  expires: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: string;
}

function parseCookie(header: string): Cookie | undefined {
  const [pair, ...rest] = header.split(";");
  const eq = pair.indexOf("=");
  const name = pair.slice(0, Math.max(eq, 0)).trim();
  if (name === "") {
    return undefined;
  }
  const attributes = new Map(
    rest.map((attribute): [string, string] => {
      const [key, ...value] = attribute.split("=");
      return [key.trim().toLowerCase(), value.join("=").trim()];
    })
  );
  const maxAge = attributes.get("max-age");
  return {
    name,
    value: pair.slice(eq + 1).trim(),
    domain: attributes.get("domain") ?? "",
    path: attributes.get("path") ?? "",
    // The seconds count when both are there.
    expires: maxAge ? `in ${maxAge} s` : (attributes.get("expires") ?? ""),
    httpOnly: attributes.has("httponly"),
    secure: attributes.has("secure"),
    sameSite: attributes.get("samesite") ?? "",
  };
}

export function cookiesIn(headers: [string, string][]): Cookie[] {
  return headers
    .filter(([name]) => name.toLowerCase() === "set-cookie")
    .map(([, value]) => parseCookie(value))
    .filter((cookie) => cookie !== undefined);
}
