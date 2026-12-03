import test from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";
import * as webpush from "web-push";
import { createFrontendApp } from "../../../frontend/server/app.js";

process.env.NODE_ENV = "development";
process.env.SECRET_KEY = "push-tests-session-secret";
process.env.CSRF_SECRET = "push-tests-csrf-secret";
process.env.JWT_SECRET = "push-tests-jwt-secret";
const { createApp } = await import("../../app.js");
const { default: User } = await import("../../main-api/models/User.js");
const { default: Message } = await import("../models/KonnectMessage.js");
const { default: Subscription } = await import("../models/PushSubscription.js");
const { pushConfiguration, pushEndpoint, pushSubscription } = await import(
  "../utils/push.js"
);
const { notifyNewMessage, pushClient } = await import("../services/push.js");
const { deliverContact } = await import("../services/konnect.js");
const { portalDestination } = await import(
  "../../../frontend/src/apps/client-portal/utils/appRoutes.js"
);

const ownerA = "507f1f77bcf86cd799439011";
const ownerB = "507f1f77bcf86cd799439012";
const messageId = "507f1f77bcf86cd799439013";
const API = "/clientportal/api/konnect/push";
const keys = webpush.generateVAPIDKeys();
const env = {
  WEB_PUSH_PUBLIC_KEY: keys.publicKey,
  WEB_PUSH_PRIVATE_KEY: keys.privateKey,
  WEB_PUSH_SUBJECT: "mailto:push@example.com",
};
const ec = createECDH("prime256v1");
const clientKey = ec.generateKeys().toString("base64url");
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/test-device",
  keys: { p256dh: clientKey, auth: randomBytes(16).toString("base64url") },
};

test("VAPID configuration is optional but partial and mismatched keys fail closed", () => {
  assert.deepEqual(pushConfiguration({}), { enabled: false });
  assert.equal(pushConfiguration(env).publicKey, keys.publicKey);
  for (const invalid of [
    { WEB_PUSH_PUBLIC_KEY: keys.publicKey },
    { ...env, WEB_PUSH_PRIVATE_KEY: webpush.generateVAPIDKeys().privateKey },
    { ...env, WEB_PUSH_SUBJECT: "javascript:alert(1)" },
    { ...env, WEB_PUSH_SUBJECT: "mailto:" },
  ])
    assert.throws(() => pushConfiguration(invalid), /WEB_PUSH/);
});

test("subscription validation allows browser providers and rejects arbitrary outbound destinations", () => {
  assert.deepEqual(pushSubscription(subscription), subscription);
  for (const endpoint of [
    "https://updates.push.services.mozilla.com/wpush/v2/token",
    "https://web.push.apple.com/token",
    "https://wns2.notify.windows.com/token",
  ])
    assert.equal(pushEndpoint(endpoint), endpoint);
  for (const endpoint of [
    "http://fcm.googleapis.com/token",
    "https://127.0.0.1/admin",
    "https://[::1]/admin",
    "https://169.254.169.254/metadata",
    "https://fcm.googleapis.com.evil.example/token",
    "https://fcm.googleapis.com@evil.example/token",
    "https://fcm.googleapis.com:444/token",
    "https://fcm.googleapis.com/token#fragment",
    { $ne: null },
  ])
    assert.throws(() => pushEndpoint(endpoint));
  assert.throws(() =>
    pushSubscription({
      ...subscription,
      keys: { auth: "bad", p256dh: clientKey },
    }),
  );
  assert.throws(() =>
    pushSubscription({
      ...subscription,
      keys: {
        ...subscription.keys,
        p256dh: Buffer.alloc(65, 4).toString("base64url"),
      },
    }),
  );
});

test("web-push generates an encrypted VAPID request with the configured keys", () => {
  const payload = JSON.stringify({ body: "A private test notification" });
  const request = webpush.generateRequestDetails(subscription, payload, {
    vapidDetails: pushConfiguration(env).vapidDetails,
    TTL: 3600,
  });
  assert.equal(request.method, "POST");
  assert.equal(request.headers["Content-Encoding"], "aes128gcm");
  assert.match(request.headers.Authorization, /^vapid /);
  assert.ok(Buffer.isBuffer(request.body));
  assert.ok(!request.body.includes(Buffer.from(payload)));
});

