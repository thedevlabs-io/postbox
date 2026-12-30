// ABOUTME: Compares the headers that the Headers table calls automatic with those of a real call.
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { autoHeaders } from "../src/core/autoHeaders";
import { buildRequest } from "../src/core/request";
import { emptyAuth, emptyBody, type RequestDef } from "../src/core/types";

const request = (change: Partial<RequestDef>): RequestDef => ({
  id: "r",
  spaceId: "s",
  name: "r",
  method: "GET",
  url: "",
  params: [],
  headers: [],
  body: emptyBody(),
  auth: emptyAuth(),
  ...change,
});

test("a call carries the headers that the table names, with these values", async (t) => {
  let received: IncomingHttpHeaders = {};
  const server = createServer(({ headers }, response) => {
    received = headers;
    response.end();
  }).listen(0, "127.0.0.1");
  t.after(() => server.close().closeAllConnections());
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const auth = { ...emptyAuth(), kind: "bearer" as const, token: "s3cret" };
  const typed = [{ key: "accept", value: "text/html", enabled: true }];
  const calls = [
    request({ url }),
    request({ url, headers: typed, auth }),
    request({ url, method: "POST" }),
    request({ url, method: "POST", body: { ...emptyBody(), mode: "text", text: "a" }, auth: { ...auth, kind: "apiKey" } }),
    request({ url, method: "DELETE" }),
    request({ url, method: "DELETE", body: { ...emptyBody(), mode: "json", text: "{}" } }),
    request({ url, method: "OPTIONS" }),
    request({ url, method: "HEAD" }),
    request({ url, method: "PATCH" }),
    request({ url, method: "PUT", body: { ...emptyBody(), mode: "json", text: "{}" }, auth: { ...auth, kind: "basic", username: "u" } }),
    request({ url, method: "PATCH", body: { ...emptyBody(), mode: "form" }, auth: { ...auth, token: " " } }),
  ];
  for (const call of calls) {
    const { method, headers, body } = buildRequest(call, { globals: [], space: [] });
    await fetch(url, { method, headers, body });
    const auto = autoHeaders(call);
    const names = [...auto.map(({ name }) => name), ...call.headers.map(({ key }) => key)];
    assert.deepEqual(names.map((name) => name.toLowerCase()).sort(), Object.keys(received).sort(), method);
    for (const { name, value } of auto.filter((one) => one.value !== "")) {
      assert.equal(received[name.toLowerCase()], value, name);
    }
    assert.ok(!JSON.stringify(auto).includes("s3cret"));
  }
});
