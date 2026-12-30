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
import { emptyAuth, emptyBody, type RequestDef, type Workspace } from "../src/core/types";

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
    { key: "Proxy-Authorization", value: "Basic typed-proxy", enabled: true },
    { key: "Cookie", value: "session=typed-cookie", enabled: true },
    { key: "X-API-Key", value: "typed-key", enabled: true },
  ];
  const file = buildExport(typed, "2026-08-07T00:00:00Z");
  assert.equal(JSON.stringify(file).includes("typed-"), false);
  assert.deepEqual(requestsWithTypedCredentials(typed), ["List users"]);
  assert.deepEqual(requestsWithTypedCredentials(workspace()), []);

  typed.requests[0].auth = emptyAuth();
  assert.deepEqual(requestsWithTypedCredentials(typed), ["List users"]);
});

test("a variable does not hide what is typed beside it", () => {
  const exported = (change: Partial<RequestDef>): RequestDef => {
    const file = workspace();
    Object.assign(file.requests[0], { auth: emptyAuth() }, change);
    return buildExport(file, "2026-08-07T00:00:00Z").spaces[0].requests[0] as RequestDef;
  };
  const header = (key: string, value: string): string =>
    exported({ headers: [{ key, value, enabled: true }] }).headers[0].value;

  for (const typed of ["{{prefix}}typed", "typed {{suffix}}", "typed={{suffix}}"]) {
    const { token, username, password } = exported({
      auth: { ...emptyAuth(), token: typed, username: typed, password: typed },
    }).auth;
    assert.deepEqual([token, username, password], ["", "", ""], typed);
    assert.equal(header("X-API-Key", typed), "", typed);
  }
  assert.equal(header("Authorization", "Bearer {{prefix}}typed"), "");
  assert.equal(header("Authorization", "typed "), "");
  assert.equal(header("Cookie", "session=typed; theme={{theme}}"), "");
  assert.equal(header("Cookie", "session=dHlwZWQ="), "");

  for (const [key, harmless] of [
    ["Authorization", "Bearer {{ token }}"],
    ["Cookie", "connect.sid={{sid}}; theme={{theme}}"],
    ["X-API-Key", "{{id}}.{{key}}"],
    ["Accept", "application/json"],
  ]) {
    assert.equal(header(key, harmless), harmless);
  }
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

test("descriptions and settings survive the round trip, and a file without them imports as before", () => {
  const described = workspace();
  const row = { key: "X-Trace", value: "1", enabled: false, description: "For the logs" };
  Object.assign(described.requests[0], { headers: [row], settings: { timeoutMs: 5000, followRedirects: false } });
  const file = JSON.parse(JSON.stringify(buildExport(described, "2026-08-07T00:00:00Z"))) as unknown;
  const [imported] = parseImport(file)?.spaces[0].requests ?? [];
  assert.deepEqual(imported.headers, [row]);
  assert.deepEqual(imported.settings, { timeoutMs: 5000, followRedirects: false });

  const [plain] = parseImport(JSON.parse(JSON.stringify(buildExport(workspace(), "now"))))?.spaces[0].requests ?? [];
  assert.ok(!("settings" in plain));
  assert.deepEqual(plain.params, [{ key: "page", value: "1", enabled: true }]);
});

test("junk in the new fields of a file is dropped", () => {
  const file = JSON.parse(JSON.stringify(buildExport(workspace(), "now"))) as {
    spaces: { requests: Record<string, unknown>[] }[];
  };
  const [request] = file.spaces[0].requests;
  request.params = [{ key: "a", value: "1", enabled: true, description: { text: "x" } }];
  request.settings = { timeoutMs: "soon", followRedirects: "no", maxRedirects: -1, other: "x" };
  const [imported] = parseImport(file)?.spaces[0].requests ?? [];
  assert.deepEqual(imported.params, [{ key: "a", value: "1", enabled: true }]);
  assert.equal(imported.settings, undefined);
});

test("the description of a header stays when its typed credential is left out", () => {
  const typed = workspace();
  const row = { key: "Authorization", value: "Bearer typed-key", enabled: true, description: "From the team page" };
  typed.requests[0].headers = [row];
  const text = JSON.stringify(buildExport(typed, "now"));
  assert.ok(!text.includes("typed-key"));
  assert.ok(text.includes("From the team page"));
});
