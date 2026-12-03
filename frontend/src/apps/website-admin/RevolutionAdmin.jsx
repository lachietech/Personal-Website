import { HashRouter, Navigate, NavLink, Route, Routes } from "react-router-dom";
import { configureRevolutionApp } from "./revolution/api.js";
import { AdminTournaments } from "./revolution/pages/AdminTournaments.jsx";
import { AdminRegistrations } from "./revolution/pages/AdminRegistrations.jsx";
import { AdminResults } from "./revolution/pages/AdminResults.jsx";
import { AdminEmails } from "./revolution/pages/AdminEmails.jsx";

export function RevolutionAdmin({ app }) {
  configureRevolutionApp(app.id);
  return (
    <div className="revolution-admin">
      <HashRouter>
        <nav
          className="website-app-tabs"
          aria-label="Revolution Rumble administration"
        >
          {[
            ["tournaments", "Tournaments"],
            ["registrations", "Registrations"],
            ["results", "Scoring"],
            ["email-templates", "Emails"],
          ].map(([page, label]) => (
            <NavLink key={page} to={`/admin/${page}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <Routes>
          <Route path="/admin/tournaments" element={<AdminTournaments />} />
          <Route path="/admin/registrations" element={<AdminRegistrations />} />
          <Route path="/admin/results" element={<AdminResults />} />
          <Route path="/admin/email-templates" element={<AdminEmails />} />
          <Route
            path="*"
            element={<Navigate to="/admin/tournaments" replace />}
          />
        </Routes>
      </HashRouter>
    </div>
  );
}
