# E-Library

A web and Android library application using one REST API and PostgreSQL database. The web client is served by the same Node.js service as the API, so both clients use the same origin when deployed.

## Features

- Guest catalog browsing, search, subject filtering, book details, and assistant
- Email/password registration and login with bcrypt password hashes and JWT sessions
- Shared student accounts and book catalog for the web app and Android app
- Administrator dashboard with book create, edit, and archive actions
- Server-side download activity and guest/student download limits
- Catalog-aware assistant recommendations sourced from PostgreSQL (no external AI provider is used)
- PostgreSQL schema initialization and 200 starter book records on server startup

The download action records activity and enforces a limit. The starter catalog does not include book files, so it does not deliver ebook downloads.

## Run locally

Requirements: Node.js 20+, PostgreSQL, and JDK 17+ with Android SDK for Android builds.

1. Create a PostgreSQL database named `elibrary`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, a random `JWT_SECRET` of at least 32 characters, and an `ADMIN_EMAIL` plus unique `ADMIN_PASSWORD` of at least 12 characters.
3. Install and start the API and web app:

   ```powershell
   npm install
   node --env-file=.env server.js
   ```

4. Open `http://localhost:3000`. Do not open `indexx.html` directly with `file://`; the page needs the API.

The server creates the tables and seeds the starter catalog at startup. When the configured administrator email already exists, startup sets that account's password to `ADMIN_PASSWORD` and promotes it to administrator. Keep these environment variables private.

Run API integration tests without PostgreSQL:

```powershell
npm test
```

The API tests use an in-memory PostgreSQL-compatible test database.

## Deploy to Render with Supabase

The root `render.yaml` defines one Node **Web Service** that uses a Supabase PostgreSQL database. Create a Supabase project, then use its direct or pooled Postgres connection string.

The Supabase connection URL has this shape:

```text
postgresql://postgres:YOUR_DATABASE_PASSWORD@db.YOUR_PROJECT_REF.supabase.co:5432/postgres
```

In the Render Blueprint environment, set `DATABASE_URL` to that value. Keep `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` private. The Node service creates the tables and seeds 200 starter books automatically when it starts.

After creating the resources:

1. In the `elibrary` service's **Environment** settings, set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` (at least 12 characters). The Blueprint generates `JWT_SECRET` and connects `DATABASE_URL` to the database.
2. Redeploy or restart the web service so it can bootstrap the administrator.
3. Open the `onrender.com` URL shown for the Blueprint's `elibrary` **Web Service**. Its root page forwards to `indexx.html`, and the page and API share the same origin. Do not use a separate Static Site URL.
4. Verify that `<web-service-url>/api/health` returns `{"status":"ok"}` and `<web-service-url>/api/books` returns a JSON catalog with book titles and authors before creating accounts.

If the page loads but `/api/health` or `/api/books` returns a plain-text 404, the URL is serving a Static Site or another service rather than this Node Web Service. Deploy the Blueprint above and use the URL from its `elibrary` Web Service. A successful static-page deployment alone does not deploy the API.

The Blueprint uses Render's free plans for an initial demo. Free web services can sleep. Free PostgreSQL databases expire 30 days after creation; Render makes expired databases inaccessible and deletes them after a 14-day grace period unless upgraded. Use a paid database plan for data that must persist.

## Android app

The Android client is in `app/` and uses the same REST API. Android Studio can open this repository as a Gradle project. To build a debug APK from PowerShell:

```powershell
.\gradlew.bat :app:assembleDebug
```

By default, the Android emulator connects to a local API at `http://10.0.2.2:3000/api/`. To build against the deployed Render service:

```powershell
.\gradlew.bat :app:assembleDebug -PAPI_BASE_URL=https://YOUR-SERVICE.onrender.com/api/
```

The URL must end in `/api/`. Replace the example host with the URL shown in Render. The debug manifest permits HTTP for local emulator development; use HTTPS for deployed services.

## REST API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Database-backed health check |
| `GET` | `/api/books?q=&category=&limit=&offset=` | Search and filter catalog |
| `GET` | `/api/books/:id` | Book details |
| `POST` | `/api/auth/register` | Register a shared student account |
| `POST` | `/api/auth/login` | Sign in and receive a JWT |
| `GET` | `/api/auth/me` | Read the current account (Bearer token) |
| `GET` | `/api/downloads?guestId=...` | Read download allowance |
| `POST` | `/api/downloads` | Record a guest or authenticated download |
| `POST` | `/api/assistant` | Find recommendations in the live catalog |
| `GET` | `/api/admin/dashboard` | Administrator summary (Bearer token) |
| `POST`, `PUT`, `DELETE` | `/api/admin/books` | Create, update, and archive catalog books |

Administrator credentials are created from server environment variables only; never put them in the web app or Android source.

## Initial testing evidence

`npm test` verifies API health, shared catalog search and details, registration/login and account lookup, guest and student download tracking/limits, catalog-backed assistant results, administrator authorization and book management, archive behavior, and repeatable startup seeding. A browser smoke check also exercised the homepage redirect, student registration/login/logout, book search/details, guest download tracking, assistant recommendations, and administrator book creation. The Android debug APK is build-checked with `:app:assembleDebug`.
