import { createRateLimiter } from "../shared/middleware/createRateLimiter.js";

export const PORTAL_BASE_PATH = "/clientportal";

export const loginLimiter = createRateLimiter({
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: "Too many sign in attempts. Please try again later." },
});

export const adminApiLimiter = createRateLimiter({
  limit: 300,
  message: { error: "Too many portal requests. Please try again later." },
});

export const accountUpdateLimiter = createRateLimiter({
  limit: 20,
  message: { error: "Too many account changes. Please try again later." },
});