test("the frontend serves the worker as JavaScript and allows same-origin workers", async (t) => {
  const app = createFrontendApp({
    documentDirectory: fileURLToPath(
      new URL("../../../frontend/public/", import.meta.url),
    ),
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const worker = await fetch(base + "/push-sw.js");
  assert.equal(worker.status, 200);
  assert.match(worker.headers.get("content-type"), /javascript/);
  assert.match(
    worker.headers.get("content-security-policy"),
    /worker-src 'self'/,
  );
  assert.match(await worker.text(), /notificationclick/);
  const manifest = await (await fetch(base + "/konnect.webmanifest")).json();
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/clientportal/konnect");
});

test("private subscription routes enforce JWT, CSRF and account ownership", async (t) => {
  Object.assign(process.env, env);
  const rows = new Map();
  let providerError;
  const sent = [];
  t.mock.method(User, "findById", (id) => ({
    select: async () => ({
      _id: id,
      username: id === ownerA ? "owner-a" : "owner-b",
      role: "client",
      active: true,
    }),
  }));
  const matches = (row, query) =>
    row && Object.entries(query).every(([key, value]) => row[key] === value);
  t.mock.method(
    Subscription,
    "findOneAndUpdate",
    async (query, update, options) => {
      assert.deepEqual(Object.keys(query), ["endpoint"]);
      assert.equal(options.upsert, true);
      rows.set(query.endpoint, { _id: "device-id", ...update.$set });
    },
  );
  t.mock.method(Subscription, "exists", async (query) =>
    matches(rows.get(query.endpoint), query),
  );
  t.mock.method(Subscription, "findOne", (query) => ({
    lean: async () => {
      const row = rows.get(query.endpoint);
      return matches(row, query) ? row : null;
    },
  }));
  t.mock.method(Subscription, "deleteOne", async (query) => {
    for (const [endpoint, row] of rows)
      if (matches(row, query)) rows.delete(endpoint);
  });
  t.mock.method(
    pushClient,
    "sendNotification",
    async (target, payload, options) => {
      if (providerError) throw providerError;
      sent.push({ target, payload: JSON.parse(payload), options });
    },
  );
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + API + "/config")).status, 401);
  const csrf = await fetch(base + "/csrf-token");
  const csrfToken = (await csrf.json()).csrfToken;
  const cookies = csrf.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const request = (
    path,
    { user = ownerA, method = "POST", body, token = true } = {},
  ) =>
    fetch(base + API + path, {
      method,
      headers: {
        Cookie: `${cookies}; client_portal_session=${jwt.sign({ sub: user }, process.env.JWT_SECRET)}`,
        Origin: "http://localhost:5173",
        "Content-Type": "application/json",
        ...(token ? { "x-csrf-token": csrfToken } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const configResponse = await request("/config", { method: "GET" });
  assert.match(configResponse.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await configResponse.json(), {
    enabled: true,
    publicKey: keys.publicKey,
  });
  const missing = await request("/unknown", { method: "GET" });
  assert.equal(missing.status, 404);
  assert.equal(
    Number(missing.headers.get("ratelimit-remaining")),
    Number(configResponse.headers.get("ratelimit-remaining")) - 1,
    "falling through child routers must count a request only once",
  );
  await missing.arrayBuffer();
  assert.equal(
    (
      await request("/subscriptions", {
        method: "PUT",
        body: subscription,
        token: false,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/subscriptions", {
        method: "PUT",
        body: { ...subscription, endpoint: "https://localhost/" },
      })
    ).status,
    400,
  );
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await request("/subscriptions", {
          method: "PUT",
          body: { ...subscription, userId: ownerB },
        })
      ).status,
      200,
    );
  assert.equal(rows.size, 1, "refreshing does not duplicate the device");
  assert.equal(
    rows.get(subscription.endpoint).userId,
    ownerA,
    "body cannot choose the owner",
  );
  assert.deepEqual(
    await (
      await request("/status", { body: { endpoint: subscription.endpoint } })
    ).json(),
    { subscribed: true },
  );
  assert.deepEqual(
    await (
      await request("/status", {
        user: ownerB,
        body: { endpoint: subscription.endpoint },
      })
    ).json(),
    { subscribed: false },
  );
  assert.equal(
    (
      await request("/test", {
        user: ownerB,
        body: { endpoint: subscription.endpoint },
      })
    ).status,
    404,
  );
  await request("/subscriptions", {
    user: ownerB,
    method: "DELETE",
    body: { endpoint: subscription.endpoint },
  });
  assert.equal(rows.size, 1, "another account cannot delete this subscription");
  assert.equal(
    (await request("/test", { body: { endpoint: subscription.endpoint } }))
      .status,
    200,
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].options.vapidDetails.privateKey, keys.privateKey);
  providerError = { statusCode: 410 };
  assert.equal(
    (await request("/test", { body: { endpoint: subscription.endpoint } }))
      .status,
    410,
  );
  assert.equal(rows.size, 0, "expired subscriptions are pruned");
  await request("/subscriptions", {
    user: ownerB,
    method: "PUT",
    body: subscription,
  });
  assert.equal(
    rows.get(subscription.endpoint).userId,
    ownerB,
    "explicit opt-in can associate a shared browser with its new account",
  );
  assert.equal(
    (
      await request("/test", {
        user: ownerB,
        body: { endpoint: subscription.endpoint },
      })
    ).status,
    429,
  );
  await request("/subscriptions", {
    user: ownerB,
    method: "DELETE",
    body: { endpoint: subscription.endpoint },
  });
  assert.equal(rows.size, 0);
  for (const name of Object.keys(env)) delete process.env[name];
  assert.deepEqual(await (await request("/config", { method: "GET" })).json(), {
    enabled: false,
    publicKey: null,
  });
  assert.equal(
    (await request("/subscriptions", { method: "PUT", body: subscription }))
      .status,
    503,
  );
});

