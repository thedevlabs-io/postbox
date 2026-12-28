// ABOUTME: Tests that a failed call names its reason instead of "fetch failed".
// ABOUTME: Run with `npm test`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { failureOf, send } from "../src/core/send";

const failureAt = async (url: string) =>
  send({ method: "GET", url, headers: [], missing: [] }, 1000).then(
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
