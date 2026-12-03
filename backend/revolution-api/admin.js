import { Router } from "express";
import { revolutionDb } from "../shared/config/databases.js";
import tournaments from "./routes/tournamentRoutes.js";
import registrations from "./routes/registrationRoutes.js";
import bowlers from "./routes/bowlerRoutes.js";
import emails from "./routes/emailTemplateRoutes.js";

// Same handlers for the public website and the authenticated portal. The
// portal's current user and assignment are checked before this router runs.
export const operations = Router();
operations.use(tournaments, registrations, bowlers, emails);

const admin = Router();
admin.use((req, res, next) => {
  if (!req.portalUser || req.clientApp?.moduleKey !== "revolution-rumble")
    return res
      .status(403)
      .json({ error: "Website administration access required" });
  if (revolutionDb.readyState !== 1)
    return res
      .status(503)
      .json({ error: "Revolution Rumble database is unavailable" });
  next();
});
admin.use(operations);
export default admin;
