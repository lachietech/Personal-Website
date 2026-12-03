import { portalRequest } from "../client-portal/api/portalApi.js";

const API = "/clientportal/api/konnect/push";
export const supportsPush = () =>
  window.isSecureContext &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

function publicKeyBytes(key) {
  return Uint8Array.from(
    atob(key.replace(/-/g, "+").replace(/_/g, "/")),
    (char) => char.charCodeAt(0),
  );
}

export async function currentSubscription() {
  const registration =
    await navigator.serviceWorker.getRegistration("/clientportal/");
  if (!registration?.active?.scriptURL.endsWith("/push-sw.js")) return null;
  return registration.pushManager.getSubscription();
}

export async function notificationStatus() {
  const config = await portalRequest(`${API}/config`);
  if (!config.enabled) return { config, subscribed: false };
  const subscription = await currentSubscription();
  const status = subscription
    ? await portalRequest(`${API}/status`, {
        method: "POST",
        body: { endpoint: subscription.endpoint },
      })
    : { subscribed: false };
  return { config, ...status };
}

export async function enableNotifications(publicKey, permission) {
  // Permission is requested by the click handler before its first await.
  if ((await permission) !== "granted")
    throw new Error(
      "Allow notifications in your browser settings to enable alerts.",
    );
  const registration = await navigator.serviceWorker.register("/push-sw.js", {
    scope: "/clientportal/",
    updateViaCache: "none",
  });
  if (!registration.active) {
    const worker = registration.installing || registration.waiting;
    if (worker)
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          worker.removeEventListener("statechange", changed);
          reject(new Error("Notification setup timed out. Please try again."));
        }, 15000);
        function changed() {
          if (["activated", "redundant"].includes(worker.state)) {
            clearTimeout(timer);
            worker.removeEventListener("statechange", changed);
            if (worker.state === "activated") resolve();
            else
              reject(new Error("Notification setup failed. Please try again."));
          }
        }
        worker.addEventListener("statechange", changed);
        changed();
      });
  }
  let subscription = await registration.pushManager.getSubscription();
  const key = publicKeyBytes(publicKey);
  const existingKey = subscription?.options.applicationServerKey;
  if (
    subscription &&
    (!existingKey || new Uint8Array(existingKey).toString() !== key.toString())
  ) {
    await portalRequest(`${API}/subscriptions`, {
      method: "DELETE",
      body: { endpoint: subscription.endpoint },
    });
    if (!(await subscription.unsubscribe()))
      throw new Error("Unable to renew notifications. Please try again.");
    subscription = null;
  }
  const created = !subscription;
  subscription ||= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  });
  try {
    await portalRequest(`${API}/subscriptions`, {
      method: "PUT",
      body: subscription.toJSON(),
    });
  } catch (error) {
    if (created) await subscription.unsubscribe().catch(() => {});
    throw error;
  }
}

export async function disableNotifications() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await portalRequest(`${API}/subscriptions`, {
    method: "DELETE",
    body: { endpoint: subscription.endpoint },
  });
  if (!(await subscription.unsubscribe()))
    throw new Error(
      "Alerts are disabled for your account. Please try again to remove the browser subscription.",
    );
}

export async function testNotification() {
  const subscription = await currentSubscription();
  if (!subscription)
    throw new Error("Enable notifications on this device first.");
  return portalRequest(`${API}/test`, {
    method: "POST",
    body: { endpoint: subscription.endpoint },
  });
}
