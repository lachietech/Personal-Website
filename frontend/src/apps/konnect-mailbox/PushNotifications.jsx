import { useEffect, useState } from "react";
import {
  supportsPush,
  notificationStatus,
  enableNotifications,
  disableNotifications,
  testNotification,
} from "./pushNotifications.js";

export function PushNotifications() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const supported = supportsPush();
  const blocked = supported && Notification.permission === "denied";
  const enabled = status?.subscribed && Notification.permission === "granted";

  useEffect(() => {
    if (!supported) {
      setBusy(false);
      return;
    }
    let active = true;
    const refresh = () =>
      notificationStatus()
        .then((value) => {
          if (active) {
            setStatus(value);
            setError("");
          }
        })
        .catch((failure) => {
          if (active) setError(failure.message);
        })
        .finally(() => {
          if (active) setBusy(false);
        });
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [supported]);

  async function act(action) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (action === "enable") {
        await enableNotifications(
          status.config.publicKey,
          Notification.requestPermission(),
        );
        setStatus((value) => ({ ...value, subscribed: true }));
        setMessage(
          "Notifications are enabled on this device. Alerts continue when the mailbox is closed.",
        );
      } else if (action === "disable") {
        await disableNotifications();
        setStatus((value) => ({ ...value, subscribed: false }));
        setMessage("Notifications are disabled on this device.");
      } else {
        await testNotification();
        setMessage("Test sent. Check your device notifications.");
      }
    } catch (failure) {
      setError(failure.message);
      notificationStatus()
        .then(setStatus)
        .catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="konnect-push">
      <button
        type="button"
        className="konnect-push-toggle"
        aria-expanded={open}
        aria-controls="konnect-push-settings"
        onClick={() => setOpen(!open)}
      >
        <i
          className={`bi ${enabled ? "bi-bell-fill" : "bi-bell"}`}
          aria-hidden="true"
        />
        Notifications{enabled ? " on" : ""}
      </button>
      {open && (
        <section
          id="konnect-push-settings"
          className="konnect-push-settings"
          aria-label="Notification settings"
        >
          <h2>New message alerts</h2>
          <p>
            Get a private alert when an enquiry arrives. This setting applies to
            this browser and device. Alerts stay enabled after sign out; turn
            them off here on shared devices.
          </p>
          {!supported ? (
            <p>
              Push notifications need a supported browser over HTTPS or
              localhost. On iPhone or iPad, add this website to your Home Screen
              and open it there.
            </p>
          ) : blocked ? (
            <p>
              Notifications are blocked. Allow them in your browser or device
              settings, then return here.
            </p>
          ) : status && !status.config.enabled ? (
            <p>
              Notifications are not configured yet. Contact your administrator.
            </p>
          ) : null}
          {supported && (
            <div className="konnect-push-actions">
              <button
                type="button"
                disabled={
                  busy || (!enabled && (blocked || !status?.config.enabled))
                }
                onClick={() => act(enabled ? "disable" : "enable")}
              >
                {busy
                  ? "Please wait..."
                  : enabled
                    ? "Disable notifications"
                    : "Enable notifications"}
              </button>
              {enabled && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act("test")}
                >
                  Send test
                </button>
              )}
            </div>
          )}
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
        </section>
      )}
    </div>
  );
}
