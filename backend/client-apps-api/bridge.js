import { createHmac, timingSafeEqual } from "node:crypto";

export function signPortalRequest({
  secret,
  actor,
  clientId,
  method,
  path,
  now = Date.now(),
}) {
  if (!secret || Buffer.byteLength(secret) < 32)
    throw new Error("Portal bridge secret must be at least 32 bytes");
  const payload = Buffer.from(
    JSON.stringify({
      iss: "nielsen-client-portal",
      aud: "revolution-rumble",
      sub: actor.id,
      username: actor.username,
      clientId: String(clientId),
      method,
      path,
      iat: Math.floor(now / 1000),
      exp: Math.floor(now / 1000) + 30,
    }),
  ).toString("base64url");
  return `${payload}.${createHmac("sha256", secret).update(payload).digest("base64url")}`;
}

// Also installed in Revolution Rumble's API. Tokens stay between the servers.
export function verifyPortalRequest(
  token,
  { secret, method, path, now = Date.now() },
) {
  if (
    !secret ||
    Buffer.byteLength(secret) < 32 ||
    typeof token !== "string" ||
    token.length > 4096
  )
    return null;
  try {
    const [payload, signature, extra] = token.split(".");
    if (extra || !payload || !signature) return null;
    const expected = createHmac("sha256", secret).update(payload).digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return null;
    const value = JSON.parse(Buffer.from(payload, "base64url").toString());
    const time = Math.floor(now / 1000);
    if (
      value.iss !== "nielsen-client-portal" ||
      value.aud !== "revolution-rumble" ||
      !/^[a-f\d]{24}$/i.test(value.sub || "") ||
      !/^[a-f\d]{24}$/i.test(value.clientId || "") ||
      typeof value.username !== "string" ||
      value.username.length > 32 ||
      value.method !== method ||
      value.path !== path ||
      !Number.isInteger(value.iat) ||
      !Number.isInteger(value.exp) ||
      value.exp <= time ||
      value.iat > time + 5 ||
      value.exp - value.iat !== 30
    )
      return null;
    return value;
  } catch {
    return null;
  }
}
