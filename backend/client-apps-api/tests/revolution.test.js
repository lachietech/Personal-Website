import test from "node:test";
import assert from "node:assert/strict";
import session from "express-session";

process.env.NODE_ENV = "development";
process.env.SECRET_KEY = "revolution-integration-session-secret";
process.env.CSRF_SECRET = "revolution-integration-csrf-secret";
process.env.JWT_SECRET = "revolution-integration-jwt-secret";
process.env.REVOLUTION_FRONTEND_URL = "https://revolutionrumble.com.au";
process.env.REVOLUTION_FRONTEND_ORIGINS = "https://revolutionrumble.com.au";
const { createApp } = await import("../../app.js");
const { revolutionDb, clientPortalDb, uniformsDb } = await import(
  "../../shared/config/databases.js"
);
const { initialise } = await import("../../revolution-api/index.js");
const { revolutionSettings, validateRevolutionEnvironment } = await import(
  "../../revolution-api/config.js"
);
const { default: Account } = await import(
  "../../revolution-api/models/Account.js"
);
const { default: AuthAttempt } = await import(
  "../../revolution-api/models/AuthAttempt.js"
);
const { default: Bowler } = await import(
  "../../revolution-api/models/Bowler.js"
);
const { default: Tournament } = await import(
  "../../revolution-api/models/Tournament.js"
);
const { hashPassword } = await import(
  "../../revolution-api/utils/passwords.js"
);
const prefix = "/revolution-rumble";
const origin = process.env.REVOLUTION_FRONTEND_URL;

test("Revolution runs inside the Nielsen backend with isolated sessions, bowler auth, CSRF and public/admin boundaries", async (t) => {
  const ready = revolutionDb.readyState;
  revolutionDb.readyState = 1;
  t.after(() => {
    revolutionDb.readyState = ready;
  });
  for (const model of [Account, AuthAttempt, Bowler])
    t.mock.method(model, "init", async () => model);
  const account = {
    _id: "507f1f77bcf86cd799439021",
    bowler: "507f1f77bcf86cd799439022",
    username: "test.bowler",
    role: "bowler",
    email: "fixture@example.com",
    verifiedAt: new Date(),
    authVersion: 0,
    passwordHash: await hashPassword("Test-passphrase-123"),
  };
  t.mock.method(Account, "findOne", () => ({ select: async () => account }));
  t.mock.method(Account, "findOneAndUpdate", async () => account);
  t.mock.method(Account, "findById", async () => account);
  t.mock.method(AuthAttempt, "findOneAndUpdate", async () => ({ count: 1 }));
  t.mock.method(AuthAttempt, "deleteOne", async () => ({}));
  t.mock.method(Tournament, "find", () => ({
    sort: () => ({ lean: async () => [{ name: "Existing event" }] }),
  }));
  await initialise({ store: new session.MemoryStore() });
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  const base = "http://127.0.0.1:" + server.address().port + prefix;
  const get = (path, headers = {}) =>
    fetch(base + path, { headers: { Origin: origin, ...headers } });
  const response = await get("/api/csrf-token");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  const cookies = response.headers.getSetCookie();
  assert.equal(
    cookies.length,
    1,
    "Revolution does not create Nielsen portal sessions",
  );
  assert.match(cookies[0], /^revolution.sid=/);
  assert.match(cookies[0], /Path=\/revolution-rumble/);
  let cookie = cookies[0].split(";")[0];
  let token = (await response.json()).csrfToken;
  const post = (path, body, csrf = true) =>
    fetch(base + path, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie,
        "Content-Type": "application/json",
        ...(csrf ? { "X-CSRF-Token": token } : {}),
      },
      body: JSON.stringify(body),
    });
  assert.equal(
    (
      await post(
        "/api/auth/login",
        {
          role: "bowler",
          username: account.username,
          password: "Test-passphrase-123",
        },
        false,
      )
    ).status,
    403,
  );
  const login = await post("/api/auth/login", {
    role: "bowler",
    username: account.username,
    password: "Test-passphrase-123",
  });
  assert.equal(login.status, 200);
  token = (await login.json()).csrfToken;
  cookie = login.headers.getSetCookie()[0].split(";")[0];
  assert.equal(
    (await (await get("/api/auth/session", { Cookie: cookie })).json()).account
      .username,
    account.username,
  );
  assert.equal(
    (await get("/api/registrations", { Cookie: cookie })).status,
    403,
  );
  assert.equal(
    (
      await get("/api/registrations", {
        "X-Nielsen-Portal": "forged.old.bridge",
      })
    ).status,
    403,
  );
  assert.deepEqual(await (await get("/api/tournaments")).json(), [
    { name: "Existing event" },
  ]);
  assert.equal(
    (
      await fetch(base + "/api/tournaments", {
        headers: { Origin: "https://untrusted.example" },
      })
    ).status,
    403,
  );
  const logout = await post("/api/auth/logout", {});
  assert.equal(logout.status, 200);
  assert.match(logout.headers.getSetCookie()[0], /^revolution.sid=;/);
  assert.match(logout.headers.getSetCookie()[0], /Path=\/revolution-rumble/);
  revolutionDb.readyState = 0;
  assert.equal((await get("/api/tournaments")).status, 503);
});

test("Revolution retains its collections and query operators on a separate database handle", () => {
  for (const model of [Account, AuthAttempt, Bowler, Tournament]) {
    assert.equal(model.db, revolutionDb);
    assert.notEqual(model.db, clientPortalDb);
    assert.notEqual(model.db, uniformsDb);
  }
  const query = Account.find({
    verifiedAt: { $exists: true },
    role: { $in: ["bowler", "admin"] },
  });
  query._castConditions();
  assert.ok(!query.error());
  assert.deepEqual(query.getFilter().role, { $in: ["bowler", "admin"] });
});

test("Revolution configuration remains namespaced and validates production email and session settings", () => {
  const env = {
    NODE_ENV: "production",
    MONGO_URI_REVOLUTION: "mongodb://fixture/revolution",
    SECRET_KEY: "long-test-secret-with-at-least-32-characters",
    REVOLUTION_FROM_EMAIL: "sender@example.com",
    REVOLUTION_RESEND_API_KEY: "fixture",
  };
  assert.doesNotThrow(() => validateRevolutionEnvironment(env));
  assert.equal(
    revolutionSettings(env).frontendUrl,
    "https://revolutionrumble.com.au",
  );
  assert.throws(() =>
    validateRevolutionEnvironment({ ...env, REVOLUTION_FROM_EMAIL: "" }),
  );
  assert.throws(() =>
    revolutionSettings({
      ...env,
      REVOLUTION_FRONTEND_ORIGINS: "https://evil.example/path",
    }),
  );
});
