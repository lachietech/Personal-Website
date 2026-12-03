import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { signPortalRequest, verifyPortalRequest } from "../bridge.js";
import { revolutionPathAllowed } from "../modules/revolution.js";

process.env.NODE_ENV = "development";
process.env.SECRET_KEY = "client-app-tests-session-secret";
process.env.CSRF_SECRET = "client-app-tests-csrf-secret";
process.env.JWT_SECRET = "client-app-tests-jwt-secret";
const { createApp } = await import("../../app.js");
const { default: User } = await import("../../main-api/models/User.js");
const { default: Client } = await import("../../main-api/models/Client.js");
const { default: ClientApp } = await import("../models/ClientApp.js");
const { default: Notice } = await import(
  "../../senior-citz-api/models/notice.js"
);
const { default: Timetable } = await import(
  "../../senior-citz-api/models/timetable.js"
);
const { default: Sales } = await import(
  "../../hfssuniforms-api/models/Sales.js"
);
const { default: UniformUser } = await import(
  "../../hfssuniforms-api/models/User.js"
);
const { default: UniformAudit } = await import(
  "../../hfssuniforms-api/models/AuditLog.js"
);
const { default: SandgateAdmin } = await import(
  "../../senior-citz-api/models/admin.js"
);
const { seniorCitzDb, uniformsDb, revolutionDb } = await import(
  "../../shared/config/databases.js"
);
const { default: Tournament } = await import(
  "../../revolution-api/models/Tournament.js"
);
const { portalDestination } = await import(
  "../../../frontend/src/apps/client-portal/utils/appRoutes.js"
);

const adminId = "507f1f77bcf86cd799439001";
const ownerA = "507f1f77bcf86cd799439002";
const ownerB = "507f1f77bcf86cd799439003";
const clientA = "507f1f77bcf86cd799439004";
const clientB = "507f1f77bcf86cd799439005";
const appA = "507f1f77bcf86cd799439006";
const appB = "507f1f77bcf86cd799439007";
const appC = "507f1f77bcf86cd799439008";
const noteId = "507f1f77bcf86cd799439009";
const secret = "a-test-only-bridge-secret-of-at-least-32-bytes";
const root = "/clientportal/api/apps";

test("bridge signatures bind actor, method, target, audience and a short expiry", () => {
  const params = {
    secret,
    actor: { id: ownerA, username: "client-a" },
    clientId: clientA,
    method: "PUT",
    path: `/api/tournaments/${noteId}`,
    now: 100000,
  };
  const token = signPortalRequest(params);
  const verify = {
    secret,
    method: params.method,
    path: params.path,
    now: 100000,
  };
  assert.equal(verifyPortalRequest(token, verify).sub, ownerA);
  for (const change of [
    { secret: "another-long-test-only-secret-to-reject-it" },
    { method: "DELETE" },
    { path: "/api/auth/login" },
    { now: 131000 },
  ])
    assert.equal(verifyPortalRequest(token, { ...verify, ...change }), null);
  assert.equal(verifyPortalRequest(token + "x", verify), null);
  assert.throws(() => signPortalRequest({ ...params, secret: "short" }));
  assert.equal(revolutionPathAllowed("POST", "/results"), true);
  assert.equal(revolutionPathAllowed("POST", "/auth/login"), false);
  assert.equal(revolutionPathAllowed("GET", "/../auth/me"), false);
  assert.equal(revolutionPathAllowed("GET", "/%2e%2e/auth/me"), false);
  assert.equal(revolutionPathAllowed("POST", "/reservations"), false);
});

