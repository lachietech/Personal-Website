import { securityHeaders, sessionOptions } from "./shared/config/http.js";
import cookieParser from "cookie-parser";
import express from "express";
import session from "express-session";
import helmet from "helmet";
import { apis } from "./apis.js";
import { environment } from "./shared/config/environment.js";
import {
  csrfTokenRoute,
  generateCsrfToken,
  protectFromCsrf,
} from "./shared/middleware/csrf.js";
import { createGeneralLimiter } from "./shared/middleware/rateLimits.js";
import { errorHandler, notFoundHandler } from "./shared/middleware/errors.js";
import {
  enforceTrustedOrigins,
  rejectUnsafeRequestKeys,
} from "./shared/middleware/requestSecurity.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", environment.trustProxy);

  app.use(helmet(securityHeaders));
  // Bound every request before parsing bodies, creating sessions or routing.
  app.use(createGeneralLimiter());
  // Revolution retains its own bowler sessions, exact-origin policy and CSRF
  // contract. Mount it before the portal's session and CSRF middleware.
  for (const api of apis) {
    if (api.isolatedRouter) app.use(api.path, api.isolatedRouter);
  }
  // Public intake routers enforce their own origin policies without credentials.
  // All authenticated mailbox APIs still pass through session and CSRF checks.
  for (const api of apis) {
    if (api.publicRouter) app.use(api.path, api.publicRouter);
  }
  app.use(cookieParser());
  app.use(enforceTrustedOrigins);
  app.get("/health", (_req, res) =>
    res.json({ status: "ok", service: "backend" }),
  );
  app.use(express.urlencoded({ extended: false, limit: "50kb" }));
  // Tournament formats and full scoring submissions retain the original
  // Revolution API's 1 MiB limit without enlarging other portal request bodies.
  app.use(
    /^\/clientportal\/api\/apps\/[a-f\d]{24}\/api\/(?:tournaments|results)(?:\/|$)/i,
    express.json({ limit: "1mb" }),
  );
  app.use(express.json({ limit: "50kb" }));
  app.use(rejectUnsafeRequestKeys);
  app.use(session(sessionOptions));

  app.locals.generateCsrfToken = generateCsrfToken;
  app.get("/csrf-token", csrfTokenRoute);
  app.use(protectFromCsrf);

  for (const api of apis) if (api.router) app.use(api.path, api.router);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
