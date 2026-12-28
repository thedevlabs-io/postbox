// ABOUTME: Renders a built request as curl, fetch or axios for pasting into a ticket or shell.
// ABOUTME: Always fed the redacted request, so a copied snippet carries {{placeholders}}, not live keys.

import type { BuiltRequest } from "./request";
import { basicWithPlaceholder } from "./vars";

export type Target = "curl" | "fetch" | "axios";

export const TARGETS: { id: Target; label: string }[] = [
  { id: "curl", label: "curl" },
  { id: "fetch", label: "JavaScript — fetch" },
  { id: "axios", label: "JavaScript — axios" },
];

function shellQuote(value: string): string {
  return `'${value.split("'").join(`'\\''`)}'`;
}

function curl(request: BuiltRequest): string {
  const lines = [`curl -X ${request.method} ${shellQuote(request.url)}`];
  for (const header of request.headers) {
    const basic = basicWithPlaceholder(header);
    lines.push(basic ? `  -u ${shellQuote(basic)}` : `  -H ${shellQuote(header.join(": "))}`);
  }
  if (request.body !== undefined) {
    lines.push(`  -d ${shellQuote(request.body)}`);
  }
  return lines.join(" \\\n");
}

function headersLiteral(request: BuiltRequest): string {
  const rows = Object.entries(Object.fromEntries(request.headers)).map((header) => {
    const basic = basicWithPlaceholder(header);
    const value = basic ? `"Basic " + btoa(${JSON.stringify(basic)})` : JSON.stringify(header[1]);
    return `    ${JSON.stringify(header[0])}: ${value}`;
  });
  return `{\n${rows.join(",\n")}\n}`;
}

function fetchSnippet(request: BuiltRequest): string {
  const init: string[] = [`  method: ${JSON.stringify(request.method)},`];
  if (request.headers.length) {
    init.push(`  headers: ${headersLiteral(request)},`);
  }
  if (request.body !== undefined) {
    init.push(`  body: ${JSON.stringify(request.body)},`);
  }
  return [
    `const response = await fetch(${JSON.stringify(request.url)}, {`,
    ...init,
    "});",
    "const data = await response.json();",
  ].join("\n");
}

function axiosSnippet(request: BuiltRequest): string {
  const config: string[] = [
    `  method: ${JSON.stringify(request.method.toLowerCase())},`,
    `  url: ${JSON.stringify(request.url)},`,
  ];
  if (request.headers.length) {
    config.push(`  headers: ${headersLiteral(request)},`);
  }
  if (request.body !== undefined) {
    config.push(`  data: ${JSON.stringify(request.body)},`);
  }
  return ["const { data } = await axios({", ...config, "});"].join("\n");
}

export function generate(target: Target, request: BuiltRequest): string {
  switch (target) {
    case "curl":
      return curl(request);
    case "fetch":
      return fetchSnippet(request);
    case "axios":
      return axiosSnippet(request);
  }
}
