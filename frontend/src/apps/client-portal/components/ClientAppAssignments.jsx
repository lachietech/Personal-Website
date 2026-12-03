import { useEffect, useState } from "react";
import { portalRequest } from "../api/portalApi.js";

export function ClientAppAssignments({ clientId, onChanged }) {
  const [apps, setApps] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [moduleKey, setModuleKey] = useState("");
  const [name, setName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      portalRequest("/clientportal/api/apps/catalog"),
      portalRequest(`/clientportal/api/apps/clients/${clientId}`),
    ])
      .then(([available, assigned]) => {
        if (active) {
          setCatalog(available.modules);
          setApps(assigned.apps);
        }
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
  }, [clientId, version]);
  async function assign(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await portalRequest(`/clientportal/api/apps/clients/${clientId}`, {
        method: "POST",
        body: { moduleKey, name, websiteUrl, enabled: true },
      });
      setModuleKey("");
      setName("");
      setWebsiteUrl("");
      setVersion((value) => value + 1);
      onChanged?.();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="invoice-panel website-app-assignments"
      aria-label="Client website access"
    >
      <div className="panel-heading">
        <div>
          <h2>Website access</h2>
        </div>
      </div>
      <p>
        Each assigned website appears as its own Applications card for you and
        this client. Other clients cannot see or open it.
      </p>
      {error && (
        <p className="form-message error" role="alert">
          {error}{" "}
          <button
            className="text-button"
            type="button"
            onClick={() => setVersion((value) => value + 1)}
          >
            Reload websites
          </button>
        </p>
      )}
      {loading ? (
        <p role="status">Loading websites...</p>
      ) : (
        <>
          {apps.map((app) => (
            <Assignment
              key={app.id}
              app={app}
              onChanged={() => {
                setVersion((value) => value + 1);
                onChanged?.();
              }}
            />
          ))}
          {!apps.length && <p>No websites are assigned to this client yet.</p>}
          <form className="stack-form" onSubmit={assign}>
            <div className="form-grid">
              <label>
                Website
                <select
                  value={moduleKey}
                  required
                  disabled={busy}
                  onChange={(event) => {
                    setModuleKey(event.target.value);
                    setName(
                      catalog.find(
                        (item) => item.moduleKey === event.target.value,
                      )?.name || "",
                    );
                  }}
                >
                  <option value="">Choose a website</option>
                  {catalog
                    .filter(
                      (item) =>
                        !apps.some((app) => app.moduleKey === item.moduleKey),
                    )
                    .map((item) => (
                      <option key={item.moduleKey} value={item.moduleKey}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Card name
                <input
                  value={name}
                  maxLength={120}
                  required
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label>
                Website address (optional)
                <input
                  type="url"
                  pattern="https://.*"
                  placeholder="https://"
                  value={websiteUrl}
                  maxLength={2048}
                  disabled={busy}
                  onChange={(event) => setWebsiteUrl(event.target.value)}
                />
              </label>
            </div>
            <button
              className="action-button"
              type="submit"
              disabled={busy || !moduleKey}
            >
              {busy ? "Assigning..." : "Assign website"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}

function Assignment({ app, onChanged }) {
  const [name, setName] = useState(app.name);
  const [websiteUrl, setWebsiteUrl] = useState(app.websiteUrl || "");
  const [enabled, setEnabled] = useState(app.enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function change(remove = false) {
    if (
      remove &&
      !window.confirm(
        `Remove portal access to ${app.name}? Website data will be retained.`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await portalRequest(`/clientportal/api/apps/${app.id}`, {
        method: remove ? "DELETE" : "PATCH",
        ...(remove ? {} : { body: { name, websiteUrl, enabled } }),
      });
      onChanged();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="website-app-assignment">
      <label>
        Card name
        <input
          value={name}
          maxLength={120}
          required
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label>
        Website address (optional)
        <input
          type="url"
          pattern="https://.*"
          placeholder="https://"
          value={websiteUrl}
          maxLength={2048}
          disabled={busy}
          onChange={(event) => setWebsiteUrl(event.target.value)}
        />
      </label>
      <label className="checkbox-field">
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={(event) => setEnabled(event.target.checked)}
        />
        Enabled for you and the client
      </label>
      {!app.ready && (
        <p className="form-message">
          Service setup is pending. Configure this app’s backend connection
          before using it.
        </p>
      )}
      <div className="form-actions">
        {app.enabled && (
          <a className="secondary-button" href={app.href}>
            Open website
          </a>
        )}
        <button
          className="secondary-button"
          type="button"
          disabled={busy || !name.trim()}
          onClick={() => change()}
        >
          Save website
        </button>
        <button
          className="danger-button"
          type="button"
          disabled={busy}
          onClick={() => change(true)}
        >
          Remove access
        </button>
      </div>
      {error && (
        <p role="alert" className="form-message error">
          {error}
        </p>
      )}
    </div>
  );
}
