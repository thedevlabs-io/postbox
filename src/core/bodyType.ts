// ABOUTME: What kind of body an answer has: which view fits it, and how a file of it ends.
// ABOUTME: The Content-Type counts. Without a useful one, the first character tells JSON from markup.

export const BODY_TYPES = ["JSON", "XML", "HTML", "Text"] as const;
export type BodyType = (typeof BODY_TYPES)[number];

export function contentTypeIn(headers: [string, string][]): string {
  return headers.find(([name]) => name.toLowerCase() === "content-type")?.[1].toLowerCase() ?? "";
}

export function bodyTypeOf(contentType: string, body: string): BodyType {
  if (/[/+]json\b/.test(contentType)) {
    return "JSON";
  }
  if (/\bx?html\b/.test(contentType)) {
    return "HTML";
  }
  if (/[/+]xml\b/.test(contentType)) {
    return "XML";
  }
  const start = body.trimStart().slice(0, 15);
  if (/^<(!doctype html|html)/i.test(start)) {
    return "HTML";
  }
  if (start.startsWith("<?xml")) {
    return "XML";
  }
  return /^[[{]/.test(start) ? "JSON" : "Text";
}

/** Text of such an answer would be noise. */
export function isBinary(contentType: string): boolean {
  const isMedia = /^(image|audio|video|font)\//.test(contentType) && !contentType.includes("svg");
  return isMedia || /^application\/(octet-stream|pdf|zip|gzip|x-tar)/.test(contentType);
}

/** Never taken from the address, because an address can hold a secret. */
export function fileNameFor(contentType: string, body: string): string {
  const [, kind, name] = /^([\w-]+)\/(?:x-)?([\w-]+)/.exec(contentType) ?? [];
  const isKnown = kind === "image" || kind === "audio" || kind === "video" || kind === "font";
  if (isKnown || name === "pdf" || name === "zip" || name === "gzip" || name === "tar") {
    return `response.${name === "jpeg" ? "jpg" : name === "svg" ? "svg" : name}`;
  }
  if (isBinary(contentType)) {
    return "response.bin";
  }
  if (name === "csv") {
    return "response.csv";
  }
  return `response.${{ JSON: "json", XML: "xml", HTML: "html", Text: "txt" }[bodyTypeOf(contentType, body)]}`;
}
