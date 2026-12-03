import { apiFetch } from "../../api/http.js";
import { getCsrfToken } from "../client-portal/api/portalApi.js";

export async function appRequest(appId, path, options = {}) {
  if (
    !/^[a-f\d]{24}$/i.test(appId) ||
    !path.startsWith("/") ||
    path.startsWith("//")
  )
    throw new Error("Invalid app request");
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  if (!["GET", "HEAD", "OPTIONS"].includes(method))
    headers.set("x-csrf-token", await getCsrfToken());
  let body = options.body;
  if (
    body !== undefined &&
    !(body instanceof FormData) &&
    typeof body !== "string"
  ) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  }
  const response = await apiFetch(
    `/clientportal/api/apps/${appId}/api${path}`,
    { ...options, method, headers, body, credentials: "include" },
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      result.error || "This app request could not be completed.",
    );
    error.status = response.status;
    throw error;
  }
  return result;
}
