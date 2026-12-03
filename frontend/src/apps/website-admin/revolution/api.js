import { appRequest } from "../api.js";
let appId;
export function configureRevolutionApp(value) { appId = value; }
export function api(path, options = {}) {
  if (!path.startsWith("/api/")) throw new Error("Invalid app path");
  return appRequest(appId, path.slice(4), options);
}