test("new enquiries notify only active recipients and tolerate failed or expired devices", async (t) => {
  Object.assign(process.env, env);
  const sent = [];
  const deleted = [];
  t.mock.method(User, "find", (query) => {
    assert.equal(query.active, true);
    assert.deepEqual(query._id.$in, [ownerA, ownerB]);
    return { select: () => ({ lean: async () => [{ _id: ownerA }] }) };
  });
  t.mock.method(Subscription, "find", (query) => {
    assert.deepEqual(query.userId.$in, [ownerA]);
    assert.equal(query.vapidPublicKey, keys.publicKey);
    return {
      lean: async () =>
        ["ok", "expired", "offline"].map((id) => ({
          ...subscription,
          endpoint: `${subscription.endpoint}-${id}`,
          _id: id,
          updatedAt: "version",
        })),
    };
  });
  t.mock.method(Subscription, "deleteOne", async (query) => {
    deleted.push(query);
  });
  t.mock.method(
    pushClient,
    "sendNotification",
    async (target, payload, options) => {
      assert.equal(options.TTL, 3600);
      assert.equal(options.timeout, 5000);
      if (target.endpoint.endsWith("expired")) throw { statusCode: 404 };
      if (target.endpoint.endsWith("offline")) throw { statusCode: 503 };
      sent.push(JSON.parse(payload));
    },
  );
  await notifyNewMessage({
    _id: messageId,
    recipients: [{ userId: ownerA }, { userId: ownerB }],
    subject: "Private subject",
    body: "Private body",
    sender: { name: "Private name" },
  });
  assert.equal(sent.length, 1);
  assert.deepEqual(deleted, [{ _id: "expired", updatedAt: "version" }]);
  assert.equal(sent[0].url, `/clientportal/konnect?message=${messageId}`);
  assert.doesNotMatch(JSON.stringify(sent), /Private/);
});

test("a push storage failure cannot undo an accepted enquiry; unsaved enquiries never notify", async (t) => {
  Object.assign(process.env, env);
  const saved = { _id: messageId, recipients: [{ userId: ownerA }] };
  const payload = {
    usernames: ["owner-a"],
    sender: { name: "A", email: "a@example.com" },
    subject: "Hi",
    body: "Hello",
  };
  t.mock.method(User, "find", () => ({
    select: () => ({ lean: async () => [{ _id: ownerA }] }),
  }));
  t.mock.method(Message, "create", async () => saved);
  const calls = t.mock.method(Subscription, "find", () => ({
    lean: async () => {
      throw new Error("storage offline");
    },
  }));
  assert.equal(await deliverContact(payload), saved);
  assert.equal(calls.mock.callCount(), 1);
  t.mock.method(Message, "create", async () => {
    throw new Error("message write failed");
  });
  await assert.rejects(deliverContact(payload), /message write failed/);
  assert.equal(calls.mock.callCount(), 1);
});

