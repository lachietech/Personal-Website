import admin from "../../revolution-api/admin.js";

export function revolutionPathAllowed(method, path) {
  const pathname = path.split("?")[0];
  if (/%|\\|\.\./.test(pathname)) return false;
  const routes = {
    GET: [
      /^\/tournaments(?:\/[a-f\d]{24})?(?:\/squads\/(?:availability|list))?$/i,
      /^\/tournaments\/[a-f\d]{24}\/(?:registrations|registrations\/count|results)$/i,
      /^\/registrations(?:\/[a-f\d]{24})?$/i,
      /^\/email-templates(?:\/registration-confirmation)?$/,
      /^\/bowlers(?:\/lookup|\/[a-f\d]{24}(?:\/history)?|\/check-sync\/[^/]+)?$/i,
    ],
    POST: [
      /^\/tournaments(?:\/[a-f\d]{24}\/(?:advance|open-registration|close-registration))?$/i,
      /^\/results$/,
      /^\/email-templates\/preview$/,
      /^\/bowlers\/(?:sync-stats|sync-names|fix-by-name|force-sync|link-results\/[a-f\d]{24})$/i,
    ],
    PUT: [
      /^\/tournaments\/[a-f\d]{24}$/i,
      /^\/registrations\/[a-f\d]{24}(?:\/payment-status)?$/i,
      /^\/email-templates\/registration-confirmation$/,
    ],
    DELETE: [/^\/(?:tournaments|registrations)\/[a-f\d]{24}$/i],
  };
  return Boolean(routes[method]?.some((pattern) => pattern.test(pathname)));
}

export default function revolution(req, res, next) {
  if (!revolutionPathAllowed(req.method, req.url))
    return res.status(404).json({ error: "App endpoint not found" });
  return admin(req, res, next);
}
