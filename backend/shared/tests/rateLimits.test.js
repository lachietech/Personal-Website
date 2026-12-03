import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createRateLimiter } from "../middleware/createRateLimiter.js";
import { contactLimiter } from "../middleware/rateLimits.js";
import { accountUpdateLimiter } from "../../main-api/config.js";
import { generalLimiter as uniformsLimiter } from "../../hfssuniforms-api/middleware/rateLimits.js";

async function listen(t, app) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function expectRejection(response) {
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get("retry-after")) > 0);
  assert.equal(response.headers.get("ratelimit-remaining"), "0");
  assert.equal(response.headers.get("x-ratelimit-limit"), null);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match((await response.json()).error, /Too many/);
}

test("asset-like API paths still consume the Uniform Shop budget", async t => {
  const app = express();
  app.use(uniformsLimiter);
  app.use((_req, res) => res.sendStatus(204));
  const base = await listen(t, app);
  const response = await fetch(base + "/api/pos/products/export.js");
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("ratelimit-limit"), "600");
  assert.equal(response.headers.get("ratelimit-remaining"), "599");
});

test("feature limits return JSON and reject before parsing or route work", async t => {
  for (const [limiter, limit] of [[contactLimiter, 3], [accountUpdateLimiter, 20]]) {
    const app = express();
    let calls = 0;
    app.use(limiter, express.json());
    app.use((_req, res) => { calls++; res.sendStatus(204); });
    const base = await listen(t, app);
    for (let i = 0; i < limit; i++) {
      assert.equal((await fetch(base, { method: "POST" })).status, 204);
    }
    await expectRejection(await fetch(base, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{",
    }));
    assert.equal(calls, limit);
  }
});

test("rotating IPv6 addresses within a subnet does not evade the budget", async t => {
  const app = express();
  app.set("trust proxy", "loopback");
  app.use(createRateLimiter({ limit: 1 }));
  app.use((_req, res) => res.sendStatus(204));
  const base = await listen(t, app);
  const send = ip => fetch(base, { headers: { "X-Forwarded-For": ip } });
  assert.equal((await send("2001:db8:abcd:1200::1")).status, 204);
  await expectRejection(await send("2001:db8:abcd:12ff::2"));
  assert.equal((await send("2001:db8:abcd:1300::1")).status, 204);
});

test("untrusted peers cannot reset their budget with forwarding headers", async t => {
  const app = express();
  // Only this fixture's unreachable proxy is trusted, never the actual peer.
  app.set("trust proxy", "192.0.2.1");
  app.use(createRateLimiter({ limit: 1 }));
  app.use((_req, res) => res.sendStatus(204));
  const base = await listen(t, app);
  assert.equal((await fetch(base, { headers: { "X-Forwarded-For": "198.51.100.1" } })).status, 204);
  await expectRejection(await fetch(base, { headers: { "X-Forwarded-For": "198.51.100.2" } }));
});

test("different policies have independent counters on the same request", async t => {
  const app = express();
  const short = createRateLimiter({ limit: 1 });
  app.use(createRateLimiter({ limit: 3 }));
  app.use("/strict", short);
  app.use((_req, res) => res.sendStatus(204));
  const base = await listen(t, app);
  assert.equal((await fetch(base + "/strict")).status, 204);
  await expectRejection(await fetch(base + "/strict"));
  assert.equal((await fetch(base + "/other")).status, 204);
  await expectRejection(await fetch(base + "/other"));
});
