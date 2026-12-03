import express from "express";
import { apiLimiter } from "../shared/middleware/rateLimits.js";
import { preventCaching } from "../shared/middleware/cache.js";
import messageRoutes from "./routing/messages.js";
import pushRoutes from "./routing/push.js";

export { default as publicRouter } from "./routing/contact.js";

const router = express.Router();
router.use(preventCaching, apiLimiter, pushRoutes, messageRoutes);

export default router;