test("client app assignments and local native APIs enforce client ownership and CSRF", async (t) => {
  const dbStates = [
    seniorCitzDb.readyState,
    uniformsDb.readyState,
    revolutionDb.readyState,
  ];
  seniorCitzDb.readyState = uniformsDb.readyState = revolutionDb.readyState = 1;
  t.after(() => {
    [seniorCitzDb.readyState, uniformsDb.readyState, revolutionDb.readyState] =
      dbStates;
  });
  const rows = new Map([
    [
      appA,
      {
        _id: appA,
        clientId: clientA,
        moduleKey: "sandgate-seniors",
        name: "Sandgate",
        enabled: true,
      },
    ],
    [
      appB,
      {
        _id: appB,
        clientId: clientB,
        moduleKey: "uniforms",
        name: "Uniforms",
        enabled: true,
      },
    ],
    [
      appC,
      {
        _id: appC,
        clientId: clientA,
        moduleKey: "revolution-rumble",
        name: "Revolution",
        enabled: true,
      },
    ],
  ]);
  let clientExists = true;
  let inactive = false;
  const queryFilters = [];
  const matching = (filter) =>
    [...rows.values()].filter((row) =>
      Object.entries(filter).every(([key, value]) => row[key] === value),
    );
  t.mock.method(User, "findById", (id) => ({
    select: async () => ({
      _id: id,
      username: id === adminId ? "admin" : "client",
      role: id === adminId ? "admin" : "client",
      clientId: id === ownerA ? clientA : id === ownerB ? clientB : null,
      active: !inactive,
    }),
  }));
  t.mock.method(Client, "exists", async () => clientExists);
  t.mock.method(ClientApp, "findById", (id) => ({
    lean: async () => rows.get(id) || null,
  }));
  t.mock.method(ClientApp, "find", (filter) => {
    queryFilters.push(filter);
    const chain = {
      populate: () => chain,
      sort: () => chain,
      lean: async () => matching(filter).map((row) => ({ ...row })),
    };
    return chain;
  });
  t.mock.method(ClientApp, "create", async (value) => {
    if ([...rows.values()].some((row) => row.moduleKey === value.moduleKey))
      throw { code: 11000 };
    const row = { _id: appA, ...value };
    rows.set(appA, row);
    return row;
  });
  t.mock.method(ClientApp, "findByIdAndUpdate", async (id, update) => {
    const row = rows.get(id);
    if (!row) return null;
    Object.assign(row, update.$set);
    return row;
  });
  t.mock.method(ClientApp, "findByIdAndDelete", async (id) => {
    const old = rows.get(id);
    rows.delete(id);
    return old;
  });
  let notices = [];
  t.mock.method(Notice, "find", () => ({ sort: async () => notices }));
  t.mock.method(Notice, "create", async (value) => {
    const row = { _id: noteId, ...value };
    notices.push(row);
    return row;
  });
  t.mock.method(Notice, "findByIdAndUpdate", async (_id, value) => {
    Object.assign(notices[0], value);
    return notices[0];
  });
  t.mock.method(Notice, "findByIdAndDelete", async () => notices.shift());
  t.mock.method(Timetable, "getCurrent", async () => [
    { day: "Monday", hours: "9–5", activities: "Bingo" },
  ]);
  t.mock.method(Timetable, "findOneAndUpdate", async (_filter, value) => value);
  t.mock.method(Sales, "find", () => ({ lean: async () => [] }));
  let registeredAdmin;
  t.mock.method(SandgateAdmin, "exists", async () => false);
  t.mock.method(SandgateAdmin, "create", async (value) => {
    registeredAdmin = value;
    return value;
  });
  t.mock.method(UniformUser, "find", () => ({
    select: () => ({ sort: async () => [] }),
  }));
  t.mock.method(UniformAudit, "find", () => ({
    sort: () => ({ limit: () => ({ select: async () => [] }) }),
  }));
  let tournamentSaves = 0;
  t.mock.method(Tournament.prototype, "save", async function () {
    tournamentSaves++;
    return this;
  });
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const tokenResponse = await fetch(base + "/csrf-token");
  const csrfToken = (await tokenResponse.json()).csrfToken;
  const cookies = tokenResponse.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
  const request = (
    url,
    { user = ownerA, method = "GET", body, csrf = true } = {},
  ) =>
    fetch(base + root + url, {
      method,
      headers: {
        Origin: "http://localhost:5173",
        Cookie: `${cookies}${user ? `; client_portal_session=${jwt.sign({ sub: user, role: "admin", clientId: clientA }, process.env.JWT_SECRET)}` : ""}`,
        ...(csrf ? { "x-csrf-token": csrfToken } : {}),
        ...(body && !(body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
      },
      ...(body === undefined
        ? {}
        : { body: body instanceof FormData ? body : JSON.stringify(body) }),
    });
  assert.equal((await request("", { user: null })).status, 401);
  assert.equal(
    (await request("/catalog")).status,
    403,
    "forged JWT role is ignored",
  );
  assert.equal((await request(`/clients/${clientB}`)).status, 403);
  const catalog = await (await request("/catalog", { user: adminId })).json();
  assert.deepEqual(catalog.modules.map((site) => site.moduleKey).sort(), [
    "logan-city-tenpin",
    "revolution-rumble",
    "sandgate-seniors",
    "steven-bone",
    "uniforms",
  ]);
  const list = await (await request(`?clientId=${clientB}`)).json();
  assert.deepEqual(queryFilters.at(-1), { clientId: clientA, enabled: true });
  assert.deepEqual(
    list.apps.map((app) => app.id),
    [appA, appC],
  );
  assert.equal((await request(`/${appB}`)).status, 404);
  for (const method of ["GET", "POST", "PUT", "DELETE"])
    assert.equal(
      (
        await request(`/${appB}/api/sales`, {
          method,
          ...(method === "GET" ? {} : { body: {} }),
        })
      ).status,
      404,
    );
  assert.equal(
    (await request(`/${appB}/api/sales`, { user: adminId })).status,
    200,
    "owner can open another client's assigned app",
  );
  assert.equal(
    (await request(`/${appB}/api/sales`, { user: ownerB })).status,
    200,
  );
  process.env.UNIFORMS_PORTAL_ONLY = "true";
  process.env.SENIOR_CITZ_PORTAL_ONLY = "true";
  t.after(() => {
    delete process.env.UNIFORMS_PORTAL_ONLY;
    delete process.env.SENIOR_CITZ_PORTAL_ONLY;
  });
  const nativeIdentity = await request(`/${appB}/api/auth/me`, {
    user: ownerB,
  });
  assert.equal(nativeIdentity.status, 200);
  assert.equal((await nativeIdentity.json()).user.id, ownerB);
  for (const operation of ["users", "audit-logs"]) {
    assert.equal(
      (await request(`/${appB}/api/auth/${operation}`, { user: ownerB }))
        .status,
      200,
    );
    assert.equal(
      (await request(`/${appB}/api/auth/${operation}`)).status,
      404,
      "native access tools remain scoped to the assigned client",
    );
  }
  for (const operation of ["setup", "login", "change-password"]) {
    assert.equal(
      (
        await request(`/${appB}/api/auth/${operation}`, {
          user: ownerB,
          method: "POST",
          body: {},
        })
      ).status,
      404,
    );
  }
  assert.equal(
    (
      await request(`/${appA}/api/auth/register`, {
        method: "POST",
        body: { username: "native-admin", password: "Test-password-123" },
      })
    ).status,
    201,
  );
  assert.equal(registeredAdmin.username, "native-admin");
  assert.equal(
    (
      await request(`/${appA}/api/auth/register`, {
        method: "POST",
        body: { username: "native-admin", password: "Test-password-123" },
        user: ownerB,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(`/${appA}/api/auth/register`, {
        method: "POST",
        body: { username: "native-admin", password: "short" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(`/${appA}/api/notices`, {
        method: "POST",
        body: { title: "News", content: "Text" },
        csrf: false,
      })
    ).status,
    403,
  );
  const form = new FormData();
  form.set("title", "News");
  form.set("content", "Welcome");
  form.set(
    "image",
    new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }),
    "photo.png",
  );
  assert.equal(
    (await request(`/${appA}/api/notices`, { method: "POST", body: form }))
      .status,
    201,
  );
  assert.equal(
    (await (await request(`/${appA}/api/notices`)).json())[0].imageUrl,
    "data:image/png;base64,iVBORw==",
  );
  assert.equal(
    (
      await request(`/${appA}/api/notices/${noteId}`, {
        method: "PUT",
        body: { title: "Changed", content: "New text" },
      })
    ).status,
    200,
  );
  assert.ok(notices[0].image, "editing without image retains existing image");
  assert.equal(
    (
      await request(`/${appA}/api/timetable`, {
        method: "PUT",
        body: { entries: [null] },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(`/${appA}/api/timetable`, {
        method: "PUT",
        body: {
          entries: [{ day: "Tuesday", hours: "9–5", activities: "Bowls" }],
        },
      })
    ).status,
    200,
  );
  const bad = new FormData();
  bad.set("image", new Blob(["<svg/>"], { type: "image/svg+xml" }), "bad.svg");
  assert.equal(
    (await request(`/${appA}/api/notices`, { method: "POST", body: bad }))
      .status,
    400,
  );
  const tournament = await request(`/${appC}/api/tournaments`, {
    method: "POST",
    body: { name: "Portal event" },
  });
  assert.equal(tournament.status, 201);
  assert.equal(tournament.headers.getSetCookie().length, 0);
  assert.equal((await tournament.json()).name, "Portal event");
  assert.equal(
    tournamentSaves,
    1,
    "portal creates tournaments in the local API",
  );
  assert.equal(
    (await request(`/${appC}/api/tournaments`, { user: ownerB })).status,
    404,
  );
  assert.equal(
    tournamentSaves,
    1,
    "wrong-client requests never reach local handlers",
  );
  assert.equal(
    (await request(`/${appC}/api/auth/login`, { method: "POST", body: {} }))
      .status,
    404,
  );
  assert.equal(tournamentSaves, 1);
  assert.equal(
    (
      await request(`/clients/${clientA}`, {
        user: adminId,
        method: "POST",
        body: {
          name: "Duplicate",
          moduleKey: "sandgate-seniors",
          enabled: true,
        },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request(`/clients/${clientA}`, {
        user: adminId,
        method: "POST",
        body: { name: "Unknown", moduleKey: "arbitrary-url", enabled: true },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(`/${appA}`, {
        user: adminId,
        method: "PATCH",
        body: { name: "Escalate", enabled: true, clientId: clientB },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(`/${appA}`, {
        method: "PATCH",
        body: { name: "Client cannot edit grants", enabled: false },
      })
    ).status,
    403,
  );
  for (const websiteUrl of [
    "javascript:alert(1)",
    "http://example.com",
    "https://user:password@example.com",
    {},
    "not-a-url",
  ]) {
    assert.equal(
      (
        await request(`/${appA}`, {
          user: adminId,
          method: "PATCH",
          body: { name: "Sandgate", enabled: true, websiteUrl },
        })
      ).status,
      400,
    );
  }
  const updated = await request(`/${appA}`, {
    user: adminId,
    method: "PATCH",
    body: {
      name: "Sandgate",
      enabled: true,
      websiteUrl: "https://example.com",
    },
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).app.websiteUrl, "https://example.com/");
  assert.equal(
    (
      await request(`/${appA}`, {
        user: adminId,
        method: "PATCH",
        body: { name: "Paused", enabled: false },
      })
    ).status,
    200,
  );
  assert.equal(
    (await request(`/${appA}/api/notices`)).status,
    404,
    "revoking a grant takes effect on the next request",
  );
  assert.equal(
    (await request(`/${appA}`, { user: adminId, method: "DELETE" })).status,
    200,
  );
  assert.equal(
    (
      await request(`/clients/${clientB}`, {
        user: adminId,
        method: "POST",
        body: {
          name: "Reassigned",
          moduleKey: "sandgate-seniors",
          enabled: true,
        },
      })
    ).status,
    201,
  );
  assert.equal(
    (await request(`/${appA}/api/notices`)).status,
    404,
    "old client loses access after reassignment",
  );
  assert.equal(
    (await request(`/${appA}/api/notices`, { user: ownerB })).status,
    200,
  );
  clientExists = false;
  assert.equal(
    (await request(`/${appA}/api/notices`, { user: ownerB })).status,
    404,
    "deleted client records cannot retain access",
  );
  clientExists = true;
  inactive = true;
  assert.equal(
    (await request(`/${appA}/api/notices`, { user: ownerB })).status,
    401,
  );
});

test("website app links survive login without accepting arbitrary redirect targets", () => {
  assert.equal(
    portalDestination(`/clientportal/website-admin?app=${appA}`),
    `/clientportal/website-admin?app=${appA}`,
  );
  assert.equal(
    portalDestination("/clientportal/website-admin?site=revolution-rumble"),
    "/clientportal/website-admin?site=revolution-rumble",
  );
  assert.equal(
    portalDestination("/clientportal/website-admin?site=https://evil.example"),
    "/clientportal/website-admin",
  );
  assert.equal(
    portalDestination("//evil.example/clientportal/website-admin"),
    "/clientportal",
  );
});
