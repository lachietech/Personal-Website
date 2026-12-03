# Revolution Rumble API in Nielsen Innovations

The complete Revolution API now runs in this backend. Portal administration calls
its local handlers; it no longer forwards requests to another backend. The public
Revolution website uses the same transferred API under `/revolution-rumble/api`.
Its React frontend remains in the Revolution website project.

Routes, scoring, advancement, registration and reservation rules, bowler accounts,
password recovery, email templates and email delivery retain their original logic.
The imported regression suite is included in `tests/`. Models use the dedicated
`revolutionDb` handle and retain their existing collection names and references.
No data copy or schema migration is required: use the original database URI.

## Backend configuration

Set these on the **Nielsen backend**, not the static frontend:

| Setting                                                                                                                           | Value                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `MONGO_URI_REVOLUTION`                                                                                                            | Existing Revolution backend's `MONGO_URI`, including its existing database name.                                            |
| `REVOLUTION_SESSION_SECRET`                                                                                                       | Existing Revolution `SECRET_KEY`, or another random secret of at least 32 characters. Falls back to Nielsen `SECRET_KEY`.   |
| `REVOLUTION_FRONTEND_URL`                                                                                                         | `https://revolutionrumble.com.au` (default in production). Account links continue to open the public website.               |
| `REVOLUTION_FRONTEND_ORIGINS`                                                                                                     | Exact allowed public website origins, comma-separated. Defaults to the canonical domain and its `www` domain in production. |
| `REVOLUTION_RESEND_API_KEY`                                                                                                       | Existing Revolution Resend credential. Separate from Nielsen's mail configuration.                                          |
| `REVOLUTION_FROM_EMAIL`                                                                                                           | Existing Revolution `FROM_EMAIL`.                                                                                           |
| `REVOLUTION_AUTH_FROM_EMAIL`                                                                                                      | Optional separate account email sender; otherwise uses `REVOLUTION_FROM_EMAIL`.                                             |
| `REVOLUTION_EMAIL_HOST`, `REVOLUTION_EMAIL_PORT`, `REVOLUTION_EMAIL_SECURE`, `REVOLUTION_EMAIL_USER`, `REVOLUTION_EMAIL_PASSWORD` | Existing SMTP settings if using SMTP instead of Resend.                                                                     |
| `REVOLUTION_SESSION_SAME_SITE`                                                                                                    | Defaults to `none` in production, `lax` locally. Production cookies use HTTPS.                                              |

The database is optional for the rest of the Nielsen service. If it is absent or
unavailable, Revolution reports 503 and its card reports unavailable. Production
startup validates the configured Revolution email and session settings.

## Frontend and deployment

The Revolution frontend's `VITE_REVOLUTION_API_URL` is:

```text
https://personal-website-53mf.onrender.com/revolution-rumble/api
```

Both development and production default to this hosted API, following Sandgate's
static frontend arrangement. To use a local Nielsen backend, explicitly set
`http://localhost:5000/revolution-rumble/api`. Legacy `VITE_API_URL` values remain
supported. Credentialed requests and CSRF protection are unchanged.
The Revolution project contains only the public frontend and its static Render
service; admin screens, the standalone Express backend, its local credentials and
its Node service definition have been removed. Old admin URLs redirect to Nielsen.
The local Nielsen frontend proxy also accepts the API prefix.

Deploy Nielsen's backend with the configuration above first. Verify
`/revolution-rumble/health`, public tournaments, a bowler sign-in and registration,
and portal administration for the assigned client. Then deploy the Revolution
frontend with the new API base. Confirm registration and account emails still
use the Revolution sender and public website links. Only after those checks
retire the old Revolution backend service in Render. Removing its source and
blueprint entry does not itself confirm that an existing live service has stopped.
No running production service or database has been deleted by this code change.

Bowler sessions use their own `revolution.sid` cookie scoped to
`/revolution-rumble`, with the existing Mongo `sessions` collection. Portal
sessions cannot authenticate a bowler, and bowler sessions cannot grant portal
access. Existing browser sessions on the old API host require a fresh sign-in.
Public admin sessions and forged legacy bridge headers cannot authorize portal
operations. The original session-backed CSRF token format is retained using the
same `csrf` token library directly, without the old wrapper's unused cookie mode.

`REVOLUTION_ADMIN_API_URL`, `REVOLUTION_ADMIN_SHARED_SECRET` and the old
`PORTAL_ADMIN_SHARED_SECRET` bridge are no longer needed by Nielsen Innovations.
Keep the website's enabled client assignment; portal access is checked on every
request and does not depend on the public bowler session.

## Validation

```powershell
node --test backend/revolution-api/tests/*.test.js backend/client-apps-api/tests/*.test.js
npm run build
```

Tests use sample data and mocked models. They do not connect to a client database
or send real emails. This is now the authoritative API source. The one-time source
import utility has been retired; builds and deployment do not depend on a sibling
folder. The portal screens are maintained directly in
`frontend/src/apps/website-admin/revolution/`.
