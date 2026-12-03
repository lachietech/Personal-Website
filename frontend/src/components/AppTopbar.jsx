export function AppTopbar({
  brand,
  search,
  children,
  className = "",
  label = "Application navigation",
}) {
  return (
    <header
      className={`app-topbar${search ? " app-topbar--search" : ""} ${className}`}
    >
      <div className="app-topbar-brand">{brand}</div>
      {search && <div className="app-topbar-search">{search}</div>}
      <nav className="app-topbar-actions" aria-label={label}>
        {children}
      </nav>
    </header>
  );
}
