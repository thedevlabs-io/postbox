// ABOUTME: Tests for export/import — above all, that exports never carry a secret value.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildExport,
  parseImport,
  requestsWithTypedCredentials,
  secretsNeedingValues,
  uniqueName,
} from "../src/core/portability";
import { emptyAuth, emptyBody, type Workspace } from "../src/core/types";

function workspace(): Workspace {
  return {
    version: 1,
    globals: [{ key: "ua", value: "postbox", secret: false }],
    spaces: [{ id: "s1", name: "thedevlabs", variables: [{ key: "token", value: "live-key", secret: true }] }],
    requests: [
      {
        id: "r1",
        spaceId: "s1",
        name: "List users",
        method: "GET",
        url: "{{base}}/users",
        params: [{ key: "page", value: "1", enabled: true }],
        headers: [],
        body: emptyBody(),
        auth: { ...emptyAuth(), kind: "bearer", token: "{{token}}" },
      },
    ],
  };
}

test("a secret's value never reaches the export", () => {
  const file = buildExport(workspace(), "2026-08-07T00:00:00Z");
  assert.equal(JSON.stringify(file).includes("live-key"), false);
  assert.deepEqual(file.spaces[0].variables, [{ key: "token", value: "", secret: true }]);
});

test("a typed credential never reaches the export, not even one of another auth kind", () => {
  const typed = workspace();
  typed.requests[0].auth = {
    kind: "none",
    token: "typed-token",
    username: "typed-user",
    password: "typed-password",
    headerName: "X-Key",
  };
  typed.requests[0].headers = [
    { key: "authorization", value: "Bearer typed-header", enabled: false },
    { key: "Cookie", value: "session={{session}}", enabled: true },
    { key: "Accept", value: "application/json", enabled: true },
  ];
  const file = buildExport(typed, "2026-08-07T00:00:00Z");
  assert.equal(JSON.stringify(file).includes("typed-"), false);
  assert.deepEqual(
    file.spaces[0].requests[0].headers.map((row) => row.value),
    ["", "session={{session}}", "application/json"]
  );
  assert.deepEqual(requestsWithTypedCredentials(typed), ["List users"]);
  assert.deepEqual(requestsWithTypedCredentials(workspace()), []);
});

test("plain variables and request definitions survive the round trip", () => {
  const file = buildExport(workspace(), "2026-08-07T00:00:00Z");
  const parsed = parseImport(JSON.parse(JSON.stringify(file)));
  assert.ok(parsed);
  if (!parsed) return;
  assert.deepEqual(parsed.globals, [{ key: "ua", value: "postbox", secret: false }]);
  assert.equal(parsed.spaces[0].requests[0].url, "{{base}}/users");
  assert.equal(parsed.spaces[0].requests[0].auth.kind, "bearer");
  assert.equal(parsed.spaces[0].requests[0].auth.token, "{{token}}");
  assert.equal(parsed.spaces[0].requests[0].params[0].key, "page");
});

test("internal ids are not exported — imports get fresh ones", () => {
  const file = buildExport(workspace(), "2026-08-07T00:00:00Z");
  const raw = JSON.stringify(file);
  assert.equal(raw.includes('"id"'), false);
  assert.equal(raw.includes("spaceId"), false);
});

test("a file from elsewhere is rejected", () => {
  assert.equal(parseImport({ format: "postman", spaces: [] }), undefined);
  assert.equal(parseImport(null), undefined);
  assert.equal(parseImport("nope"), undefined);
});

test("hand-edited files import without crashing, dropping junk", () => {
  const parsed = parseImport({
    format: "postbox",
    spaces: [{ name: 42, requests: [{ method: "TELEPORT", url: null }] }],
  });
  assert.ok(parsed);
  if (!parsed) return;
  assert.equal(parsed.spaces[0].name, "Imported");
  assert.equal(parsed.spaces[0].requests[0].method, "GET");
  assert.equal(parsed.spaces[0].requests[0].url, "");
});

test("a secret value present in a tampered file is still not imported", () => {
  const parsed = parseImport({
    format: "postbox",
    spaces: [{ name: "X", variables: [{ key: "token", value: "leaked", secret: true }], requests: [] }],
  });
  assert.equal(parsed?.spaces[0].variables[0].value, "");
});

test("importing never overwrites an existing space name", () => {
  assert.equal(uniqueName("thedevlabs", []), "thedevlabs");
  assert.equal(uniqueName("thedevlabs", ["thedevlabs"]), "thedevlabs (2)");
  assert.equal(uniqueName("thedevlabs", ["thedevlabs", "thedevlabs (2)"]), "thedevlabs (3)");
});

test("secrets needing values are named per scope", () => {
  const parsed = parseImport(buildExport(workspace(), "2026-08-07T00:00:00Z"));
  assert.ok(parsed);
  if (!parsed) return;
  assert.deepEqual(secretsNeedingValues(parsed), ["thedevlabs.token"]);
});
