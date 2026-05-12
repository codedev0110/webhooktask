# Email Management System (Outlook + Microsoft Graph)

Production-oriented multi-tenant style **Node.js (Express) + TypeScript** API with a **React (Vite + TypeScript)** dashboard. Mailboxes are connected with **OAuth2 (Microsoft identity platform / Microsoft Entra ID)** and data is read or sent through **Microsoft Graph**. **Change notifications (webhooks)** keep the system in sync; if webhooks are unavailable, a **delta / polling** path takes over with **deduplicated** message processing.

## Architecture (high level)

- **API (`backend/`)**  
  - **Routes** – HTTP surface: OAuth start/callback, JSON API, webhook endpoint.  
  - **Controllers** – Request validation and response mapping.  
  - **Services** – Business rules: token lifecycle, cache, email operations, Graph subscriptions, sync.  
  - **Integrations** – `microsoftGraph/`: MSAL for the auth **authorization URL** only, **OAuth2 token endpoint** (Authorization Code + Refresh Token grants) for access/refresh tokens, **Graph SDK** for mail calls, **p-retry** for subscription create/delete.  
  - **Middlewares** – JWT session, global error handler.  
  - **Persistence (Prisma + PostgreSQL)** – `User`, `MicrosoftAccount` (encrypted tokens, subscription metadata, `deltaLink`, polling flags), `ProcessedMessage` (idempotency).  
  - **Optional Redis** – short TTL cache for list/first page and message body (safe to omit).  
  - **Background jobs** – `node-cron` renews expiring Graph subscriptions; `setInterval` runs poll/delta for mailboxes in **fallback** mode.

- **Web app (`frontend/`)** – React Router, session JWT in `localStorage`, three-pane layout: mailboxes, list, reader + reply + compose.

- **Security**  
  - **Refresh and access tokens** are **encrypted at rest** (AES-256-GCM) with `TOKEN_ENCRYPTION_KEY`.  
  - **API session** uses **HS256 JWT** (`JWT_SECRET`) after OAuth; never send refresh tokens to the browser.  
  - **Webhook `clientState`** is an HMAC of the mailbox row id with a per-row secret so forged callbacks fail closed.

```
Browser ──OAuth──► Microsoft ──code──► API ──tokens► PostgreSQL (encrypted)
                                                      │
API ◄──subscription notifications── Microsoft Graph ◄─┘
```

## How webhooks work internally

1. **Subscription creation** (`services/graphSubscriptionService.ts`): After a successful mailbox connection, the API calls Graph `POST /subscriptions` with  
   - `resource`: `users/{microsoftUserId}/mailFolders('inbox')/messages`  
   - `notificationUrl`: `{PUBLIC_WEBHOOK_BASE_URL}/webhook/microsoft`  
   - `clientState`: `HMAC-SHA256(accountId, subscriptionClientStateSecret)`  
   - `expirationDateTime`: rolling window (implemented ~48h; Graph caps vary).

2. **Validation handshake**: When the subscription is created or renewed, Graph calls `POST /webhook/microsoft?validationToken=...`. The handler returns **HTTP 200** with **`Content-Type: text/plain`** and the **exact token** as the body.

3. **Notifications**: Graph POSTs JSON `{ value: [ { subscriptionId, clientState, resourceData: { id }, … } ] }`. The service resolves `subscriptionId` → `MicrosoftAccount`, verifies `clientState`, records new Graph message ids in `ProcessedMessage`, and invalidates Redis inbox cache keys.

4. **Renewal**: Cron (`workers/scheduler.ts`) runs `renewExpiringSubscriptions()` so subscriptions are recreated before expiry (`SUBSCRIPTION_RENEW_HOURS_BEFORE_EXPIRY`).

5. **Failure handling**: Bad `clientState` or repeated failures can flip **`pollingEnabled`** so delta polling picks up changes (`services/emailSyncService.ts`) without duplicating work (`ProcessedMessage` uniqueness).

## Fallback polling / delta

