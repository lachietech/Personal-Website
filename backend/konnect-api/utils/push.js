import { createECDH, ECDH } from "node:crypto";
import { InputError } from "../../shared/utils/security.js";

function decodeKey(value, length) {
  if (typeof value !== "string" || !/^[\w-]+$/.test(value)) return null;
  const bytes = Buffer.from(value, "base64url");
  return bytes.length === length && bytes.toString("base64url") === value
    ? bytes
    : null;
}

export function pushConfiguration(env = process.env) {
  const publicKey = env.WEB_PUSH_PUBLIC_KEY?.trim() || "";
  const privateKey = env.WEB_PUSH_PRIVATE_KEY?.trim() || "";
  const subject = env.WEB_PUSH_SUBJECT?.trim() || "";
  if (!publicKey && !privateKey && !subject) return { enabled: false };
  try {
    const publicBytes = decodeKey(publicKey, 65);
    const privateBytes = decodeKey(privateKey, 32);
    if (!publicBytes || !privateBytes) throw new Error();
    const pair = createECDH("prime256v1");
    pair.setPrivateKey(privateBytes);
    if (!pair.getPublicKey().equals(publicBytes)) throw new Error();
    const contact = new URL(subject);
    if (
      !["https:", "mailto:"].includes(contact.protocol) ||
      (contact.protocol === "mailto:" &&
        !/^[^\s@]+@[^\s@]+$/.test(contact.pathname)) ||
      (contact.protocol === "https:" &&
        (!contact.hostname || contact.username || contact.password))
    )
      throw new Error();
  } catch {
    throw new Error(
      "Set WEB_PUSH_PUBLIC_KEY, WEB_PUSH_PRIVATE_KEY and WEB_PUSH_SUBJECT to a matching VAPID key pair and a mailto: or HTTPS contact URL",
    );
  }
  return {
    enabled: true,
    publicKey,
    vapidDetails: { subject, publicKey, privateKey },
  };
}

// Only browser push providers may receive server requests. Never fetch an
// arbitrary client-supplied URL (including internal or loopback addresses).
export function pushEndpoint(value) {
  if (typeof value !== "string" || value.length > 2048)
    throw new InputError("Invalid push endpoint");
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new InputError("Invalid push endpoint");
  }
  const host = url.hostname;
  const allowed =
    host === "fcm.googleapis.com" ||
    host === "updates.push.services.mozilla.com" ||
    host.endsWith(".push.services.mozilla.com") ||
    host === "web.push.apple.com" ||
    host.endsWith(".web.push.apple.com") ||
    host.endsWith(".notify.windows.com");
  if (
    !allowed ||
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new InputError("Unsupported push endpoint");
  return url.href;
}

export function pushSubscription(body) {
  const endpoint = pushEndpoint(body?.endpoint);
  const p256dh = decodeKey(body?.keys?.p256dh, 65);
  const auth = decodeKey(body?.keys?.auth, 16);
  try {
    if (!p256dh || !auth || p256dh[0] !== 4) throw new Error();
    ECDH.convertKey(p256dh, "prime256v1");
  } catch {
    throw new InputError("Invalid push subscription keys");
  }
  return { endpoint, keys: { p256dh: body.keys.p256dh, auth: body.keys.auth } };
}
