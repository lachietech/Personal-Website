import { Router } from "express";
import MongoStore from "connect-mongo";
import { revolutionDb } from "../shared/config/databases.js";
import { environment } from "../shared/config/environment.js";
import { createApp } from "./app.js";
import { revolutionSettings } from "./config.js";
import Account from "./models/Account.js";
import AuthAttempt from "./models/AuthAttempt.js";
import Bowler from "./models/Bowler.js";
import { drainAccountTasks } from "./utils/accountEmails.js";

let application;
export async function initialise({ store } = {}) {
  if (revolutionDb.readyState !== 1) return;
  await Promise.all([Account.init(), AuthAttempt.init(), Bowler.init()]);
  const settings = revolutionSettings();
  application = createApp({
    ...settings,
    trustProxy: environment.trustProxy,
    sessionName: "revolution.sid",
    sessionPath: "/revolution-rumble",
    healthCheck: () => revolutionDb.readyState === 1,
    store:
      store ||
      MongoStore.create({
        client: revolutionDb.getClient(),
        dbName: revolutionDb.name,
        collectionName: "sessions",
        ttl: 24 * 60 * 60,
        autoRemove: "native",
      }),
  });
}
export async function shutdown() {
  await drainAccountTasks();
}

const router = Router();
router.use((req, res, next) => {
  res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
  if (revolutionDb.readyState !== 1 || !application)
    return res
      .status(503)
      .json({ error: "Revolution Rumble API is unavailable" });
  // Browser-side Revolution admin sessions cannot replace portal assignments.
  req.revolutionPortalOnly = true;
  application(req, res, next);
});
export default router;
