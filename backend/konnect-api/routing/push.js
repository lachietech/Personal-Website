import express from "express";
import rateLimit from "express-rate-limit";
import { requirePortalAuth } from "../../main-api/middleware/auth.js";
import { apiLimiter } from "../../shared/middleware/rateLimits.js";
import { InputError } from "../../shared/utils/security.js";
import Subscription from "../models/PushSubscription.js";
import {
  pushConfiguration,
  pushEndpoint,
  pushSubscription,
} from "../utils/push.js";
import { sendPush } from "../services/push.js";

const router = express.Router();
router.use("/push", apiLimiter, requirePortalAuth);
router.get("/push/config", (_req, res) => {
  const { enabled, publicKey } = pushConfiguration();
  res.json({ enabled, publicKey: publicKey || null });
});
// Use a body so private subscription endpoints never appear in access-log URLs.
router.post("/push/status", async (req, res) => {
  const endpoint = pushEndpoint(req.body?.endpoint);
  const config = pushConfiguration();
  const subscription =
    config.enabled &&
    (await Subscription.exists({
      endpoint,
      userId: req.portalUser.id,
      vapidPublicKey: config.publicKey,
    }));
  res.json({ subscribed: Boolean(subscription) });
});
router.put("/push/subscriptions", async (req, res) => {
  const config = pushConfiguration();
  if (!config.enabled)
    return res
      .status(503)
      .json({ error: "Push notifications are not configured yet." });
  const subscription = pushSubscription(req.body);
  await Subscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      $set: {
        ...subscription,
        userId: req.portalUser.id,
        vapidPublicKey: config.publicKey,
      },
    },
    { upsert: true, runValidators: true },
  );
  res.json({ subscribed: true });
});
router.delete("/push/subscriptions", async (req, res) => {
  await Subscription.deleteOne({
    endpoint: pushEndpoint(req.body?.endpoint),
    userId: req.portalUser.id,
  });
  res.json({ subscribed: false });
});
router.post(
  "/push/test",
  rateLimit({
    windowMs: 60_000,
    limit: 3,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Please wait before sending another test notification." },
  }),
  async (req, res) => {
    const config = pushConfiguration();
    if (!config.enabled)
      return res
        .status(503)
        .json({ error: "Push notifications are not configured yet." });
    const subscription = await Subscription.findOne({
      endpoint: pushEndpoint(req.body?.endpoint),
      userId: req.portalUser.id,
      vapidPublicKey: config.publicKey,
    }).lean();
    if (!subscription)
      return res
        .status(404)
        .json({ error: "Enable notifications on this device first." });
    try {
      const sent = await sendPush(
        subscription,
        {
          title: "Konnect notifications are ready",
          body: "You will receive an alert when a new enquiry arrives.",
          tag: "konnect-test",
          url: "/clientportal/konnect",
        },
        config,
      );
      if (!sent)
        return res
          .status(410)
          .json({
            error: "This subscription expired. Enable notifications again.",
          });
      res.json({ sent: true });
    } catch {
      res
        .status(502)
        .json({
          error:
            "The push service could not deliver the test. Please try again.",
        });
    }
  },
);
router.use((error, _req, res, next) => {
  if (error instanceof InputError)
    return res.status(400).json({ error: error.message });
  next(error);
});
export default router;
