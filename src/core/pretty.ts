// ABOUTME: Lays a body out in lines, with the kind of each piece for its colour and the lines that can be folded.
// ABOUTME: Pieces are cut from the text itself, so a long number keeps all of its digits.

import type { BodyType } from "./bodyType";

/** What a piece of text is. A page gives each kind a colour. */
export type Kind = "key" | "string" | "number" | "word" | "mark" | "text";
export type Piece = [kind: Kind, text: string];

export interface Line {
  indent: number;
  pieces: Piece[];
  /** The last line of what is inside, when this line opens something. */
  foldsTo?: number;
}

const JSON_PIECES = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d[\d.eE+-]*)|(true|false|null)|([[\]{},])/g;

/** `undefined` when the text is no JSON. */
export function prettyJson(text: string): Line[] | undefined {
  try {
    JSON.parse(text);
  } catch {
    return undefined;
  }
  const lines: Line[] = [{ indent: 0, pieces: [] }];
  const open: number[] = [];
  const add = (...piece: Piece): void => void lines[lines.length - 1].pieces.push(piece);
  const breakLine = (): void => void lines.push({ indent: open.length, pieces: [] });
  let isEmpty = false;
  for (const [, string, colon, number, word, sign] of text.matchAll(JSON_PIECES)) {
    const closes = sign === "}" || sign === "]";
    if (isEmpty && !closes) {
      breakLine();
    }
    if (closes) {
      const opened = open.pop() ?? 0;
      if (!isEmpty) {
        breakLine();
        lines[opened].foldsTo = lines.length - 1;
      }
    }
    isEmpty = sign === "{" || sign === "[";
    if (isEmpty) {
      open.push(lines.length - 1);
    }
    if (string !== undefined) {
      add(colon ? "key" : "string", string);
      if (colon) {
        add("mark", ": ");
      }
    } else if (number !== undefined) {
      add("number", number);
    } else {
      add(word === undefined ? "mark" : "word", word ?? sign);
    }
    if (sign === ",") {
      breakLine();
    }
  }
  return lines;
}

const ATTRIBUTES = /([\w:.@-]+)(\s*=\s*)?("[^"]*"|'[^']*')?|[^\w:.@-]+/g;
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
/** What is inside of these is no markup, or its spaces count. */
const VERBATIM = /^(script|style|pre|textarea)$/i;

/**
 * Where the tag at `start` ends, or -1 when it is no tag. An answer can be hostile, so nothing
 * here reads the same text again and again: `find` remembers the last place of each sign.
 */
function tagFinder(text: string): (start: number) => number {
  const places = new Map<string, { from: number; at: number }>();
  const find = (sign: string, from: number): number => {
    const known = places.get(sign);
    if (known && known.from <= from && (known.at < 0 || known.at >= from)) {
      return known.at;
    }
    const at = text.indexOf(sign, from);
    places.set(sign, { from, at });
    return at;
  };
  const after = (sign: string, from: number): number => {
    const at = find(sign, from);
    return at < 0 ? -1 : at + sign.length;
  };
  const endOfTag = (from: number): number => {
    for (let at = from; at < text.length; at++) {
      const char = text[at];
      if (char === ">") {
        return at + 1;
      }
      if (char === "<") {
        return -1;
      }
      if (char === '"' || char === "'") {
        at = find(char, at + 1);
        if (at < 0) {
          return -1;
        }
      }
    }
    return -1;
  };
  return (start) => {
    if (text.startsWith("<!--", start)) {
      return after("-->", start + 4);
    }
    if (text.startsWith("<![CDATA[", start)) {
      return after("]]>", start);
    }
    if (text[start + 1] === "?") {
      return after("?>", start);
    }
    if (text[start + 1] === "!") {
      const [bracket, end] = [find("[", start), find(">", start)];
      return bracket < 0 || end < bracket ? after(">", start) : after("]>", bracket);
    }
    return /[\w/]/.test(text[start + 1] ?? "") ? endOfTag(start + 1) : -1;
  };
}

