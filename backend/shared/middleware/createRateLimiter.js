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
