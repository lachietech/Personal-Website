import { getTrustedOrigin } from "./requestSecurity.js";
import rateLimit from "express-rate-limit";

// Keep response and IP policies consistent while giving each limiter its own
// counter store. The library's default key generator groups IPv6 clients safely.
export function createRateLimiter({ onRejected, ...options }) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    standardHeaders: "draft-6",
    legacyHeaders: false,
    ipv6Subnet: 56,
    message: { error: "Too many requests. Please try again later." },
    ...options,
    handler: (req, res, _next, settings) => {
      onRejected?.(req, res);
      res.set("Cache-Control", "no-store");
      const message = settings.message;
      return res
        .status(settings.statusCode)
        .json(typeof message === "string" ? { error: message } : message);
    },
  });
}

// General rate limiter for all routes
export function createGeneralLimiter(options = {}) {
  return createRateLimiter({
    limit: 1000, // Broad abuse protection without punishing normal app use.
    message: { error: "Too many requests from this IP, please try again later." },
    onRejected: (req, res) => {
      const origin = getTrustedOrigin(req.get("origin"));
      res.vary("Origin");
      if (origin) {
        res.set("Access-Control-Allow-Origin", origin);
        res.set("Access-Control-Allow-Credentials", "true");
        res.set(
          "Access-Control-Expose-Headers",
          "Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset",
        );
      }
    },
    ...options,
  });
}

// Rate limiter for contact form submissions
export const contactLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 5,
  message: "Too many contact form submissions, please try again later.",
});

// Rate limiter for API routes
export const apiLimiter = createRateLimiter({
  limit: 300, // SPA screens can legitimately make many API calls.
  message: "Too many API requests, please try again later.",
});

// Portal account and administration limits (15-minute windows by default).
export const portalLoginLimiter = createRateLimiter({
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: "Too many sign in attempts. Please try again later." },
});

export const portalAdminApiLimiter = createRateLimiter({
  limit: 300,
  message: { error: "Too many portal requests. Please try again later." },
});

export const portalAccountUpdateLimiter = createRateLimiter({
  limit: 20,
  message: { error: "Too many account changes. Please try again later." },
});

// Uniform Shop limits, including failed authentication attempts.
export const uniformsGeneralLimiter = createRateLimiter({ limit: 600 });

export const uniformsAuthLimiter = createRateLimiter({
  limit: 25,
  skipSuccessfulRequests: true,
  skip: (req) =>
    ["GET", "HEAD", "OPTIONS"].includes(req.method) || req.path === "/logout",
  message: { error: "Too many sign in attempts. Please try again later." },
});

export const uniformsApiLimiter = createRateLimiter({ limit: 300 });

// Sandgate Seniors login attempts retain their existing header format.
export const seniorCitzLoginLimiter = createRateLimiter({
  limit: 10,
  standardHeaders: "draft-8",
  message: { error: "Too many login attempts. Try again later." },
});

// Public Konnect intake counts all methods; submissions have a stricter budget.
export const konnectIntakeLimiter = createRateLimiter({
  windowMs: 60_000,
  limit: 60,
});

export const konnectContactLimiter = createRateLimiter({
  limit: 10,
  message: { error: "Too many messages. Please try again later." },
});

export const konnectPushTestLimiter = createRateLimiter({
  windowMs: 60_000,
  limit: 3,
  message: { error: "Please wait before sending another test notification." },
});

// Each collection router owns its counters, just like each application owns its
// global counters. Event aliases within that router still share one budget.
export function createVisitpulseCollectionLimiter() {
  return createRateLimiter({
    windowMs: 60_000,
    limit: 60,
    message: { error: "Too many analytics events" },
  });
}

// Revolution limits are shared by its public API and portal administration.
export const revolutionLoginLimiter = createRateLimiter({
  limit: 30,
  message: { error: "Too many sign-in attempts. Try again in 15 minutes." },
});

export const revolutionAccountEmailLimiter = createRateLimiter({
  limit: 5,
  message: { error: "Too many account email requests. Try again in 15 minutes." },
});

export const revolutionAccountActionLimiter = createRateLimiter({
  limit: 20,
  message: { error: "Too many account requests. Try again in 15 minutes." },
});

export const revolutionGeneralWriteLimiter = createRateLimiter({
  windowMs: 60_000,
  limit: 30,
  message: { error: "Too many requests, please try again later" },
});

export const revolutionStrictWriteLimiter = createRateLimiter({
  windowMs: 60_000,
  limit: 20,
  message: { error: "Too many requests, please try again later" },
});

export const revolutionPageViewLimiter = createRateLimiter({
  windowMs: 60_000,
  limit: 120,
  message: { error: "Too many requests, please try again later" },
});

export const revolutionReservationLimiter = createRateLimiter({
  windowMs: 60_000,
  limit: 10,
  message: { error: "Too many reservation requests, please try again later" },
});

export const revolutionRegistrationLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  limit: 10,
  message: { error: "Too many registration attempts, please try again later" },
});