test("notification clicks stay on this origin and notification deep links survive sign-in", async () => {
  const handlers = {};
  const shown = [];
  const navigated = [];
  const posted = [];
  const origin = "https://nielseninnovations.com";
  const self = {
    location: { origin },
    addEventListener: (type, handler) => {
      handlers[type] = handler;
    },
    registration: {
      showNotification: async (...args) => {
        shown.push(args);
      },
    },
    clients: {
      matchAll: async () => [
        {
          url: origin + "/clientportal/konnect",
          postMessage: (data) => posted.push(data),
          navigate: async (url) => {
            navigated.push(url);
            return { focus: async () => {} };
          },
        },
      ],
      openWindow: async () => {
        throw new Error("should reuse existing mailbox");
      },
    },
  };
  const source = await readFile(
    new URL("../../../frontend/public/push-sw.js", import.meta.url),
    "utf8",
  );
  vm.runInNewContext(source, { self, URL });
  let pending;
  handlers.push({
    data: {
      json: () => {
        throw new Error("malformed");
      },
    },
    waitUntil: (work) => {
      pending = work;
    },
  });
  await pending;
  assert.equal(shown[0][0], "New Konnect message");
  assert.equal(posted[0].type, "konnect:new-message");
  for (const target of [
    "https://evil.example/path",
    "/clientportal/account",
    `/clientportal/konnect?message=${messageId}&extra=bad`,
  ]) {
    handlers.notificationclick({
      notification: { data: { url: target }, close() {} },
      waitUntil: (work) => {
        pending = work;
      },
    });
    await pending;
  }
  assert.deepEqual(navigated, [
    origin + "/clientportal/konnect",
    origin + "/clientportal/konnect",
    origin + `/clientportal/konnect?message=${messageId}`,
  ]);
  assert.equal(
    portalDestination(`/clientportal/konnect?message=${messageId}`),
    `/clientportal/konnect?message=${messageId}`,
  );
  assert.equal(
    portalDestination("/clientportal/konnect?message=bad"),
    "/clientportal/konnect",
  );
  assert.equal(
    portalDestination("//evil.example/clientportal/konnect"),
    "/clientportal",
  );
  assert.equal(portalDestination("javascript:alert(1)"), "/clientportal");
});

test("device opt-in, test, opt-out and failed registration preserve browser/server consistency", async (t) => {
  const originalNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator",
  );
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (originalNavigator)
      Object.defineProperty(globalThis, "navigator", originalNavigator);
    else delete globalThis.navigator;
    if (originalWindow)
      Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  let browserSubscription = null;
  let serverSubscription = null;
  let failSave = false;
  let registered = 0;
  let testsSent = 0;
  const registration = {
    active: { scriptURL: "https://example.com/push-sw.js" },
    pushManager: {
      getSubscription: async () => browserSubscription,
      subscribe: async (options) => {
        assert.equal(options.userVisibleOnly, true);
        browserSubscription = {
          ...subscription,
          options,
          toJSON: () => subscription,
          unsubscribe: async () => {
            browserSubscription = null;
            return true;
          },
        };
        return browserSubscription;
      },
    },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { isSecureContext: true, PushManager() {}, Notification() {} },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      serviceWorker: {
        register: async (script, options) => {
          registered++;
          assert.equal(script, "/push-sw.js");
          assert.equal(options.scope, "/clientportal/");
          return registration;
        },
        getRegistration: async () => registration,
      },
    },
  });
  t.mock.method(globalThis, "fetch", async (path, options = {}) => {
    const body = options.body && JSON.parse(options.body);
    const json = (value, status = 200) => Response.json(value, { status });
    if (path === "/csrf-token") return json({ csrfToken: "test-token" });
    if (options.method !== "GET")
      assert.equal(options.headers["x-csrf-token"], "test-token");
    if (path.endsWith("/config"))
      return json({ enabled: true, publicKey: keys.publicKey });
    if (path.endsWith("/status"))
      return json({
        subscribed: Boolean(
          serverSubscription && serverSubscription.endpoint === body.endpoint,
        ),
      });
    if (path.endsWith("/subscriptions") && options.method === "PUT") {
      if (failSave) return json({ error: "API unavailable" }, 503);
      serverSubscription = body;
      return json({ subscribed: true });
    }
    if (path.endsWith("/subscriptions") && options.method === "DELETE") {
      serverSubscription = null;
      return json({ subscribed: false });
    }
    if (path.endsWith("/test")) {
      testsSent++;
      return json({ sent: true });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  const client = await import(
    "../../../frontend/src/apps/konnect-mailbox/pushNotifications.js"
  );
  assert.equal(client.supportsPush(), true);
  assert.equal((await client.notificationStatus()).subscribed, false);
  await assert.rejects(
    client.enableNotifications(keys.publicKey, Promise.resolve("denied")),
    /Allow notifications/,
  );
  assert.equal(
    registered,
    0,
    "denying permission never creates a subscription",
  );
  await client.enableNotifications(keys.publicKey, Promise.resolve("granted"));
  assert.equal((await client.notificationStatus()).subscribed, true);
  await client.testNotification();
  assert.equal(testsSent, 1);
  await client.disableNotifications();
  assert.equal(browserSubscription, null);
  assert.equal(serverSubscription, null);
  failSave = true;
  await assert.rejects(
    client.enableNotifications(keys.publicKey, Promise.resolve("granted")),
    /API unavailable/,
  );
  assert.equal(
    browserSubscription,
    null,
    "failed opt-in rolls back the new browser subscription",
  );
  assert.equal(serverSubscription, null);
});
