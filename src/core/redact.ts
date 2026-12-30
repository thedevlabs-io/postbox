// ABOUTME: Finds the values of secrets in text that we did not write, such as a response, and writes {{name}} back.
// ABOUTME: A server can send a value back encoded, so text and value are also compared without their encodings.

import type { Scope } from "./vars";

interface Place {
  start: number;
  end: number;
}

function placesOf(part: string, text: string): Place[] {
  const places: Place[] = [];
  for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + part.length)) {
    places.push({ start: at, end: at + part.length });
  }
  return places;
}

const HEX = String.raw`[\da-fA-F]`;
/** In an address it is "%5C", or "%255C" when that stands in another address. In JSON it can be "\u005c". */
const BACKSLASH = String.raw`(?:\\(?:u005[cC])?|%(?:25)*5[cC])`;

const PARTS = new RegExp(
  [
    // JSON, also when it is itself a text in JSON: "\u0026", "\\u0026", "\n", "\"".
    `${BACKSLASH}+u(?<high>[dD][89abAB]${HEX}{2})${BACKSLASH}+u(?<low>[dD][c-fC-F]${HEX}{2})`,
    `${BACKSLASH}+u(?<code>${HEX}{4})`,
    `${BACKSLASH}+(?<control>[nrt])`,
    `(?<backslashes>${BACKSLASH}+)`,
    `%(?:25)*(?<byte>${HEX}{2})`,
    String.raw`[^\\%\u0080-\uffff]+`,
    String.raw`[\ud800-\udbff][\udc00-\udfff]`,
    "[^]",
  ].join("|"),
  "g"
);

const CONTROL: Partial<Record<string, string>> = { n: "\n", r: "\r", t: "\t" };

const charOf = (hex: string): string => String.fromCharCode(parseInt(hex, 16));
const bytesOf = (text: string): string => Buffer.from(text).toString("latin1");

/** The bytes that a part stands for. A backslash counts for nothing, because each encoding adds its own. */
function decode(part: string, groups: Partial<Record<string, string>>): string {
  const { high, low, code, control, backslashes, byte } = groups;
  if (backslashes || code?.toLowerCase() === "005c") {
    return "";
  }
  if (control) {
    return CONTROL[control] ?? "";
  }
  if (byte) {
    return charOf(byte);
  }
  if (high && low) {
    return bytesOf(charOf(high) + charOf(low));
  }
  return bytesOf(code ? charOf(code) : part);
}

/** One character for each byte of the text without its encodings, and where that byte stands in the text. */
interface Decoded {
  bytes: string;
  starts: number[];
  ends: number[];
}

function withoutEncodings(text: string): Decoded {
  const starts: number[] = [];
  const ends: number[] = [];
  let bytes = "";
  let backslashesAt: number | undefined;
  for (const { 0: part, index, groups = {} } of text.matchAll(PARTS)) {
    const decoded = decode(part, groups);
    if (decoded === "") {
      backslashesAt = index;
      continue;
    }
    const isPlain = decoded.length === part.length;
    for (let i = 0; i < decoded.length; i++) {
      starts.push(isPlain ? index + i : index);
      ends.push(isPlain ? index + i + 1 : index + part.length);
    }
    // Backslashes belong to the character behind them.
    starts[bytes.length] = backslashesAt ?? index;
    backslashesAt = undefined;
    bytes += decoded;
  }
  // A form writes a space as "+". Base64 for an address has "-" for "+", and "_" for "/".
  return { bytes: bytes.replace(/[+-]/g, " ").replaceAll("_", "/"), starts, ends };
}

/**
 * The part of a base64 text that `value` alone decides. It depends on where the value
 * starts in a group of three bytes, for example behind the user name of a Basic header.
 */
