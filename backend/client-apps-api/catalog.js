import sandgate from "./modules/sandgate.js";
import uniforms from "./modules/uniforms.js";
import revolution from "./modules/revolution.js";
import {
  seniorCitzDb,
  uniformsDb,
  revolutionDb,
} from "../shared/config/databases.js";

export const modules = new Map([
  [
    "sandgate-seniors",
    {
      name: "Sandgate Seniors",
      description: "Manage website notices, images and the weekly timetable.",
      icon: "bi-calendar-week",
      ready: () => seniorCitzDb.readyState === 1,
      router: sandgate,
    },
  ],
  [
    "revolution-rumble",
    {
      name: "Revolution Rumble",
      description:
        "Manage tournaments, registrations, scoring and confirmation emails.",
      icon: "bi-trophy",
      ready: () => revolutionDb.readyState === 1,
      router: revolution,
    },
  ],
  [
    "uniforms",
    {
      name: "Uniform Shop",
      description: "Manage sales, stock, point of sale and receipts.",
      icon: "bi-bag",
      ready: () => uniformsDb.readyState === 1,
      router: uniforms,
    },
  ],
  [
    "logan-city-tenpin",
    {
      name: "Logan City Tenpin",
      description: "Your Logan City Tenpin website.",
      icon: "bi-globe2",
      ready: () => true,
      router: (_req, res) =>
        res
          .status(404)
          .json({ error: "This website has no admin operations." }),
    },
  ],
  [
    "steven-bone",
    {
      name: "Bone’s Farming & Transport",
      description: "Your farming and transport website.",
      icon: "bi-truck",
      ready: () => true,
      router: (_req, res) =>
        res
          .status(404)
          .json({ error: "This website has no admin operations." }),
    },
  ],
]);
export function catalog() {
  return [...modules].map(([moduleKey, app]) => ({
    moduleKey,
    name: app.name,
    description: app.description,
    icon: app.icon,
    ready: app.ready(),
  }));
}
export function serializeApp(app) {
  const module = modules.get(app.moduleKey);
  return {
    id: String(app._id),
    clientId: String(app.clientId?._id || app.clientId),
    clientName: app.clientId?.business || "",
    moduleKey: app.moduleKey,
    name: app.name,
    enabled: app.enabled,
    websiteUrl: app.websiteUrl || "",
    description: module?.description || "",
    icon: module?.icon || "bi-window",
    ready: Boolean(module?.ready()),
    href: `/clientportal/website-admin?app=${app._id}`,
  };
}
