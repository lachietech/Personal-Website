import { PortalTopbar } from "./PortalTopbar.jsx";

export function PortalLayout({
  title,
  eyebrow,
  subtitle,
  headerActions,
  children,
  className = "",
  fullScreen = false,
}) {
  return (
    <div className={`portal-app${fullScreen ? " portal-app--workspace" : ""}`}>
      <a className="skip-link" href="#portal-content">
        Skip to content
      </a>
      <PortalTopbar />
      <main
        id="portal-content"
        tabIndex={-1}
        className={`portal-main${fullScreen ? " portal-main--workspace" : ""} ${className}`}
      >
        <section className="portal-header compact-header">
          <div className="portal-header-copy">
            <p className="eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            {subtitle && <p className="portal-subtitle">{subtitle}</p>}
          </div>
          {headerActions}
        </section>
        {children}
      </main>
    </div>
  );
}

export function FormMessage({ message }) {
  if (!message?.text) return null;
  return (
    <p className={`form-message ${message.type || ""}`} role="status">
      {message.text}
    </p>
  );
}