function insideBase64(value: string): string[] {
  const bytes = Buffer.from(value);
  return [0, 1, 2].map((offset) =>
    Buffer.concat([Buffer.alloc(offset), bytes])
      .toString("base64")
      .slice(Math.ceil((offset * 8) / 6), Math.floor(((offset + bytes.length) * 8) / 6))
  );
}

/** Anything shorter would also turn up by chance, and signs alone could match an indentation. */
const isTelling = (bytes: string): boolean => bytes.length >= 4 && /[a-z\d]/i.test(bytes);

/**
 * A response can name the host of a secret address without the rest of it. A name
 * without a dot, such as "localhost" or "api", is no secret and an everyday word.
 */
function hostIn(value: string): string[] {
  try {
    const { hostname } = new URL(value);
    return hostname.includes(".") ? [hostname] : [];
  } catch {
    return [];
  }
}

interface Secret {
  key: string;
  /** Searched as they are. The text before a value can hide it from the search without encodings. */
  forms: string[];
  /** Searched without encodings. */
  bytes: string[];
}

function secretOf(key: string, value: string): Secret {
  return {
    key,
    forms: [
      value,
      // `fetch` reads headers and the status text byte by byte.
      Buffer.from(value).toString("latin1"),
      encodeURIComponent(value),
      new URLSearchParams([["", value]]).toString().slice(1),
      JSON.stringify(value).slice(1, -1),
      ...hostIn(value),
    ],
    bytes: [value, ...insideBase64(value)]
      .map((text) => withoutEncodings(text).bytes)
      .filter(isTelling),
  };
}

function placesOfSecret({ forms, bytes }: Secret, text: string, decoded: Decoded): Place[] {
  const encoded = bytes
    .flatMap((part) => placesOf(part, decoded.bytes))
    .map(({ start, end }) => ({ start: decoded.starts[start], end: decoded.ends[end - 1] }));
  return [...forms.flatMap((form) => placesOf(form, text)), ...encoded];
}

/** Whether `text` holds `value`, in whatever form. */
export function holds(text: string, value: string): boolean {
  const trimmed = value.trim();
  return trimmed !== "" && placesOfSecret(secretOf("", trimmed), text, withoutEncodings(text)).length > 0;
}

/** Writes {{name}} for every secret of the scope. The history is stored on disk, so no value may reach it. */
export function redactor(scope: Scope): (text: string) => string {
  const secrets = [...scope.space, ...scope.globals]
    // A token is sent without the spaces around it, so it also comes back without them.
    .filter(({ secret, value }) => secret && value.trim() !== "")
    .map(({ key, value }) => secretOf(key, value.trim()));
  return (text) => {
    const decoded = withoutEncodings(text);
    const found = secrets
      .flatMap((secret) =>
        placesOfSecret(secret, text, decoded).map((place) => ({ ...place, key: secret.key }))
      )
      .sort((a, b) => a.start - b.start || b.end - a.end);
    let out = "";
    let done = 0;
    for (const { key, start, end } of found) {
      if (start >= done) {
        out += `${text.slice(done, start)}{{${key}}}`;
      }
      done = Math.max(done, end);
    }
    return out + text.slice(done);
  };
}

/** Enough for a long key in the longest encoding, which stands on the border of two parts. */
const OVERLAP = 64 * 1024;
const PART = 1024 * 1024;

/**
 * The same for a file. Each byte becomes one character and back again, so everything that
 * is no secret stays as it came, also in a picture. The same buffer means that nothing was
 * found. A big one is searched in parts, because most answers hold no secret.
 */
export async function redactBytes(bytes: Buffer, redact: (text: string) => string): Promise<Buffer> {
  for (let at = 0; at < bytes.length; at += PART) {
    const text = bytes.toString("latin1", at, at + PART + OVERLAP);
    if (redact(text) !== text) {
      return Buffer.from(redact(bytes.toString("latin1")), "latin1");
    }
    // The other extensions of the window run in the same process.
    await new Promise((resolve) => setImmediate(resolve));
  }
  return bytes;
}
