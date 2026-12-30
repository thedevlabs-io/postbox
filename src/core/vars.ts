// ABOUTME: {{variable}} substitution and the space-over-global precedence rule.
// ABOUTME: Also makes the scope in which every secret stands for its own name.

import type { Variable } from "./types";

export interface Scope {
  globals: Variable[];
  /** Variables of the space the request belongs to. These win over globals. */
  space: Variable[];
}

/** With one group: the name. */
export const TOKEN = /\{\{\s*([\w.-]+)\s*\}\}/g;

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

/** A variable as a request tab may know it. */
export interface KnownVariable {
  name: string;
  isGlobal: boolean;
  isSecret: boolean;
  /** Missing for a secret: a request tab never gets the value of one. */
  value?: string;
  /** The variable is saved, but the secret storage of this computer or browser has no value for it. */
  isBlank?: true;
}

/** What each name resolves to in this scope. `isBlank` is asked about secrets. */
export function knownVariables(
  { space, globals }: Scope,
  isBlank: (key: string, isGlobal: boolean) => boolean = () => false
): KnownVariable[] {
  const all = [
    ...space.map((variable) => ({ variable, isGlobal: false })),
    ...globals.map((variable) => ({ variable, isGlobal: true })),
  ];
  return all
    .filter(({ variable }, i) => all.findIndex((one) => one.variable.key === variable.key) === i)
    .map(({ variable: { key, value, secret }, isGlobal }) => ({
      name: key,
      isGlobal,
      isSecret: secret,
      ...(secret ? {} : { value }),
      ...(secret && isBlank(key, isGlobal) ? { isBlank: true as const } : {}),
    }));
}

/** Of these names, the secrets that have no value. A call would go out with an empty credential. */
export function blankSecrets(names: string[], { space, globals }: Scope): string[] {
  return names.filter((name) => {
    const variable = [...space, ...globals].find(({ key }) => key === name);
    return variable?.secret && variable.value === "";
  });
}

export function withoutVariables(text: string): string {
  return text.replace(TOKEN, "");
}

/** `new URL()` percent-encodes the braces of a placeholder. This writes `{{name}}` back. */
export function readablePlaceholders(url: string): string {
  return url.replace(/%7B%7B([\w.-]+)%7D%7D/gi, "{{$1}}");
}

/** Base64 hides a placeholder in Basic auth, so nothing can resolve it. This gives "name:password" back. */
export function basicWithPlaceholder([name, value]: [string, string]): string | undefined {
  const encoded = /^Basic +([A-Za-z\d+/]+=*)$/i.exec(value)?.[1];
  if (name.toLowerCase() !== "authorization" || encoded === undefined) {
    return undefined;
  }
  const text = Buffer.from(encoded, "base64").toString();
  return withoutVariables(text) === text ? undefined : text;
}
