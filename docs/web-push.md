# Konnect Web Push

Konnect can alert each recipient's opted-in devices when a contact enquiry is
saved. This includes the homepage and public Konnect integrations. Alerts use
generic text, without the sender, subject or message body, and open the message
in the authenticated mailbox. Existing mailbox ownership checks still apply.

## Configure the backend

Install dependencies with `npm ci` from the repository root. Generate a VAPID
pair **once** using the installed `web-push` CLI:

```sh
npx --no-install web-push generate-vapid-keys --json
```

Set these variables in `backend/.env` locally and in the existing Render **API
Web Service** environment for production:

```dotenv
WEB_PUSH_PUBLIC_KEY=your-generated-publicKey
WEB_PUSH_PRIVATE_KEY=your-generated-privateKey
WEB_PUSH_SUBJECT=mailto:contactus@nielseninnovations.com
```

Use a real monitored contact address or HTTPS contact URL for the subject.
Keep the private key secret and retain the same pair across restarts and replicas.
No `VITE_*` key setting is needed: authenticated clients fetch the public key
from the API. Startup rejects incomplete, invalid or mismatched key settings.
With all three variables absent, push is disabled and other functionality works.

The existing portal database stores subscriptions in
`konnect_push_subscriptions`, with one unique record per endpoint. No new
database service is needed. Ensure the deployment's MongoDB credentials allow
collection/index creation, as for the existing Mongoose models.

Rebuild and deploy both the frontend and backend. `/push-sw.js` must serve
JavaScript from the **frontend origin** (not an HTML rewrite) with fresh cache
validation. The existing build copies it from `frontend/public`. Registering it
with scope `/clientportal/` does not require a `Service-Worker-Allowed` header
because the script lives at the root. It has no fetch handler or offline cache.
`render.yaml` and the local preview permit `worker-src 'self'`; copy the updated
CSP to Render's dashboard if the static site is configured independently of the
Blueprint. Retain the backend origin in `connect-src`.

## Enable and verify

1. Open `/clientportal/konnect` and sign in on HTTPS, or localhost in development.
2. Open **Notifications**, click **Enable notifications**, and accept the browser
   permission prompt. The prompt runs only from this explicit action.
3. Click **Send test** and check the device notification.
4. Submit an enquiry for that account, close the mailbox, and check the alert.
   Clicking it opens the saved message, including after signing in again.
5. Click **Disable notifications** on this device and verify further enquiries
   remain in the mailbox without producing a push alert here.

Subscriptions are per browser and device, associated with the account that last
explicitly enabled them. Signing out does not disable opted-in background alerts.
Disable notifications before leaving a shared device. Switching accounts never
silently transfers the subscription: the new account must click Enable.
Permission denial, unsupported browsers, missing server configuration and provider
errors appear in the notification settings. On iPhone/iPad, use the installed
Home Screen web app on a version supporting Web Push. OS focus modes and browser
settings may suppress or delay display even after a provider accepts a message.

Push delivery is best effort after durable message storage; errors never roll
back an enquiry. Provider requests have a 5-second socket timeout, bounded
concurrency and a one-hour TTL. There is no application retry queue. Expired
subscriptions (provider HTTP 404/410) are removed; temporary failures are retained.
Only active recipient accounts and subscriptions matching the current VAPID public
key receive alerts. After key rotation, users must enable notifications again.
Do not rotate keys routinely. Notifications can remain queued at the provider
for up to the TTL after disabling a subscription.

## Private API

All paths below start with `/clientportal/api/konnect/push`. They use portal cookie
authentication, trusted-origin checks, rate limits and no-store responses. Every
POST, PUT and DELETE also needs the existing session-bound `x-csrf-token`.

| Method and path | JSON body | Result |
| --- | --- | --- |
| `GET /config` | None | `{enabled, publicKey}`; never returns the private key |
| `POST /status` | `{endpoint}` | `{subscribed}` for the current user and VAPID key |
| `PUT /subscriptions` | Browser `PushSubscription.toJSON()` | Save/refresh this browser's subscription for the current user |
| `DELETE /subscriptions` | `{endpoint}` | Remove only the current user's matching subscription |
| `POST /test` | `{endpoint}` | Send only to the current user's matching device; limited to 3/minute per IP |

Endpoint URLs are sent in request bodies to avoid URL access logs. HTTPS browser
push providers from Google, Mozilla, Apple and Windows are allowed; arbitrary
destinations, credentials and nonstandard ports are rejected before outbound
requests. Public intake cannot register subscriptions or trigger arbitrary sends.
Provider errors are logged without endpoint URLs, keys or provider response bodies.

## Automated checks

```sh
node --test backend/konnect-api/tests/push.test.js
node --test backend/shared/tests/security.test.js
npm run build
```

The push tests use real JWT/CSRF middleware and mock database/provider boundaries.
Live delivery still requires configured VAPID keys, a supported browser, permission
and access to its push provider.

Protocol/library references: [web-push documentation](https://github.com/web-push-libs/web-push),
[Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API).
