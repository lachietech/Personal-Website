import { createRateLimiter } from "../../shared/middleware/createRateLimiter.js";

export const generalLimiter = createRateLimiter({
  limit: 600,
});

export const authLimiter = createRateLimiter({
  limit: 25,
  skipSuccessfulRequests: true,
  skip: (req) =>
    ["GET", "HEAD", "OPTIONS"].includes(req.method) || req.path === "/logout",
  message: { error: "Too many sign in attempts. Please try again later." },
});

export const uniformsApiLimiter = createRateLimiter({
  limit: 300,
  message: { error: "Too many requests. Please try again later." },
});
