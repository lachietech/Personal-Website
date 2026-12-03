import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";

test("standalone Revolution bounds health, preflights, auth and unknown routes before sessions and parsing", async t => {
  const origin = "https://bowling.example";
  const server = createApp({
    sessionSecret: "rate-limit-test-session-secret-with-32-characters",
    frontendOrigins: [origin],
  }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  // Preflights consume the same budget even though CORS terminates them early.
  for (let i = 0; i < 1000; i++) {
    const response = await fetch(base + "/api/auth/login", {
      method: "OPTIONS", headers: { Origin: origin },
    });
    assert.equal(response.status, 204);
  }
  for (const path of ["/health", "/api/csrf-token", "/api/auth/login", "/api/tournaments", "/unknown.js"]) {
    for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const response = await fetch(base + path, {
        method,
        headers: { Origin: origin, "Content-Type": "application/json" },
        ...(method === "POST" ? { body: "{" } : {}),
      });
      assert.equal(response.status, 429, `${method} ${path}`);
      assert.equal(response.headers.get("access-control-allow-origin"), origin);
      assert.equal(response.headers.get("access-control-allow-credentials"), "true");
      assert.match(response.headers.get("access-control-expose-headers"), /Retry-After/);
      assert.equal(response.headers.get("set-cookie"), null);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.ok(Number(response.headers.get("retry-after")) > 0);
      if (method === "HEAD") assert.equal(await response.text(), "");
      else assert.match((await response.json()).error, /Too many/);
    }
  }
  const untrusted = await fetch(base + "/health", { headers: { Origin: "https://evil.example" } });
  assert.equal(untrusted.status, 429);
  assert.equal(untrusted.headers.get("access-control-allow-origin"), null);
  await untrusted.arrayBuffer();
});
