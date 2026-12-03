import Tokens from "csrf";

// Preserve Revolution's synchronizer-token contract and token format. The old
// cookie-based csurf option was never used; secrets remain in its own session.
const tokens = new Tokens();
export default function csrf({
  value = (req) => req.get("x-csrf-token") || req.body?._csrf,
} = {}) {
  return (req, _res, next) => {
    if (!req.session)
      return next(new Error("Revolution session is unavailable"));
    req.session.csrfSecret ||= tokens.secretSync();
    let token;
    let secret = req.session.csrfSecret;
    req.csrfToken = () => {
      // Login regenerates the session. Never reuse the anonymous session token.
      req.session.csrfSecret ||= tokens.secretSync();
      if (secret !== req.session.csrfSecret) {
        secret = req.session.csrfSecret;
        token = undefined;
      }
      return (token ||= tokens.create(secret));
    };
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      !tokens.verify(secret, value(req))
    ) {
      const error = new Error("Invalid CSRF token");
      error.code = "EBADCSRFTOKEN";
      return next(error);
    }
    next();
  };
}
