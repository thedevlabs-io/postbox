// ABOUTME: {{variable}} substitution and the space-over-global precedence rule.
// ABOUTME: Also handles writing secret values back out as {{key}} before anything is stored.

import type { Variable } from "./types";

export interface Scope {
  globals: Variable[];
  /** Variables of the space the request belongs to. These win over globals. */
  space: Variable[];
}

const TOKEN = /\{\{\s*([\w.-]+)\s*\}\}/g;

export function emptyScope(): Scope {
  return { globals: [], space: [] };
}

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

export function substitute(text: string, scope: Scope): Substitution {
  const missing: string[] = [];
  const out = text.replace(TOKEN, (whole, key: string) => {
    const value = lookup(scope, key);
    if (value === undefined) {
      if (!missing.includes(key)) {
        missing.push(key);
      }
      return whole;
    }
    return value;
  });
  return { text: out, missing };
}

/** Every non-empty secret value in scope, longest first so overlaps redact cleanly. */
export function secretValues(scope: Scope): { key: string; value: string }[] {
  return [...scope.space, ...scope.globals]
    .filter((v) => v.secret && v.value !== "")
    .map((v) => ({ key: v.key, value: v.value }))
    .sort((a, b) => b.value.length - a.value.length);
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

/** Names referenced by a piece of text, for the "unresolved variable" warning. */
export function referenced(text: string): string[] {
  const keys: string[] = [];
  for (const match of text.matchAll(TOKEN)) {
    if (!keys.includes(match[1])) {
      keys.push(match[1]);
    }
  }
  return keys;
}