function tagPieces(tag: string): Piece[] {
  const [start = ""] = /^<\/?[\w:.-]*/.exec(tag) ?? [];
  const end = tag.endsWith("/>") ? "/>" : ">";
  const inside = tag.slice(start.length, tag.length - end.length).trimEnd();
  const pieces: Piece[] = [["key", start]];
  for (const [whole, name, eq, value] of inside.matchAll(ATTRIBUTES)) {
    if (name === undefined) {
      pieces.push(["mark", whole.replace(/\s+/g, " ")]);
    } else {
      pieces.push(["number", name], ["mark", eq ?? ""], ["string", value ?? ""]);
    }
  }
  return [...pieces, ["key", end] as Piece].filter(([, text]) => text !== "");
}

/** Where an element ends whose inside is not read. The end of the text, when nothing closes it. */
function endOfVerbatim(text: string, name: string, from: number): number {
  const at = text.slice(from).search(new RegExp(`</${name}\\b`, "i"));
  return at < 0 ? text.length : from + at;
}

/** XML or HTML with a line for each element. An element that holds only text stays on one line. */
function prettyMarkup(text: string, isHtml: boolean): Line[] {
  const lines: Line[] = [];
  const open: { name: string; line: number; isVerbatim: boolean }[] = [];
  /** How many elements of each name are open. */
  const counts = new Map<string, number>();
  const add = (pieces: Piece[]): void => void lines.push({ indent: open.length, pieces });
  const addText = (raw: string): void => {
    const rows = raw.split("\n").map((row) => row.trim()).filter(Boolean);
    rows.forEach((row) => add([["text", row]]));
  };
  const close = (tag: string, name: string, before: string): void => {
    const count = counts.get(name) ?? 0;
    if (count === 0) {
      addText(before);
      add(tagPieces(tag));
      return;
    }
    let depth = open.length - 1;
    while (open[depth].name !== name) {
      depth--;
    }
    open.slice(depth).forEach((one) => counts.set(one.name, (counts.get(one.name) ?? 1) - 1));
    const { line, isVerbatim } = open[depth];
    const inside = isVerbatim ? before : before.trim();
    if (line === lines.length - 1 && !inside.includes("\n")) {
      open.length = depth;
      lines[line].pieces.push(...(inside === "" ? [] : [["text", inside] as Piece]), ...tagPieces(tag));
      return;
    }
    if (isVerbatim) {
      before.split("\n").forEach((row) => lines.push({ indent: 0, pieces: [["text", row]] }));
    } else {
      addText(before);
    }
    open.length = depth;
    add(tagPieces(tag));
    lines[line].foldsTo = lines.length - 1;
  };

  const endOf = tagFinder(text);
  let at = 0;
  for (let next = text.indexOf("<"); next >= 0; next = text.indexOf("<", next)) {
    const end = endOf(next);
    if (end < 0) {
      next++;
      continue;
    }
    const tag = text.slice(next, end);
    const before = text.slice(at, next);
    const name = /^<\/?([\w:.-]+)/.exec(tag)?.[1] ?? "";
    at = next = end;
    if (tag.startsWith("</")) {
      close(tag, name, before);
      continue;
    }
    addText(before);
    if (name === "") {
      tag.split("\n").forEach((row) => add([["mark", row]]));
      continue;
    }
    add(tagPieces(tag));
    if (!tag.endsWith("/>") && !(isHtml && VOID.test(name))) {
      const isVerbatim = isHtml && VERBATIM.test(name);
      open.push({ name, line: lines.length - 1, isVerbatim });
      counts.set(name, (counts.get(name) ?? 0) + 1);
      if (isVerbatim) {
        next = endOfVerbatim(text, name, at);
      }
    }
  }
  addText(text.slice(at));
  return lines;
}

/** The text as it is. */
export function plainLines(text: string): Line[] {
  return text.split(/\r?\n/).map((row) => ({ indent: 0, pieces: [["text", row]] }));
}

export function prettyLines(text: string, type: BodyType): Line[] {
  switch (type) {
    case "JSON":
      return prettyJson(text) ?? plainLines(text);
    case "XML":
    case "HTML":
      return prettyMarkup(text, type === "HTML");
    case "Text":
      return plainLines(text);
  }
}

export const INDENT = "  ";

/** Something nested thousands of times would be mostly spaces. */
const DEEPEST = 40;

export function textOf({ indent, pieces }: Line): string {
  return INDENT.repeat(Math.min(indent, DEEPEST)) + pieces.map(([, text]) => text).join("");
}
