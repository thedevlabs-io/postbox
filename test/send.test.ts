// ABOUTME: Tests for real calls to servers on this machine: redirects, and the reason of a failure.
// ABOUTME: Run with `npm test`.

import { after, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";
import type { Credentials } from "../src/core/request";
import { failureOf, send } from "../src/core/send";

const nothing: Credentials = { headers: new Set(), body: false };

const failureAt = async (url: string) =>
  send({ method: "GET", url, headers: [], missing: [] }, nothing, 1000).then(
    () => assert.fail("the call went through"),
    (err: unknown) => failureOf(err, 1000)
  );

test("the reason comes from the cause", async () => {
  // fetch refuses port 1 itself, so this needs no network.
  assert.equal((await failureAt("http://127.0.0.1:1/")).message, "bad port");
});

test("a name with several addresses gives the reason of each", () => {
  const refused = ["connect ECONNREFUSED ::1:3000", "connect ECONNREFUSED 127.0.0.1:3000"];
  const cause = Object.assign(new AggregateError(refused.map((text) => new Error(text))), {
    code: "ECONNREFUSED",
  });
  assert.deepEqual(failureOf(new TypeError("fetch failed", { cause }), 1000), {
    message: refused.join(", "),
    code: "ECONNREFUSED",
  });
});

interface Received {
  method?: string;
  url?: string;
  headers: IncomingHttpHeaders;
  body: string;
}

const servers: Server[] = [];
after(() => servers.forEach((server) => server.close().closeAllConnections()));

/** A server that notes what it gets. Under "/go/307?<address>" it redirects there. */
async function serve(): Promise<{ origin: string; received: Received[] }> {
  const received: Received[] = [];
  const server = createServer((request, response) => {
    void text(request).then((body) => {
      const { method, url = "", headers } = request;
      received.push({ method, url, headers, body });
      const [, status, location] = /^\/go\/(\d+)\?(.*)$/.exec(url) ?? [];
      response.writeHead(Number(status ?? 200), location ? { location: decodeURIComponent(location) } : {});
      response.end("done");
    });
  }).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, received };
}

const go = (origin: string, status: number, to: string): string =>
  `${origin}/go/${status}?${encodeURIComponent(to)}`;

const call = (url: string) =>
  send(
    {
      method: "POST",
      url,
      headers: [["Authorization", "Bearer s3cret"], ["X-Team", "billing"], ["Content-Type", "text/plain"]],
      body: "s3cret",
      missing: [],
    },
    { headers: new Set(["authorization"]), body: true },
    2000
  );

test("an address in an answer that is no redirect is not followed", async () => {
  const { origin, received } = await serve();
  assert.equal((await call(go(origin, 201, "/created"))).status, 201);
  assert.equal(received.length, 1);
});

test("a credential goes to no other host, and does not come back by a detour", async () => {
  const [first, other] = [await serve(), await serve()];
  const back = go(other.origin, 307, `${first.origin}/end`);
  const { status, notice } = await call(go(first.origin, 307, back));

  assert.equal(status, 200);
  assert.equal(
    notice,
    `The server redirected the call to ${other.origin}. Not sent there: Authorization, the body.`
  );
  for (const { method, headers, body } of [other.received[0], first.received[1]]) {
    assert.equal(method, "POST");
    assert.equal(headers["x-team"], "billing");
    assert.deepEqual([headers.authorization, headers["content-type"], body], [undefined, undefined, ""]);
  }
});

test("on the same host everything goes along, as the status says", async () => {
  const { origin, received } = await serve();
  assert.equal((await call(go(origin, 307, "/end"))).notice, undefined);
  assert.equal(received[1].headers.authorization, "Bearer s3cret");
  assert.deepEqual([received[1].method, received[1].body], ["POST", "s3cret"]);

  await call(go(origin, 302, "/\u00c3\u00bcber"));
  const { method, url, headers, body } = received[3];
  assert.deepEqual([method, url, body], ["GET", "/%C3%BCber", ""]);
  assert.equal(headers.authorization, "Bearer s3cret");
  assert.equal(headers["content-type"], undefined);
});

test("a redirect without an address is the answer, and one in circles is a failure", async () => {
  const { origin } = await serve();
  assert.equal((await call(`${origin}/go/302?`)).status, 302);
  await assert.rejects(call(go(origin, 302, "#")), /redirect count exceeded/);
});
