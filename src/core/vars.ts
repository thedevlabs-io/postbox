// ABOUTME: {{variable}} substitution and the space-over-global precedence rule.
// ABOUTME: Also handles writing secret values back out as {{key}} before anything is stored.

import type { Variable } from "./types";

export interface Scope {
  globals: Variable[];
  /** Variables of the space the request belongs to. These win over globals. */
  space: Variable[];
}

const TOKEN = /\{\{\s*([\w.-]+)\s*\}\}/g;

/** Space beats global, so a space can override a shared default. */
export function lookup(scope: Scope, key: string): string | undefined {
  const fromSpace = scope.space.find((v) => v.key === key);
  if (fromSpace) {
    return fromSpace.value;
  }
  return scope.globals.find((v) => v.key === key)?.value;
}

export interface Substitution {
  text: string;
  /** Variables referenced but not defined anywhere; the caller warns about these. */
  missing: string[];
}

export function substitute(
  text: string,
  scope: Scope,
  /** Applied to each substituted value, e.g. to escape it for a JSON body. */
  transform: (value: string) => string = (value) => value
): Substitution {
  const missing: string[] = [];
  const out = text.replace(TOKEN, (whole, key: string) => {
    const value = lookup(scope, key);
    if (value === undefined) {
      if (!missing.includes(key)) {
        missing.push(key);
      }
      return whole;
    }
    return transform(value);
  });
  return { text: out, missing };
}

/** Escape a substituted value so it can't break out of a JSON string literal. */
export function jsonEscape(value: string): string {
  return JSON.stringify(value).slice(1, -1);
}

/**
 * The same scope with every secret resolving to its own `{{name}}`. Building a
 * request against this produces a twin that is byte-for-byte the real request
 * except that secrets were never in it — which is the only reliable way to get
 * a safe copy, since encoding (percent, base64, form) hides the raw value from
 * any after-the-fact search.
 */
export function maskSecrets(scope: Scope): Scope {
  const mask = (variables: Variable[]): Variable[] =>
    variables.map((v) => (v.secret ? { ...v, value: `{{${v.key}}}` } : v));
  return { globals: mask(scope.globals), space: mask(scope.space) };
}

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

/**
 * Every form a secret value might appear in — raw and percent-encoded — longest
 * first so overlapping values redact cleanly. Used on data we did not construct
 * (responses and error messages), where a secret can come back re-encoded.
 */
export function secretValues(scope: Scope): { key: string; value: string }[] {
  const forms: { key: string; value: string }[] = [];
  for (const variable of [...scope.space, ...scope.globals]) {
    if (!variable.secret || variable.value === "") {
      continue;
    }
    for (const value of new Set([
      variable.value,
      encodeURIComponent(variable.value),
      Buffer.from(variable.value).toString("base64"),
      ...hostIn(variable.value),
    ])) {
      forms.push({ key: variable.key, value });
    }
  }
  return forms.sort((a, b) => b.value.length - a.value.length);
}

/**
 * Replace resolved secret values with their `{{key}}` form. History is stored on
 * disk, so what goes into it must not be the live credential.
 */
export function redactSecrets(text: string, secrets: { key: string; value: string }[]): string {
  let out = text;
  for (const secret of secrets) {
    out = out.split(secret.value).join(`{{${secret.key}}}`);
  }
  return out;
}

/** Names referenced by a piece of text. */
export function referenced(text: string): string[] {
  const keys: string[] = [];
  for (const match of text.matchAll(TOKEN)) {
    if (!keys.includes(match[1])) {
      keys.push(match[1]);
    }
  }
  return keys;
}

/** `new URL()` percent-encodes the braces of a placeholder. This writes `{{name}}` back. */
export function readablePlaceholders(url: string): string {
  return url.replace(/%7B%7B([\w.-]+)%7D%7D/gi, "{{$1}}");
}
