import { modules } from "../../client-apps-api/catalog.js";
import ClientApp from "../../client-apps-api/models/ClientApp.js";
import Client from "../../main-api/models/Client.js";
import { configuredSites } from "../routing/collect.js";
import { parseAnalyticsSetting } from "../utils/configuration.js";

const defaults = {
  "sandgate-seniors": "sandgateseniors",
  "revolution-rumble": "revolutionbowlingsupplies",
  "steven-bone": "bonesfarmingco",
};

export async function hostedWebsiteAccess(key, user) {
  if (typeof key !== "string" || !modules.has(key)) return null;
  if (user.role !== "admin") {
    if (!user.clientId) return null;
    const assignment = await ClientApp.findOne({
      moduleKey: key,
      clientId: user.clientId,
      enabled: true,
    }).lean();
    if (!assignment || !(await Client.exists({ _id: user.clientId })))
      return null;
    return { key, name: assignment.name };
  }
  return { key, name: modules.get(key).name };
}

export function hostedWebsiteTracking(key) {
  // Only server configuration can choose an analytics account or origin.
  const overrides = parseAnalyticsSetting(
    process.env.VISITPULSE_HOSTED_SITES || "{}",
  );
  if (
    !overrides ||
    Array.isArray(overrides) ||
    typeof overrides !== "object" ||
    Object.keys(overrides).some((key) => !modules.has(key))
  )
    throw new Error("Invalid hosted website analytics configuration");
  const setting = Object.hasOwn(overrides, key)
    ? overrides[key]
    : defaults[key];
  if (setting === undefined) return null;
  const username = typeof setting === "string" ? setting : setting?.username;
  if (typeof username !== "string" || !/^[a-z0-9._-]{3,32}$/.test(username))
    throw new Error("Invalid hosted website analytics account");
  const registered = configuredSites()[username] || [];
  const origins =
    typeof setting === "object" && setting.origins !== undefined
      ? setting.origins
      : registered;
  if (
    !Array.isArray(origins) ||
    origins.some(
      (origin) => typeof origin !== "string" || !registered.includes(origin),
    )
  )
    throw new Error("Hosted website analytics origins must be registered");
  return origins.length ? { username, origins } : null;
}
