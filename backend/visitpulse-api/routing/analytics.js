import express from "express";
import mongoose from "mongoose";
import User from "../../main-api/models/User.js";
import {
  hostedWebsiteAccess,
  hostedWebsiteTracking,
} from "../services/hostedWebsites.js";
import { requirePortalAuth } from "../../main-api/middleware/auth.js";
import AnalyticsEvent, {
  ANALYTICS_COLLECTION,
} from "../models/AnalyticsEvent.js";
import { initialiseAnalyticsStorage } from "../services/analyticsStorage.js";
import {
  buildAnalyticsSummary,
  getAnalyticsStartDate,
} from "../utils/analytics.js";

const router = express.Router();
router.get("/summary", requirePortalAuth, async (req, res) => {
  try {
    const { days, startDate } = getAnalyticsStartDate(req.query.days);
    let website;
    let ownerId = req.portalUser.id;
    let siteFilter = {};
    if (req.query.site !== undefined) {
      website = await hostedWebsiteAccess(req.query.site, req.portalUser);
      if (!website)
        return res
          .status(404)
          .json({
            error: "Website analytics not found or access is unavailable",
          });
      const tracking = hostedWebsiteTracking(website.key);
      const owner =
        tracking &&
        (await User.findOne({
          username: tracking.username,
          active: true,
        }).select("_id"));
      if (!owner)
        return res.json({
          ...buildAnalyticsSummary([], days),
          website: { ...website, configured: false },
        });
      website.configured = true;
      ownerId = owner._id;
      siteFilter = { site: mongoose.trusted({ $in: tracking.origins }) };
    }
    await initialiseAnalyticsStorage();
    const events = await AnalyticsEvent.find({
      // The operator is created by this route, not supplied by the request.
      // Mark it trusted so the global sanitizeFilter setting does not wrap the
      // range in $eq and attempt to cast the entire object as a Date.
      ownerId,
      ...siteFilter,
      occurredAt: mongoose.trusted({ $gte: startDate }),
    })
      .sort({ occurredAt: -1 })
      .limit(50000)
      .select(
        "sessionId site path title referrer device browser occurredAt -_id",
      )
      .lean();

    return res.json({
      ...buildAnalyticsSummary(events, days),
      ...(website ? { website } : {}),
      storage: {
        connected: true,
        collection: ANALYTICS_COLLECTION,
        eventsInPeriod: events.length,
      },
    });
  } catch (error) {
    console.error("Unable to load analytics summary:", error.message);
    return res.status(503).json({
      error: "Analytics data is temporarily unavailable. Please try again.",
    });
  }
});

export default router;
