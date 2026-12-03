import mainRouter, { initialise as initialiseMain } from "./main-api/index.js";
import konnectRouter, {
  publicRouter as konnectPublicRouter,
} from "./konnect-api/index.js";
import visitpulseRouter, {
  publicRouter as visitpulsePublicRouter,
  initialise as initialiseVisitpulse,
} from "./visitpulse-api/index.js";
import seniorCitzRouter from "./senior-citz-api/index.js";
import clientAppsRouter from "./client-apps-api/index.js";
import revolutionRouter, {
  initialise as initialiseRevolution,
  shutdown as shutdownRevolution,
} from "./revolution-api/index.js";
import uniformsRouter, {
  initialise as initialiseUniforms,
} from "./hfssuniforms-api/index.js";

// Register API modules here. Keep existing URL prefixes stable for their clients.
// publicRouter is reserved for endpoints with their own origin/input/rate policies.
export const apis = [
  {
    name: "Revolution Rumble API",
    path: "/revolution-rumble",
    isolatedRouter: revolutionRouter,
    initialise: initialiseRevolution,
    shutdown: shutdownRevolution,
  },
  {
    name: "Client website apps",
    path: "/clientportal/api/apps",
    router: clientAppsRouter,
  },
  {
    name: "Sandgate Seniors API",
    path: "/senior-citz/api",
    router: seniorCitzRouter,
  },
  {
    name: "Main API",
    path: "/",
    router: mainRouter,
    initialise: initialiseMain,
  },
  {
    name: "Konnect API",
    path: "/clientportal/api/konnect",
    router: konnectRouter,
    publicRouter: konnectPublicRouter,
  },
  {
    name: "VisitPulse API",
    path: "/clientportal/api/analytics",
    router: visitpulseRouter,
    publicRouter: visitpulsePublicRouter,
    initialise: initialiseVisitpulse,
  },
  {
    name: "HFSS Uniforms API",
    path: "/hfssuniformsapp",
    router: uniformsRouter,
    initialise: initialiseUniforms,
  },
];
