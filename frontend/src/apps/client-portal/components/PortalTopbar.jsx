import { useState } from "react";
import { AppTopbar } from "../../../components/AppTopbar.jsx";
import { PortalBrand } from "./PortalBrand.jsx";
import { PushNotifications } from "../../konnect-mailbox/PushNotifications.jsx";
import { portalRequest } from "../api/portalApi.js";
import { pagePath } from "../../../pagePath.js";

const appNames = {
  "/clientportal": "Your workspace",
  "/clientportal/billing": "Clients & payments",
  "/clientportal/konnect": "Konnect Mailbox",
  "/clientportal/visitpulse": "VisitPulse Analytics",
  "/clientportal/account": "Account settings",
  "/clientportal/notification-guide": "Notification guide",
  "/clientportal/website-admin": "Your website",
};

export function PortalTopbar() {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const pathname = pagePath(window.location.pathname);

  function link(href, label, icon) {
    return (
      <a
        href={href}
        aria-label={label}
        title={label}
        aria-current={pathname === href ? "page" : undefined}
      >
        <i className={`bi ${icon}`} aria-hidden="true" />
        <span className="app-nav-label">{label}</span>
      </a>
    );
  }

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      await portalRequest("/clientportal/api/auth/logout", { method: "POST" });
      window.location.assign("/clientportal/login");
    } catch (failure) {
      setError(failure.message || "Unable to sign out. Please try again.");
      setSigningOut(false);
    }
  }

  return (
    <AppTopbar
      className="app-topbar--portal"
      label="Client portal navigation"
      brand={
        <div className="portal-topbar-identity">
          <PortalBrand />
          <span className="portal-topbar-app">
            {appNames[pathname] || "Client portal"}
          </span>
        </div>
      }
    >
      {link("/clientportal", "Applications", "bi-grid")}
      <PushNotifications />
      {link(
        "/clientportal/notification-guide",
        "Notification guide",
        "bi-question-circle",
      )}
      {link("/clientportal/account", "Account", "bi-person-circle")}
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        aria-label={signingOut ? "Signing out" : "Sign out"}
        title="Sign out"
      >
        <i className="bi bi-box-arrow-right" aria-hidden="true" />
        <span className="app-nav-label">
          {signingOut ? "Signing out..." : "Sign out"}
        </span>
      </button>
      {error && (
        <p className="portal-menu-error" role="alert">
          {error}
        </p>
      )}
    </AppTopbar>
  );
}
