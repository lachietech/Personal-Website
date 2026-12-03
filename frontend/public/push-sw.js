/* Konnect push only: no fetch handler or offline caching. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

function mailboxUrl(value) {
  const fallback = new URL("/clientportal/konnect", self.location.origin);
  try {
    const url = new URL(value, self.location.origin);
    if (url.origin !== fallback.origin || url.pathname !== fallback.pathname)
      return fallback.href;
    const id = url.searchParams.get("message");
    if (/^[a-f\d]{24}$/i.test(id || ""))
      fallback.searchParams.set("message", id);
  } catch {
    /* Use the mailbox for malformed payloads. */
  }
  return fallback.href;
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() || {};
  } catch {
    /* Show a generic alert. */
  }
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(
        typeof payload.title === "string"
          ? payload.title.slice(0, 120)
          : "New Konnect message",
        {
          body:
            typeof payload.body === "string"
              ? payload.body.slice(0, 240)
              : "You have a new message in your mailbox.",
          icon: "/favicon.png",
          tag:
            typeof payload.tag === "string"
              ? payload.tag.slice(0, 100)
              : "konnect-message",
          data: { url: mailboxUrl(payload.url) },
        },
      );
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of clients)
        client.postMessage({ type: "konnect:new-message" });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = mailboxUrl(event.notification.data?.url);
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = clients.find(
        (client) => new URL(client.url).pathname === "/clientportal/konnect",
      );
      if (existing) {
        const navigated = await existing.navigate(target);
        if (navigated) return navigated.focus();
      }
      return self.clients.openWindow(target);
    })(),
  );
});
