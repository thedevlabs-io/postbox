// ABOUTME: Finds the values of secrets in text that we did not write, such as a response, and writes {{name}} back.
// ABOUTME: A server can send a value back encoded, so text and value are also compared without their encodings.

import type { Scope } from "./vars";

interface Place {
  start: number;
  end: number;
  /** The place is in UTF-16, so what is written there has to be too. */
  wide?: Wide;
}
/** Which of the two bytes of a letter comes first. */
type Wide = "utf16le" | "utf16be";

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
    String.raw`&(?:(?<entity>amp|lt|gt|quot|apos)|#(?<decimal>\d{1,7})|#[xX](?<hex>${HEX}{1,6}));`,
    String.raw`[^\\%&\u0080-\uffff]+`,
    String.raw`[\ud800-\udbff][\udc00-\udfff]`,
    "[^]",
  ].join("|"),
  "g"
);

const ENTITIES: Partial<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const CONTROL: Partial<Record<string, string>> = { n: "\n", r: "\r", t: "\t" };

const charOf = (hex: string): string => String.fromCharCode(parseInt(hex, 16));
const bytesOf = (text: string): string => Buffer.from(text).toString("latin1");

function ofCodePoint(code: number): string {
  return code <= 0x10ffff ? bytesOf(String.fromCodePoint(code)) : "?";
}

/**
 * The bytes that a part stands for. A backslash counts for nothing, because each encoding adds its
 * own. With `isBytes` the text came byte by byte, so a character of it is a byte already.
 */
function decode(part: string, groups: Partial<Record<string, string>>, isBytes: boolean): string {
  const { high, low, code, control, backslashes, byte, entity, decimal, hex } = groups;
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
  if (entity) {
    return ENTITIES[entity] ?? "";
  }
  if (decimal || hex) {
    const char = ofCodePoint(decimal ? Number(decimal) : parseInt(hex ?? "", 16));
    return char === "\\" ? "" : char;
  }
  return code ? bytesOf(charOf(code)) : isBytes ? part : bytesOf(part);
}

/** One character for each byte of the text without its encodings, and where that byte stands in the text. */
interface Decoded {
  bytes: string;
  starts: number[];
  ends: number[];
}

