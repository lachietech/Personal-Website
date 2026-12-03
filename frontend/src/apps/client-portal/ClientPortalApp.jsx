import { PortalSession } from "./components/PortalSession.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { ApplicationsPage } from "./pages/ApplicationsPage.jsx";
import { AccountPage } from "./pages/AccountPage.jsx";
import { NotificationGuidePage } from "./pages/NotificationGuidePage.jsx";
import { pagePath } from "../../pagePath.js";
import { lazy, Suspense } from "react";
const WebsiteAdminPage = lazy(
  () => import("../website-admin/WebsiteAdminPage.jsx"),
);
export function ClientPortalApp() {
  const pathname = pagePath(window.location.pathname);
  if (["/clientportal/admin", "/clientportal/client"].includes(pathname)) {
    window.location.replace("/clientportal/billing");
    return null;
  }
  const login = pathname === "/clientportal/login";
  return (
    <PortalSession login={login}>
      {(user, setUser) =>
        login ? (
          <LoginPage />
        ) : pathname === "/clientportal/account" ? (
          <AccountPage user={user} setUser={setUser} />
        ) : pathname === "/clientportal/notification-guide" ? (
          <NotificationGuidePage />
        ) : pathname === "/clientportal/website-admin" ? (
          <Suspense
            fallback={
              <p className="portal-loading" role="status">
                Loading website administration...
              </p>
            }
          >
            <WebsiteAdminPage user={user} />
          </Suspense>
        ) : (
          <ApplicationsPage user={user} />
        )
      }
    </PortalSession>
  );
}
