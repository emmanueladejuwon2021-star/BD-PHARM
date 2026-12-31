# Deployment Guide - BD-Pharm (PharmaLink UNILAG)

## 1. Database Setup (Turso / libSQL)

BD-Pharm uses **Turso (libSQL)** and automatically creates all required tables and indexes on first connection (`backend/src/config/schema.js`).

### Option A: Turso Dashboard (Web)
1. Sign in at [app.turso.tech](https://app.turso.tech) and open your database (e.g. `pharma-link-unilag`).
2. Copy the **Database URL** - it must have the exact form:
   `libsql://<database-name>-<org>.<region>.turso.io`
   *(Double-check that `.turso.io` appears only once.)*
3. Click **Create Token** (Read & Write), set an expiration (or Never), and copy the generated token immediately.

### Option B: Turso CLI
```bash
# Install Turso CLI (macOS / Linux)
curl -sSfL https://get.tur.so/install.sh | bash

# Sign in
turso auth login

# View database URL
turso db show pharma-link-unilag --url

# Generate an auth token
turso db tokens create pharma-link-unilag
```

### Local `.env` Setup
Create a `.env` file in the repository root (never commit `.env` to Git):
```env
TURSO_DATABASE_URL=libsql://<your-database>.turso.io
TURSO_AUTH_TOKEN=<your-turso-auth-token>
JWT_SECRET=<at-least-32-character-random-secret>
NODE_ENV=development
```

---

## 2. Primary Production Deployment on Vercel (Live: `https://bdpharm.vercel.app`)

This repository is pre-configured for full-stack Vercel deployment via `vercel.json` and `api/index.js`:
- **Frontend SPA** builds with `npm run build --workspace=@pharmalink/frontend` and publishes `frontend/dist`.
- **Backend Express API** runs as a Vercel Serverless Function at `/api/index.js` (`maxDuration: 30`, bundling `backend/src/**` and `shared/src/**`).
- **Routing** rewrites `/api/(.*)` to `/api/index.js` and all other paths to `/index.html` for SPA navigation.

### Required Environment Variables in Vercel
Configure these in **Project Settings -> Environment Variables** (never prefix secrets with `VITE_`):
- `NODE_ENV` = `production`
- `TURSO_DATABASE_URL` = `libsql://<your-database>.turso.io`
- `TURSO_AUTH_TOKEN` = `<your-turso-token>`
- `JWT_SECRET` = strong random 32+ character string (`openssl rand -hex 32`)
- `CLIENT_URL` = `https://bdpharm.vercel.app` *(optional; `VERCEL_URL` and `VERCEL_PROJECT_PRODUCTION_URL` are also allowed automatically)*
- `ADMIN_EMAIL`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` *(optional; for bootstrap/admin access)*
- `STORAGE_PROVIDER` = `cloudinary` or `s3` with corresponding credentials *(recommended for permanent uploads)*
- `RESEND_API_KEY`, `EMAIL_FROM` *(optional; for transactional email)*
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` *(optional; for Web Push notifications)*

### Pre-Deploy Checks
```bash
npm run check
npm test
npm run build
```

---

## 3. Alternative Full-Stack Deployment on Netlify

This repository is also pre-configured for Netlify via `netlify.toml` and `netlify/functions/api.js`:
- **Build command:** `npm run build --workspace=@pharmalink/frontend`
- **Publish directory:** `frontend/dist`
- **Functions directory:** `netlify/functions`
- **Routing:** `/api/*` rewrites to `/.netlify/functions/api/:splat`

### Step-by-Step Netlify Setup
1. Push this repository to GitHub.
2. In [app.netlify.com](https://app.netlify.com), click **Add new site -> Import an existing project** and select your GitHub repository.
3. Configure the same environment variables listed in Section 2 (`NODE_ENV`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `JWT_SECRET`, optional `CLIENT_URL` / `ADMIN_EMAIL` / storage / email / push keys).
4. Click **Deploy site** (or **Trigger deploy -> Clear cache and deploy site** after updating env vars).

> **Note on File Uploads on Serverless Hosts (Vercel / Netlify):** Functions use an ephemeral `/tmp` filesystem. External PDF/Drive links in the Materials Vault persist permanently in Turso. For permanent direct file uploads in production, configure Cloudinary or S3 (`STORAGE_PROVIDER=cloudinary` or `s3`).

---

## 4. Public Deployment & DNS Verification

Verify DNS resolution, TLS/HTTP status, PWA shell assets, and Turso connectivity after deploying:

```bash
# 1. Verify DNS resolution
node -e "require('dns').promises.lookup('bdpharm.vercel.app', { all: true }).then(console.log)"

# 2. Verify frontend HTML, manifest, and service worker return HTTP 200
curl -sSI https://bdpharm.vercel.app/
curl -sSI https://bdpharm.vercel.app/manifest.webmanifest
curl -sSI https://bdpharm.vercel.app/sw.js

# 3. Verify API and remote Turso connection
curl -sS https://bdpharm.vercel.app/api/health
```

Expected `/api/health` response fields:
- `"status": "ok"`
- `"database.connected": true`
- `"database.engine": "turso/libsql"`
- `"database.mode": "turso-remote"`

---

## 5. Docker / Render Deployment

- **Docker Compose:** See `docker-compose.yml` (runs backend on port `5000` and Nginx-served frontend on port `3000`).
- **Render:** See `render.yaml` for the backend web service manifest using `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.

---

## 6. Environment Variables Reference

See [.env.example](.env.example) for the complete list of supported server-side and build-time environment variable keys. Never commit secret values or prefix server secrets with `VITE_`.