function withoutEncodings(text: string, isBytes = false): Decoded {
  const starts: number[] = [];
  const ends: number[] = [];
  let bytes = "";
  let backslashesAt: number | undefined;
  for (const { 0: part, index, groups = {} } of text.matchAll(PARTS)) {
    const decoded = decode(part, groups, isBytes);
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

/** A part of an address that is as long as this is hardly a word that turns up by chance. */
const TOKEN_LENGTH = 16;
const PATH_LENGTH = 8;

/**
 * A response can name a part of a secret address without the rest of it. In a webhook the path
 * is the credential. A host without a dot, such as "localhost" or "api", is an everyday word.
 */
function partsOfAddress(value: string): string[] {
  let address;
  try {
    address = new URL(value);
  } catch {
    return [];
  }
  const { host, hostname, pathname, search, searchParams, password } = address;
  const path = pathname.replace(/\/$/, "") + search;
  const tokens = [...pathname.split("/"), ...searchParams.values()].filter((part) => part.length >= TOKEN_LENGTH);
  return [
    ...(hostname.includes(".") ? [hostname, host + path] : []),
    ...(path.length >= PATH_LENGTH ? [path] : []),
    ...(password.length >= 4 ? [password] : []),
    ...tokens,
  ];
}

interface Secret {
  key: string;
  /** Searched as they are. The text before a value can hide it from the search without encodings. */
  forms: string[];
  /** Searched without encodings. */
  bytes: string[];
}

function secretOf(key: string, value: string): Secret {
  const parts = partsOfAddress(value);
  return {
    key,
    forms: [
      value,
      // `fetch` reads headers and the status text byte by byte.
      Buffer.from(value).toString("latin1"),
      encodeURIComponent(value),
      new URLSearchParams([["", value]]).toString().slice(1),
      JSON.stringify(value).slice(1, -1),
      ...parts,
    ],
    bytes: [value, ...parts, ...insideBase64(value)]
      .map((text) => withoutEncodings(text).bytes)
      .filter(isTelling),
  };
}

/**
 * The text without its encodings. `fetch` reads a header byte by byte, and so do we with a file.
 * Such a text has no character above 0xFF, and then it is read in both ways.
 */
function readings(text: string): Decoded[] {
  const canBeBytes = /[\u0080-\u00ff]/.test(text) && !/[\u0100-\uffff]/.test(text);
  return [withoutEncodings(text), ...(canBeBytes ? [withoutEncodings(text, true)] : [])];
}

/** UTF-16 as it looks when each byte is one character. */
function wideText(text: string, wide: Wide): string {
  const bytes = Buffer.from(text, "utf16le");
  return (wide === "utf16le" ? bytes : bytes.swap16()).toString("latin1");
}

/** Most letters have a byte that is 0. In the one order it comes second, in the other one first. */
function wideOrderOf(text: string): Wide | undefined {
  const zeros = [0, 0];
  for (let at = text.indexOf("\0"); at >= 0; at = text.indexOf("\0", at + 1)) {
    zeros[at % 2]++;
  }
  if (zeros[0] + zeros[1] === 0) {
    return undefined;
  }
  return zeros[1] >= zeros[0] ? "utf16le" : "utf16be";
}

function placesOfSecret({ forms, bytes }: Secret, text: string, decoded: Decoded[]): Place[] {
  const encoded = decoded.flatMap((one) =>
    bytes
      .flatMap((part) => placesOf(part, one.bytes))
      .map(({ start, end }) => ({ start: one.starts[start], end: one.ends[end - 1] }))
  );
  const order = wideOrderOf(text);
  const wide = order
    ? forms.flatMap((form) => placesOf(wideText(form, order), text).map((place) => ({ ...place, wide: order })))
    : [];
  return [...forms.flatMap((form) => placesOf(form, text)), ...encoded, ...wide];
}

/** Whether `text` holds `value`, in whatever form. */
export function holds(text: string, value: string): boolean {
  const trimmed = value.trim();
  return trimmed !== "" && placesOfSecret(secretOf("", trimmed), text, readings(text)).length > 0;
}

/** Writes {{name}} for every secret in a text. */
export interface Scrub {
  (text: string): string;
  /**
   * Only the start of a longer text, as far as `limit`. What follows it is needed too, because a
   * secret on the border goes as a whole. `end` is how far it came.
   */
  start(text: string, limit: number): { clean: string; end: number };
}

/** The history is stored on disk, so no value of a secret of the scope may reach it. */
export function redactor(scope: Scope): Scrub {
  const secrets = [...scope.space, ...scope.globals]
    // A token is sent without the spaces around it, so it also comes back without them.
    .filter(({ secret, value }) => secret && value.trim() !== "")
    .map(({ key, value }) => secretOf(key, value.trim()));
  const start = (text: string, limit: number): { clean: string; end: number } => {
    const decoded = readings(text);
    const found = secrets
      .flatMap((secret) =>
        placesOfSecret(secret, text, decoded).map((place) => ({ ...place, key: secret.key }))
      )
      .sort((a, b) => a.start - b.start || b.end - a.end);
    let clean = "";
    let done = 0;
    for (const { key, start: from, end, wide } of found) {
      if (from >= Math.max(done, limit)) {
        break;
      }
      if (from >= done) {
        const name = `{{${key}}}`;
        clean += text.slice(done, from) + (wide ? wideText(name, wide) : name);
      }
      done = Math.max(done, end);
    }
    const end = Math.max(done, limit);
    return { clean: clean + text.slice(done, end), end };
  };
  return Object.assign((text: string) => start(text, text.length).clean, { start });
}

/** Enough for a long key in the longest encoding, which stands on the border of two parts. */
export const OVERLAP = 64 * 1024;
const PART = 1024 * 1024;

/**
 * The same for a file. Each byte becomes one character and back again, so everything that
 * is no secret stays as it came, also in a picture. The same buffer means that nothing was found.
 */
export async function redactBytes(bytes: Buffer, redact: Scrub): Promise<Buffer> {
  const parts: Buffer[] = [];
  let isFound = false;
  for (let at = 0; at < bytes.length; ) {
    const text = bytes.toString("latin1", at, at + PART + OVERLAP);
    const { clean, end } = redact.start(text, at + text.length < bytes.length ? PART : text.length);
    isFound ||= clean !== text.slice(0, end);
    parts.push(Buffer.from(clean, "latin1"));
    at += end;
    // The other extensions of the window run in the same process.
    await new Promise((resolve) => setImmediate(resolve));
  }
  return isFound ? Buffer.concat(parts) : bytes;
}
