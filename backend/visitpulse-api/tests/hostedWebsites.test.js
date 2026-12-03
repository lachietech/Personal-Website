import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import summaryRouter from "../routing/analytics.js";
import AnalyticsEvent from "../models/AnalyticsEvent.js";
import User from "../../main-api/models/User.js";
import Client from "../../main-api/models/Client.js";
import ClientApp from "../../client-apps-api/models/ClientApp.js";
import { clientPortalDb } from "../../shared/config/databases.js";
import { portalDestination } from "../../../frontend/src/apps/client-portal/utils/appRoutes.js";

test("hosted website reports require a current website grant and use server-selected analytics accounts and origins", async (t) => {
  const admin = "507f1f77bcf86cd799439001";
  const clientUser = "507f1f77bcf86cd799439002";
  const otherUser = "507f1f77bcf86cd799439003";
  const clientId = "507f1f77bcf86cd799439004";
  const otherClient = "507f1f77bcf86cd799439005";
  const analyticsOwner = "507f1f77bcf86cd799439006";
  const origin = "https://sandgate.example";
  const secondOrigin = "https://other.example";
  const originalEnv = { ...process.env };
  process.env.JWT_SECRET = "hosted-website-report-tests-only";
  process.env.VISITPULSE_SITES = JSON.stringify({
    sandgateseniors: [origin, secondOrigin],
  }).replace(/}$/, ",}");
  process.env.VISITPULSE_HOSTED_SITES = JSON.stringify({
    "sandgate-seniors": { username: "sandgateseniors", origins: [origin] },
  }).replace(/}$/, ",}");
  t.after(() => {
    for (const key of [
      "JWT_SECRET",
      "VISITPULSE_SITES",
      "VISITPULSE_HOSTED_SITES",
    ]) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  });
  let enabled = true,
    clientExists = true,
    accountActive = true;
  const queries = [];
  t.mock.method(User, "findById", (id) => ({
    select: async () => ({
      _id: id,
      username: "tester",
      active: true,
      role: id === admin ? "admin" : "client",
      clientId: id === clientUser ? clientId : otherClient,
    }),
  }));
  t.mock.method(User, "findOne", ({ username }) => ({
    select: async () =>
      username === "sandgateseniors" && accountActive
        ? { _id: analyticsOwner }
        : null,
  }));
  t.mock.method(ClientApp, "findOne", (filter) => {
    assert.deepEqual(filter, {
      moduleKey: "sandgate-seniors",
      clientId: filter.clientId,
      enabled: true,
    });
    return {
      lean: async () =>
        enabled && filter.clientId === clientId
          ? { name: "My Sandgate website" }
          : null,
    };
  });
  t.mock.method(Client, "exists", async () => clientExists);
  t.mock.method(clientPortalDb, "asPromise", async () => {});
  clientPortalDb.db = {
    listCollections: () => ({ hasNext: async () => true }),
  };
  t.mock.method(AnalyticsEvent, "createIndexes", async () => {});
  const events = [
    {
      ownerId: analyticsOwner,
      site: origin,
      sessionId: "session-one",
      path: "/news",
      occurredAt: new Date(),
    },
    {
      ownerId: analyticsOwner,
      site: secondOrigin,
      sessionId: "session-two",
      path: "/private-other-site",
      occurredAt: new Date(),
    },
    {
      ownerId: otherUser,
      site: origin,
      sessionId: "session-three",
      path: "/different-account",
      occurredAt: new Date(),
    },
  ];
  t.mock.method(AnalyticsEvent, "find", (query) => {
    queries.push(query);
    const chain = {
      sort: () => chain,
      limit: () => chain,
      select: () => chain,
      lean: async () =>
        events.filter(
          (row) =>
            row.ownerId === query.ownerId &&
            (!query.site || query.site.$in.includes(row.site)),
        ),
    };
    return chain;
  });
  const app = express();
  app.use(cookieParser());
  app.use(summaryRouter);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (query, user = admin) =>
    fetch(`${base}/summary${query}`, {
      headers: user
        ? {
            Cookie: `client_portal_session=${jwt.sign({ sub: user, role: "admin" }, process.env.JWT_SECRET)}`,
          }
        : {},
    });
  const siteQuery = "?site=sandgate-seniors&days=7";
  assert.equal((await get(siteQuery, null)).status, 401);
  assert.equal((await get("?site=unknown")).status, 404);
  assert.equal(
    (await get("?site=sandgate-seniors&site=steven-bone")).status,
    404,
  );
  assert.equal(
    (await get(siteQuery, otherUser)).status,
    404,
    "forged token role cannot access another client's site",
  );
  assert.equal(
    queries.length,
    0,
    "unauthorized requests cannot query analytics",
  );
  const response = await get(
    siteQuery +
      "&username=someoneelse&ownerId=" +
      otherUser +
      "&origin=" +
      secondOrigin,
    clientUser,
  );
  assert.equal(response.status, 200);
  const report = await response.json();
  assert.equal(report.website.name, "My Sandgate website");
  assert.equal(report.website.configured, true);
  assert.equal(report.days, 7);
  assert.equal(report.totals.pageViews, 1);
  assert.equal(report.pages[0].path, "/news");
  assert.equal(report.recent[0].sessionId, undefined);
  assert.equal(queries.at(-1).ownerId, analyticsOwner);
  assert.deepEqual(queries.at(-1).site.$in, [origin]);
  assert.equal(
    (await get(siteQuery)).status,
    200,
    "administrator can see the hosted site's report",
  );
  enabled = false;
  assert.equal((await get(siteQuery, clientUser)).status, 404);
  enabled = true;
  clientExists = false;
  assert.equal((await get(siteQuery, clientUser)).status, 404);
  clientExists = true;
  const count = queries.length;
  const pending = await (await get("?site=uniforms")).json();
  assert.equal(pending.website.configured, false);
  assert.equal(
    queries.length,
    count,
    "unconfigured sites cannot fall back to other analytics",
  );
  accountActive = false;
  assert.equal((await (await get(siteQuery)).json()).website.configured, false);
  accountActive = true;
  process.env.VISITPULSE_HOSTED_SITES = JSON.stringify({
    "sandgate-seniors": {
      username: "sandgateseniors",
      origins: ["https://unregistered.example"],
    },
  });
  assert.equal((await get(siteQuery)).status, 503);
  assert.equal(queries.length, count);
  const personal = await get(
    "?username=sandgateseniors&origin=" + origin,
    clientUser,
  );
  assert.equal(personal.status, 200);
  assert.equal((await personal.json()).totals.pageViews, 0);
  assert.equal(
    queries.at(-1).ownerId,
    clientUser,
    "general analytics keeps its existing owner scope",
  );
});

test("website analytics links retain only known sites through sign-in", () => {
  assert.equal(
    portalDestination("/clientportal/visitpulse?site=logan-city-tenpin"),
    "/clientportal/visitpulse?site=logan-city-tenpin",
  );
  assert.equal(
    portalDestination("/clientportal/visitpulse?site=unknown&username=other"),
    "/clientportal/visitpulse",
  );
});
