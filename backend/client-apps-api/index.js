import { Router } from "express";
import ClientApp from "./models/ClientApp.js";
import Client from "../main-api/models/Client.js";
import {
  requirePortalAuth,
  requirePortalAdmin,
} from "../main-api/middleware/auth.js";
import { preventCaching } from "../shared/middleware/cache.js";
import { apiLimiter } from "../shared/middleware/rateLimits.js";
import { requireObjectIdParam } from "../shared/middleware/databaseInput.js";
import { InputError } from "../shared/utils/security.js";
import { catalog, modules, serializeApp } from "./catalog.js";

const router = Router();
router.use(preventCaching, apiLimiter, requirePortalAuth);
router.param("clientId", requireObjectIdParam("client"));
router.param("appId", requireObjectIdParam("app"));
function fields(body, create = false) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some(
      (key) =>
        !(
          create
            ? ["moduleKey", "name", "enabled", "websiteUrl"]
            : ["name", "enabled", "websiteUrl"]
        ).includes(key),
    )
  )
    throw new InputError("Unsupported app fields");
  if (
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 120 ||
    typeof body.enabled !== "boolean"
  )
    throw new InputError("Provide an app name and enabled setting");
  if (create && !modules.has(body.moduleKey))
    throw new InputError("Choose a registered website app");
  let websiteUrl;
  if (body.websiteUrl !== undefined) {
    if (typeof body.websiteUrl !== "string" || body.websiteUrl.length > 2048)
      throw new InputError("Provide a valid HTTPS website address");
    websiteUrl = body.websiteUrl.trim();
    if (websiteUrl) {
      let url;
      try {
        url = new URL(websiteUrl);
      } catch {
        throw new InputError("Provide a valid HTTPS website address");
      }
      if (url.protocol !== "https:" || url.username || url.password)
        throw new InputError("Provide a valid HTTPS website address");
      websiteUrl = url.href;
    }
  }
  return {
    name: body.name.trim(),
    enabled: body.enabled,
    ...(websiteUrl !== undefined ? { websiteUrl } : {}),
    ...(create ? { moduleKey: body.moduleKey } : {}),
  };
}
router.get("/catalog", requirePortalAdmin, (_req, res) =>
  res.json({ modules: catalog() }),
);
router.get("/clients/:clientId", requirePortalAdmin, async (req, res) => {
  if (!(await Client.exists({ _id: req.params.clientId })))
    return res.status(404).json({ error: "Client not found" });
  const apps = await ClientApp.find({ clientId: req.params.clientId })
    .sort({ name: 1 })
    .lean();
  res.json({ apps: apps.map(serializeApp) });
});
router.post("/clients/:clientId", requirePortalAdmin, async (req, res) => {
  const update = fields(req.body, true);
  if (!(await Client.exists({ _id: req.params.clientId })))
    return res.status(404).json({ error: "Client not found" });
  const app = await ClientApp.create({
    ...update,
    clientId: req.params.clientId,
  });
  res.status(201).json({ app: serializeApp(app) });
});
router.get("/", async (req, res) => {
  if (req.portalUser.role !== "admin" && !req.portalUser.clientId)
    return res.json({ apps: [] });
  const filter =
    req.portalUser.role === "admin"
      ? {}
      : { clientId: req.portalUser.clientId, enabled: true };
  const apps = await ClientApp.find(filter)
    .populate("clientId", "business")
    .sort({ name: 1 })
    .lean();
  res.json({
    apps: apps
      .filter((app) => app.clientId && modules.has(app.moduleKey))
      .map(serializeApp),
  });
});
router.patch("/:appId", requirePortalAdmin, async (req, res) => {
  const app = await ClientApp.findByIdAndUpdate(
    req.params.appId,
    { $set: fields(req.body) },
    { new: true, runValidators: true },
  );
  if (!app) return res.status(404).json({ error: "App not found" });
  res.json({ app: serializeApp(app) });
});
router.delete("/:appId", requirePortalAdmin, async (req, res) => {
  if (!(await ClientApp.findByIdAndDelete(req.params.appId)))
    return res.status(404).json({ error: "App not found" });
  res.json({ ok: true });
});
export async function requireAppAccess(req, res, next) {
  const app = await ClientApp.findById(req.params.appId).lean();
  // Give no information about another client's app, including disabled apps.
  if (
    !app ||
    !app.enabled ||
    !modules.has(app.moduleKey) ||
    (req.portalUser.role !== "admin" &&
      String(app.clientId) !== req.portalUser.clientId) ||
    !(await Client.exists({ _id: app.clientId }))
  )
    return res
      .status(404)
      .json({ error: "App not found or access is unavailable" });
  req.clientApp = app;
  next();
}
router.get("/:appId", requireAppAccess, (req, res) =>
  res.json({ app: serializeApp(req.clientApp) }),
);
router.use("/:appId/api", requireAppAccess, (req, res, next) =>
  modules.get(req.clientApp.moduleKey).router(req, res, next),
);
router.use((error, _req, res, next) => {
  if (error instanceof InputError)
    return res.status(400).json({ error: error.message });
  if (error.code === 11000)
    return res.status(409).json({
      error:
        "This website app is already assigned. Remove its current assignment before moving it to another client.",
    });
  next(error);
});
export default router;
