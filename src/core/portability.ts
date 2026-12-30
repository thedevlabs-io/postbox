// ABOUTME: Export and import of spaces, requests and variable *names* as a shareable JSON file.
// ABOUTME: Secret values and typed credentials are never written out. The file is meant to be shared.

import {
  emptyAuth,
  emptyBody,
  METHODS,
  type CallSettings,
  type KeyValue,
  type Method,
  type RequestDef,
  type Variable,
  type Workspace,
} from "./types";
import { withoutVariables } from "./vars";

export const EXPORT_VERSION = 1;

export interface ExportFile {
  format: "postbox";
  version: number;
  exportedAt: string;
  globals: Variable[];
  spaces: {
    name: string;
    variables: Variable[];
    requests: Omit<RequestDef, "id" | "spaceId">[];
  }[];
}

/** Secret variables keep their name and their secret flag, never their value. */
function exportVariables(variables: Variable[]): Variable[] {
  return variables.map((v) => (v.secret ? { ...v, value: "" } : { ...v }));
}

const AUTH_SCHEME = /^\s*[\w-]+\s+(?=\S)/;
const COOKIE_NAMES = /(^|;)[^;=]+=(?=[^;\s])/g;

/** These headers are credentials by definition. The pattern is the part of the value that is none. */
const CREDENTIAL_HEADERS = new Map<string, RegExp | string>([
  ["authorization", AUTH_SCHEME],
  ["proxy-authorization", AUTH_SCHEME],
  ["cookie", COOKIE_NAMES],
  ["x-api-key", ""],
]);

/** Whatever stands beside the {{variables}} of a credential, apart from separators, is a part of it. */
const isTypedIn = (credential: string): boolean =>
  /[^\s;,:.]/.test(withoutVariables(credential));

const withoutTyped = (credential: string): string => (isTypedIn(credential) ? "" : credential);

function isTypedHeader({ key, value }: KeyValue): boolean {
  const harmless = CREDENTIAL_HEADERS.get(key.trim().toLowerCase());
  return harmless !== undefined && isTypedIn(value.replace(harmless, ""));
}

function exportRequest(request: RequestDef): Omit<RequestDef, "id" | "spaceId"> {
  const { id: _id, spaceId: _spaceId, ...rest } = request;
  return {
    ...rest,
    headers: rest.headers.map((row) => (isTypedHeader(row) ? { ...row, value: "" } : row)),
    // The tab keeps the fields of every auth kind, also of the ones that are not in use.
    auth: {
      ...rest.auth,
      token: withoutTyped(rest.auth.token),
      username: withoutTyped(rest.auth.username),
      password: withoutTyped(rest.auth.password),
    },
  };
}

/** The names of the requests whose typed credentials an export leaves out. */
export function requestsWithTypedCredentials(workspace: Workspace): string[] {
  const hasTyped = ({ auth, headers }: RequestDef): boolean =>
    [auth.token, auth.username, auth.password].some(isTypedIn) || headers.some(isTypedHeader);
  return workspace.requests.filter(hasTyped).map((request) => request.name);
}

export function buildExport(workspace: Workspace, exportedAt: string): ExportFile {
  return {
    format: "postbox",
    version: EXPORT_VERSION,
    exportedAt,
    globals: exportVariables(workspace.globals),
    spaces: workspace.spaces.map((space) => ({
      name: space.name,
      variables: exportVariables(space.variables),
      requests: workspace.requests
        .filter((r) => r.spaceId === space.id)
        .map(exportRequest),
    })),
  };
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asMethod(value: unknown): Method {
  return METHODS.includes(value as Method) ? (value as Method) : "GET";
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 1;

function asSettings(value: unknown): { settings?: CallSettings } {
  const raw = (value ?? {}) as Record<string, unknown>;
  const settings: CallSettings = {};
  if (isCount(raw.timeoutMs)) {
    settings.timeoutMs = raw.timeoutMs;
  }
  if (raw.followRedirects === false) {
    settings.followRedirects = false;
  }
  if (isCount(raw.maxRedirects)) {
    settings.maxRedirects = raw.maxRedirects;
  }
  return Object.keys(settings).length > 0 ? { settings } : {};
}

function asKeyValues(value: unknown): KeyValue[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      key: asString(r?.key),
      value: asString(r?.value),
      enabled: r?.enabled !== false,
      ...(asString(r?.description) ? { description: asString(r.description) } : {}),
    };
  });
}

function asVariables(value: unknown): Variable[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((row) => {
      const r = row as Record<string, unknown>;
      return {
        key: asString(r?.key),
        value: r?.secret === true ? "" : asString(r?.value),
        secret: r?.secret === true,
      };
    })
    .filter((v) => v.key !== "");
}

export interface ParsedImport {
  globals: Variable[];
  spaces: { name: string; variables: Variable[]; requests: Omit<RequestDef, "id" | "spaceId">[] }[];
}

/**
 * Parse an export file defensively — it may have been hand-edited or produced by
 * a newer version. Unknown fields are dropped rather than trusted.
 */
export function parseImport(raw: unknown): ParsedImport | undefined {
  if (raw === null || typeof raw !== "object") {
    return undefined;
  }
  const file = raw as Record<string, unknown>;
  if (file.format !== "postbox" || !Array.isArray(file.spaces)) {
    return undefined;
  }
  const spaces = file.spaces.map((entry) => {
    const s = entry as Record<string, unknown>;
    const requests = Array.isArray(s.requests) ? s.requests : [];
    return {
      name: asString(s.name, "Imported"),
      variables: asVariables(s.variables),
      requests: requests.map((entry2) => {
        const r = entry2 as Record<string, unknown>;
        const body = (r.body ?? {}) as Record<string, unknown>;
        const auth = (r.auth ?? {}) as Record<string, unknown>;
        const mode = asString(body.mode, "none");
        return {
          name: asString(r.name, "Untitled"),
          method: asMethod(r.method),
          url: asString(r.url),
          params: asKeyValues(r.params),
          headers: asKeyValues(r.headers),
          body: {
            ...emptyBody(),
            mode: (["none", "json", "text", "form"].includes(mode) ? mode : "none") as never,
            text: asString(body.text),
            form: asKeyValues(body.form),
          },
          auth: {
            ...emptyAuth(),
            kind: (["none", "bearer", "basic", "apiKey"].includes(asString(auth.kind))
              ? asString(auth.kind)
              : "none") as never,
            token: asString(auth.token),
            username: asString(auth.username),
            password: asString(auth.password),
            headerName: asString(auth.headerName, "X-API-Key"),
          },
          ...asSettings(r.settings),
        };
      }),
    };
  });
  return { globals: asVariables(file.globals), spaces };
}

/** Imported spaces never overwrite an existing one; a suffix is added instead. */
export function uniqueName(desired: string, taken: string[]): string {
  if (!taken.includes(desired)) {
    return desired;
  }
  let n = 2;
  while (taken.includes(`${desired} (${n})`)) {
    n++;
  }
  return `${desired} (${n})`;
}

/** Variable names present in an import that will need a value typed in. */
export function secretsNeedingValues(parsed: ParsedImport): string[] {
  const names = new Set<string>();
  for (const v of parsed.globals) {
    if (v.secret) {
      names.add(v.key);
    }
  }
  for (const space of parsed.spaces) {
    for (const v of space.variables) {
      if (v.secret) {
        names.add(`${space.name}.${v.key}`);
      }
    }
  }
  return [...names];
}
