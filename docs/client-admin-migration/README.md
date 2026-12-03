# Hosted website cards

Applications shows a separate card for Sandgate Seniors, Revolution Rumble,
Uniform Shop, Logan City Tenpin and Bone's Farming & Transport. Administrators
see every registered site. Clients see only their enabled assigned sites.
There is no additional website directory or generic website administration card.

In **Clients & payments**, select the client, expand **Manage client details**,
then use **Website access** to assign the website, set its card name and optionally
add its HTTPS public address. Each website can belong to one client account at a
time. Multiple portal users linked to that client share its access. The portal
administrator can open all enabled assigned websites. Disable or remove access
there to revoke it immediately without deleting any website content. To move a
site to another client, remove its current assignment first.

Sandgate's notices, images and timetable, Revolution's tournament/registration/
scoring/email screens, and the Uniform Shop's dashboard/sales/POS/receipts/stock
run within the shared portal menu. Logan City Tenpin and the farming/transport
site currently have no administration tools; their cards open a short overview
and a Visit website link when an address is configured. No editing tools have
been invented for those static sites.

The administration workspaces fill the available viewport beneath the shared
Nielsen Innovations navigation. The original Revolution screen logic and Uniform
Shop DOM controllers are retained. Uniform Shop's native document runs in a
same-origin frame so its cart, receipt preview, stock dialogs, detailed forecasts,
bulk monthly sales entry, user editor and audit history stay together. The frame
uses the same portal authentication and CSRF-protected API; it contains no client
secrets. Only navigation, transport and presentation are adapted. Its mobile
section menu scrolls horizontally to leave space for the active tool.

Sandgate also retains image previews and its native administrator registration.
Notice changes preserve any unsaved timetable edits. Existing native account
records and audit history remain in their original databases. Native account
registration or editing does not grant access to the Nielsen portal: a portal
user still needs the enabled website assignment described above. Uniform Shop's
My Account screen updates the signed-in portal account, using the same password
validation as the shared Account page.

The three main apps appear first, followed by website management cards.
Administrators also see an analytics card for every hosted website. Clients see
one VisitPulse card in the main row, without duplicate website analytics cards.
An administrator can open all hosted website
analytics cards, including sites not yet assigned. Clients need a current,
enabled website assignment to open either card. Removing access also blocks
copied analytics links immediately.

## Website analytics

Each analytics card opens a VisitPulse report scoped to that website. The main
VisitPulse card continues to show the signed-in account's own traffic. Hosted
reports use existing stored events; no historical data is copied or moved.

The default tracking accounts match the existing integrations: `sandgateseniors`
for Sandgate, `revolutionbowlingsupplies` for Revolution and `bonesfarmingco` for
Bone's Farming & Transport. Reports include only the account's exact registered
origins in `VISITPULSE_SITES`. Accounts must exist and be active. A missing
account/origin registration displays **Analytics setup pending**, rather than
showing another website's traffic or treating an incomplete setup as zero visits.
The two analytics configuration settings accept trailing commas after the last
array or object item; other malformed JSON and unregistered origins are rejected.

Logan City Tenpin and Uniform Shop do not currently have VisitPulse trackers in
their local source. Their analytics cards are included and show setup pending.
When connecting their tracking, set `VISITPULSE_HOSTED_SITES` on the Nielsen
backend to map their registered module keys (`logan-city-tenpin` and `uniforms`)
to their actual active tracking usernames. This setting can also override the
three default account mappings. It accepts a JSON object whose values are either
a username or `{ "username": "actualaccount", "origins": ["https://example.com"] }`.
Explicit origins must already be registered for that account in `VISITPULSE_SITES`;
use this form to isolate a site when one tracking account serves several websites.
Do not add origins to the portal's trusted authentication origins for tracking.
Install the existing portable tracker in those websites when connecting them.
These server settings and any tracker installation require deployment before
new visits can appear; no live configuration was changed by this UI update.

## Connections and deployment

These changes are prepared locally; production services and assignments have
not been changed. Deploy the portal frontend and backend together. Website
access records are stored in the existing portal database's `client_admin_apps`
collection; do not manually map clients by guessed names or email addresses.

Sandgate and Uniform Shop use the existing `MONGO_URI_SENIOR_CITZ` and
`MONGO_URI_UNIFORMS` connections on the Nielsen backend. Check that they point to
the existing sites' databases so that public pages and portal controls see the
same data. No database copy or schema migration is needed for existing content.

Revolution Rumble's full API now runs inside the Nielsen backend at
`/revolution-rumble/api`. The portal uses its local handlers directly. Set
`MONGO_URI_REVOLUTION` to the existing Revolution database URI and use the
namespaced Revolution email/session settings in the
[API transfer guide](../../backend/revolution-api/README.md). The old forwarding
URL and shared bridge secrets are no longer needed. Deploy the Nielsen backend
before switching the public Revolution frontend to the new API base.

The sibling project source changes in `cutover.json` have already been applied
locally to Revolution Rumble, Sandgate and the standalone Uniform Shop. Their
old admin pages redirect to the corresponding portal card after deployment.
Public website pages and Revolution's bowler accounts remain available.

Deploy the Nielsen services first. Create client
assignments and check each website through an administrator account and its
assigned client account. Check that another client's account gets neither the
card nor access to a copied direct link. Then deploy the client-site redirects
and close legacy administration APIs with these settings:

| Service                         | Setting                        |
| ------------------------------- | ------------------------------ |
| Nielsen backend                 | `SENIOR_CITZ_PORTAL_ONLY=true` |
| Nielsen backend                 | `UNIFORMS_PORTAL_ONLY=true`    |
| Standalone Uniform Shop backend | `PORTAL_ADMIN_ONLY=true`       |

The legacy API flags should be enabled as part of the final cutover, after portal
access has been verified. Until then, legacy API authentication remains enabled.
If a connection is unavailable the portal reports the error; it does not grant
access through an unprotected fallback.

## Validation

Run `npm run build` and `node --test backend/client-apps-api/tests/access.test.js`.
The access tests exercise current database roles, client scoping, revocation,
reassignment, CSRF, multipart uploads, HTTPS address validation and local
Revolution administration. The transferred API includes its original regression
suite, and the combined-backend tests check its public prefix, bowler sign-in,
separate sessions, CORS, CSRF and database isolation:

```powershell
node --test backend/revolution-api/tests/*.test.js backend/client-apps-api/tests/*.test.js
```

`frontend/scripts/client-admin-cutover.mjs --apply` reapplies the saved external
changes idempotently and checks all existing file hashes before writing. The
`--prepare` command is for an untouched source checkout; do not regenerate the
manifest over an already migrated project. Revolution has been removed from the
manifest and prepare step: its public project is static-only, with portal redirects
and a direct Nielsen API connection. Its obsolete backend and admin screens have
been removed from that project. The one-time Revolution import utilities are
retired; maintain the transferred screens and API directly in this repository.

`node frontend/scripts/import-uniform-admin.mjs` refreshes the original Uniform
Shop document, stylesheet and controllers from the sibling project. It keeps the
Nielsen presentation override and portal transport entry separate. Run it only
when deliberately updating the transferred source; a normal build has no
dependency on any sibling directory.

For a disposable browser check on Windows with Edge installed, run
`node frontend/scripts/check-admin-ui.mjs`. It builds a separate temporary site
and uses sample API responses without connecting to client databases. It checks
the cards, seven Uniform sections, bulk monthly entry with CSRF, persistent POS
cart, Sandgate controls, Revolution's tournament editor and desktop/mobile
workspace sizing. It writes `qa-admin-*.png` screenshots in the project root.
