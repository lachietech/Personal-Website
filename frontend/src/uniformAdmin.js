import { apiUrl } from "./api/http.js";

const nativeFetch = window.fetch.bind(window);
let csrfTokenPromise;
function getCsrfToken() {
  if (!csrfTokenPromise) {
    csrfTokenPromise = nativeFetch(apiUrl("/csrf-token"), {
      credentials: "include",
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok || !data.csrfToken)
        throw new Error("Unable to fetch the security token.");
      return data.csrfToken;
    });
    csrfTokenPromise.catch(() => {
      csrfTokenPromise = undefined;
    });
  }
  return csrfTokenPromise;
}

const appId = new URLSearchParams(window.location.search).get("app");
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
async function portalFetch(resource, options = {}) {
  if (
    !/^[a-f\d]{24}$/i.test(appId || "") ||
    typeof resource !== "string" ||
    !resource.startsWith("/api/")
  ) {
    return json(
      { error: "Open the Uniform Shop from its Applications card." },
      400,
    );
  }
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  if (!["GET", "HEAD", "OPTIONS"].includes(method))
    headers.set("x-csrf-token", await getCsrfToken());
  let target = `/clientportal/api/apps/${appId}${resource}`;
  let requestMethod = method;
  if (resource === "/api/auth/change-password") {
    // Account credentials belong to the shared portal after the transfer.
    target = "/clientportal/api/auth/account";
    requestMethod = "PUT";
  } else if (resource === "/api/auth/logout") {
    target = "/clientportal/api/auth/logout";
  }
  const response = await nativeFetch(apiUrl(target), {
    ...options,
    method: requestMethod,
    headers,
    credentials: "include",
  });
  if (response.ok && resource === "/api/auth/change-password") {
    const data = await response.json();
    return json({ ...data, user: { ...data.user, role: "admin" } });
  }
  return response;
}

// core.js retains its own fetch wrapper. Its underlying transport is the same
// authenticated, CSRF-protected app API used by the other portal screens.
window.UniformShopApp = { nativeFetch: portalFetch };
async function start() {
  for (const name of [
    "core",
    "dashboard",
    "sales",
    "pos",
    "receipts",
    "stock",
    "access",
    "navigation",
    "auth",
  ]) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `/static/clientportal/uniforms/js/${name}.js`;
      script.onload = resolve;
      script.onerror = () =>
        reject(
          new Error(
            "The Uniform Shop could not load. Reload this application.",
          ),
        );
      document.body.append(script);
    });
  }
  const app = window.UniformShopApp;
  for (const method of [
    "setupAuthUI",
    "setupNavigation",
    "setupFilterButtons",
    "setupAddMonthForm",
    "setupModal",
    "setupPOS",
    "setupReceipts",
    "setupStockManager",
    "setupAccessManagement",
    "setupAccountSection",
    "renderPOSCart",
  ]) {
    app[method]?.();
  }
  app.state.appInitialized = true;
  await app.restoreSession();
}
start().catch((error) => {
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = error.message;
  document.body.prepend(message);
});
