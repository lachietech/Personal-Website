import express from "express";
import { apiLimiter } from "../shared/middleware/rateLimits.js";
import { preventCaching } from "../shared/middleware/cache.js";
import analyticsRoutes from "./routing/analytics.js";
export { default as publicRouter } from "./routing/collect.js";

export { initialiseAnalyticsStorage as initialise } from "./services/analyticsStorage.js";

const router = express.Router();
router.use(preventCaching, apiLimiter, analyticsRoutes);

export default router;
