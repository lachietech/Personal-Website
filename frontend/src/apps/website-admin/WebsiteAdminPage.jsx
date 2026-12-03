import { useEffect, useState } from "react";
import { PortalLayout } from "../client-portal/components/PortalLayout.jsx";
import { portalRequest } from "../client-portal/api/portalApi.js";
import { SandgateAdmin } from "./SandgateAdmin.jsx";
import { RevolutionAdmin } from "./RevolutionAdmin.jsx";
import { UniformAdmin } from "./UniformAdmin.jsx";

export default function WebsiteAdminPage({ user }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const query = new URLSearchParams(window.location.search);
  const requested = query.get("app");
  const site = query.get("site");
  useEffect(() => {
    if (!requested && !site) {
      window.location.replace("/clientportal");
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    portalRequest("/clientportal/api/apps")
      .then(({ apps }) => {
        if (!active) return;
        const app = apps.find((item) =>
          requested ? item.id === requested : item.moduleKey === site,
        );
        if (!app)
          throw new Error(
            "This website is not assigned to your account, or access has been removed.",
          );
        setSelected(app);
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requested, site, version]);
  return (
    <PortalLayout
      fullScreen
      eyebrow="Your website"
      title={selected?.name || "Website access"}
      subtitle={
        selected?.clientName ||
        selected?.description ||
        "Open your website from its Applications card."
      }
      className={`website-admin${selected?.moduleKey === "uniforms" && !loading && !error && selected.enabled ? " website-admin--uniform" : ""}`}
      headerActions={
        <div className="website-admin-actions">
          {selected?.websiteUrl && (
            <a
              className="secondary-button"
              href={selected.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Visit website
            </a>
          )}
          <a className="secondary-button" href="/clientportal">
            Applications
          </a>
        </div>
      }
    >
      {loading && <p role="status">Opening your website...</p>}
      {error && (
        <div className="notice warning" role="alert">
          {error}{" "}
          <button
            className="text-button"
            type="button"
            onClick={() => setVersion((value) => value + 1)}
          >
            Try again
          </button>
          {user.role === "admin" && (
            <p>
              Manage website access in the{" "}
              <a href="/clientportal/billing">client’s account details</a>.
            </p>
          )}
        </div>
      )}
      {!loading &&
        !error &&
        selected &&
        (!selected.enabled ? (
          <p className="notice warning">
            Website access is disabled. Restore it in the client’s account
            details.
          </p>
        ) : selected.moduleKey === "sandgate-seniors" ? (
          <SandgateAdmin key={selected.id} app={selected} />
        ) : selected.moduleKey === "revolution-rumble" ? (
          <RevolutionAdmin key={selected.id} app={selected} />
        ) : selected.moduleKey === "uniforms" ? (
          <UniformAdmin key={selected.id} app={selected} />
        ) : (
          <section className="invoice-panel">
            <h2>{selected.name}</h2>
            <p>This website does not currently have administration tools.</p>
            {selected.websiteUrl && (
              <a
                className="action-button"
                href={selected.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Visit website{" "}
                <i className="bi bi-arrow-up-right" aria-hidden="true" />
              </a>
            )}
          </section>
        ))}
    </PortalLayout>
  );
}
