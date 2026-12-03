import { useEffect, useState } from "react";
import { portalApps } from "../utils/appRoutes.js";
import { PortalLayout } from "../components/PortalLayout.jsx";
import { portalRequest } from "../api/portalApi.js";

export function ApplicationsPage({ user }) {
  const [websites, setWebsites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      portalRequest("/clientportal/api/apps"),
      user.role === "admin"
        ? portalRequest("/clientportal/api/apps/catalog")
        : Promise.resolve(null),
    ])
      .then(([assigned, catalog]) => {
        if (!active) return;
        setWebsites(
          catalog
            ? catalog.modules.map((site) => ({
                ...site,
                ...assigned.apps.find(
                  (app) => app.moduleKey === site.moduleKey,
                ),
              }))
            : assigned.apps,
        );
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
  }, [user.role, version]);
  return (
    <PortalLayout
      eyebrow="Your workspace"
      title={`Welcome back, ${user.username}.`}
      subtitle="Your applications, together in one place."
    >
      <section
        className="application-grid application-grid-primary"
        aria-label="Main applications"
      >
        {portalApps
          .filter((app) => !app.adminOnly || user.role === "admin")
          .map((app) => (
            <a
              className={`application-card application-${app.id}`}
              href={app.href}
              key={app.id}
            >
              <span className="application-icon">
                <i className={`bi ${app.icon}`} aria-hidden="true" />
              </span>
              <span className="application-kind">{app.kind}</span>
              <h2>{app.label}</h2>
              <p>{app.description}</p>
              <small>{app.detail}</small>
              <span className="application-open">Open application</span>
            </a>
          ))}
      </section>
      {loading && <p role="status">Loading your websites...</p>}
      {error && (
        <div className="notice warning" role="alert">
          Unable to load your websites. {error}{" "}
          <button
            className="text-button"
            type="button"
            onClick={() => setVersion((value) => value + 1)}
          >
            Try again
          </button>
        </div>
      )}
      <section
        className="application-grid application-grid-websites"
        aria-label={
          user.role === "admin"
            ? "Your websites and analytics"
            : "Your websites"
        }
      >
        {!loading &&
          !error &&
          websites.flatMap((site) => [
            <a
              className="application-card application-website"
              href={
                site.id && site.enabled ? site.href : "/clientportal/billing"
              }
              key={`${site.moduleKey}-website`}
            >
              <span className="application-icon">
                <i className={`bi ${site.icon}`} aria-hidden="true" />
              </span>
              <span className="application-kind">Website</span>
              <h2>{site.name}</h2>
              <p>{site.description}</p>
              <small>
                {!site.id
                  ? "Assign this website in the client’s account."
                  : !site.enabled
                    ? "Client access disabled"
                    : site.clientName || "Your website"}
              </small>
              <span className="application-open">
                {site.id && site.enabled
                  ? "Open website"
                  : "Manage client access"}{" "}
                <i className="bi bi-arrow-up-right" aria-hidden="true" />
              </span>
            </a>,
            ...(user.role === "admin"
              ? [
                  <a
                    className="application-card application-site-analytics"
                    href={`/clientportal/visitpulse?site=${encodeURIComponent(site.moduleKey)}`}
                    key={`${site.moduleKey}-analytics`}
                  >
                    <span className="application-icon">
                      <i className="bi bi-graph-up" aria-hidden="true" />
                    </span>
                    <span className="application-kind">Website analytics</span>
                    <h2>{site.name} analytics</h2>
                    <p>
                      Traffic, top pages and visitor insights for this website.
                    </p>
                    <small>{site.clientName || "VisitPulse Analytics"}</small>
                    <span className="application-open">View analytics</span>
                  </a>,
                ]
              : []),
          ])}
      </section>
    </PortalLayout>
  );
}