- **`deltaLink`** on `MicrosoftAccount` stores Graph **delta** checkpoint URL (full URLs are normalized before calling the SDK).  
- **`pollAccountsDueForSync()`** runs on an interval (`POLL_INTERVAL_MINUTES`) for accounts with **`pollingEnabled`** (also used when `PUBLIC_WEBHOOK_BASE_URL` is unset so subscriptions cannot be created).  
- **`ProcessedMessage`** prevents double-processing between webhook and poll paths.

## Setup

### 1. Azure App Registration

1. Register an app in **Microsoft Entra ID** → **App registrations**.  
2. Add a **client secret**.  
3. **Authentication** → add platform **Web** → Redirect URI:  
   `http://localhost:3000/omnichannel/emails/microsoft/callback`  
   (must match `MICROSOFT_REDIRECT_URI`).  
4. **API permissions** (Delegated): `openid`, `offline_access`, `User.Read`, `Mail.Read`, `Mail.ReadWrite`, `Mail.Send` — **Grant admin consent** if required by tenant.  
5. Optional live webhook URL: expose your API over HTTPS (e.g. **ngrok**) and set `PUBLIC_WEBHOOK_BASE_URL` to that origin (no trailing path).

### 2. Database & optional Redis

```bash
docker compose up -d postgres redis
```

Copy `backend/.env.example` → `backend/.env` and set secrets:

- **`DATABASE_URL`**: e.g. `postgresql://app:app@localhost:5432/email_mgmt`  
- **`JWT_SECRET`**: ≥ 32 chars  
- **`TOKEN_ENCRYPTION_KEY`**: exactly **64 hex chars** (32 bytes), e.g. `openssl rand -hex 32`  
- **`MICROSOFT_*`** from Azure  

Optional: **`REDIS_URL=redis://localhost:6379`** for caching.

### 3. Migrate schema

From `backend/`:

```bash
npm install
npx prisma generate
npx prisma db push
```

### 4. Run API

```bash
npm run dev
```

Health: `GET http://localhost:3000/health`

### 5. Run SPA

From `frontend/`:

```bash
cp .env.example .env
npm install
npm run dev
```

Set `VITE_API_BASE_URL=http://localhost:3000` in `frontend/.env`.

Open **Login → Connect Outlook**, complete Microsoft consent, then use **Inbox**.

## API summary

| Method | Path | Notes |
|--------|------|--------|
| GET | `/omnichannel/emails/microsoft/connect` | Start OAuth |
| GET | `/omnichannel/emails/microsoft/callback` | OAuth redirect target |
| POST | `/webhook/microsoft` | Graph notifications + validation token |
| GET | `/api/v1/me` | Current user (Bearer JWT) |
| GET | `/api/v1/accounts` | Connected mailboxes |
| GET | `/api/v1/accounts/:accountId/messages` | Paginated inbox (`nextLink` query for cursor) |
| GET | `/api/v1/accounts/:accountId/messages/:messageId` | Full message |
| POST | `/api/v1/accounts/:accountId/send` | Send new mail |
| POST | `/api/v1/accounts/:accountId/messages/:messageId/reply` | Reply |

## Docker image (API)

The `backend/Dockerfile` builds a production image. Run database migrations (e.g. `npx prisma db push` or `prisma migrate deploy` from CI) **before** or **beside** the container; the image only runs `node dist/index.js`.

```bash
docker build -t email-api ./backend
```

## Production notes

- Serve **HTTPS** everywhere; rotate **client secret** and **JWT / encryption** keys with a migration plan for stored tokens.  
- HTML bodies rendered in the SPA use `dangerouslySetInnerHTML`; for untrusted mail consider **DOMPurify** client-side or sanitize server-side.  
- Tune **`express-rate-limit`** and add idempotency keys for send/reply if you expose public APIs.  
- Scale-out: run **one** scheduler instance or move renewal/polling to a **queue worker**; use **advisory locks** or a leader election if multiple APIs run.

## Repository layout

```
backend/src/
  config/          env + prisma
  controllers/
  integrations/microsoftGraph/
  middlewares/
  routes/
  services/
  utils/
  workers/
frontend/src/
  api/
  components/
  pages/
```
