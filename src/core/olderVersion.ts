// ABOUTME: Takes over what a window that still runs version 0.2.0 saves. It writes its whole memory over the file.
// ABOUTME: Only what was edited in that window counts. The rest of its memory is an old copy.

import { createHash } from "node:crypto";
import type { HistoryEntry, Marks, RequestDef, Space, Variable, Workspace } from "./types";

const GLOBALS = "global";

export function markOf(content: unknown): string {
  return createHash("sha256").update(JSON.stringify(content)).digest("base64url").slice(0, 12);
}

const variableId = (scopeId: string, { key }: Variable): string => `${scopeId}.${key}`;

/** A request, a variable and the name of a space are each edited by themselves. */
function marksOf({ spaces, requests, globals }: Workspace): Marks {
  const scopes = [{ id: GLOBALS, variables: globals }, ...spaces];
  return Object.fromEntries([
    ...requests.map((request) => [request.id, markOf(request)]),
    ...spaces.map((space) => [space.id, markOf(space.name)]),
    ...scopes.flatMap(({ id, variables }) =>
      variables.map((variable) => [variableId(id, variable), markOf(variable)])
    ),
  ]) as Marks;
}

/** Adds what `takeOver` needs later. `saved` is what this save started from. */
export function stamp(next: Workspace, saved: Workspace): Workspace {
  return { ...next, marks: marksOf(next), held: next.held ?? marksOf(saved) };
}

interface Edits {
  /** The mark of a thing when the old window saved last, or when it loaded the file. */
  before(id: string): string | undefined;
  here(id: string): boolean;
  there(id: string): boolean;
  held: Marks;
}

/** Who has edited what since the old window saved last, or since it loaded the file. */
function compare(mine: Workspace, older: Workspace): Edits {
  const here = marksOf(mine);
  const there = marksOf(older);
  // Version 0.2.0 carries along the fields it does not know. So `marks` and `held` in `older`
  // are from the moment when it loaded the file. If `held` differs by now, it has saved since.
  const before = (id: string): string | undefined =>
    mine.held?.[id] === older.held?.[id] ? older.marks?.[id] : mine.held?.[id];
  const saved = Object.entries(there).filter(([id, mark]) => mark !== before(id));
  return {
    before,
    here: (id) => here[id] !== undefined && here[id] !== before(id),
    there: (id) => there[id] !== before(id) && there[id] !== here[id],
    held: { ...mine.held, ...Object.fromEntries(saved) },
  };
}

/** `items` with each edited one in its place, and the new ones at the end. */
function withEdits<T>(items: T[], edits: T[], idOf: (item: T) => string): T[] {
  const edited = new Map(edits.map((item) => [idOf(item), item]));
  const known = new Set(items.map(idOf));
  return [
    ...items.map((item) => edited.get(idOf(item)) ?? item),
    ...edits.filter((item) => !known.has(idOf(item))),
  ];
}

const COPY = " (old window)";

/**
 * Both windows have edited this request. Nobody can tell which one counts, so both stay.
 * The next key in the old window goes to the same copy, unless someone has edited the copy.
 */
function asCopy(request: RequestDef, mine: Workspace, edits: Edits): RequestDef {
  const isPrevious = (copy: RequestDef): boolean =>
    copy.id.startsWith(`${request.id}-`) &&
    markOf({ ...copy, id: request.id, name: copy.name.slice(0, -COPY.length) }) ===
      edits.before(request.id);
  const id = mine.requests.find(isPrevious)?.id ?? `${request.id}-${markOf(request)}`;
  return { ...request, id, name: request.name + COPY };
}

function editedVariables(scopeId: string, theirs: Variable[], edits: Edits): Variable[] {
  return theirs.filter((variable) => edits.there(variableId(scopeId, variable)));
}

function takeOverVariables(
  scopeId: string,
  ours: Variable[],
  theirs: Variable[],
  edits: Edits
): Variable[] {
  return withEdits(ours, editedVariables(scopeId, theirs, edits), (variable) => variable.key);
}

/** A space that was deleted here comes back when something in it was edited in the old window. */
function takeOverSpaces(
  mine: Workspace,
  older: Workspace,
  requests: RequestDef[],
  edits: Edits
): Space[] {
  const deleted = older.spaces.filter(({ id }) => !mine.spaces.some((space) => space.id === id));
  const edited = deleted.filter(
    ({ id, variables }) =>
      edits.there(id) ||
      editedVariables(id, variables, edits).length > 0 ||
      requests.some((request) => request.spaceId === id)
  );
  return [...mine.spaces, ...edited].map((space) => {
    const other = older.spaces.find(({ id }) => id === space.id);
    if (!other) {
      return space;
    }
    return {
      ...space,
      name: edits.there(space.id) ? other.name : space.name,
      variables: takeOverVariables(space.id, space.variables, other.variables, edits),
    };
  });
}

/**
 * `mine` with the edits of the old window. What is missing there is not removed: that
 * window can have deleted it, but it can also never have seen it.
 */
export function takeOver(mine: Workspace, older: Workspace): Workspace {
  const edits = compare(mine, older);
  const requests = older.requests
    .filter((request) => edits.there(request.id))
    .map((request) => (edits.here(request.id) ? asCopy(request, mine, edits) : request));
  return {
    ...mine,
    spaces: takeOverSpaces(mine, older, requests, edits),
    requests: withEdits(mine.requests, requests, (request) => request.id),
    globals: takeOverVariables(GLOBALS, mine.globals, older.globals, edits),
    held: edits.held,
  };
}

/** The calls of both. Version 0.2.0 saves an empty list only when someone clears the history. */
export function takeOverHistory(mine: HistoryEntry[], older: HistoryEntry[]): HistoryEntry[] {
  if (older.length === 0) {
    return older;
  }
  const known = new Set(mine.map((entry) => entry.id));
  const others = older.filter((entry) => !known.has(entry.id));
  return [...mine, ...others].sort((a, b) => b.at - a.at);
}
