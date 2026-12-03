import { createRateLimiter } from "./createRateLimiter.js";
import { getTrustedOrigin } from "./requestSecurity.js";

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
  limit: 3, // Limit each IP to 3 contact form submissions per hour
  message: "Too many contact form submissions, please try again later.",
});

// Rate limiter for API routes
export const apiLimiter = createRateLimiter({
  limit: 300, // SPA screens can legitimately make many API calls.
  message: "Too many API requests, please try again later.",
});
