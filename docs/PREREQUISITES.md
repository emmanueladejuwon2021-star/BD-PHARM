# Prerequisites and Groundwork

This document describes the prerequisites required to run, test, and contribute to **BD-Pharm (PharmaLink UNILAG)**.

## Current Repository State

The full application is implemented as an **npm workspaces monorepo** containing:

- **`frontend/`** (`@pharmalink/frontend`) — React 18 + Vite 5 + Vitest/Testing Library PWA client.
- **`backend/`** (`@pharmalink/backend`) — Express 4 REST API backed by **Turso / libSQL** (`@libsql/client`), tested with Jest + Supertest.
- **`shared/`** (`@pharmalink/shared`) — Shared constants and validation utilities, tested with `node --test`.
- **`api/index.js`** and **`netlify/functions/api.js`** — Serverless entrypoints for Vercel and Netlify.
- **Engineering docs:** `BLUEPRINT.md`, `AGENTS.md`, `.agents/RULES.md`, `DEPLOYMENT.md`, `docs/PRD_GUIDE.md`, and this file.

## Local Development Prerequisites

- **Node.js:** `>= 18.0.0` (CI runs Node 22)
- **npm:** `>= 9.0.0`
- **Database:** Local SQLite/libSQL works automatically with zero setup (`file:./pharmalink_local.db`). For remote staging/production, create a [Turso](https://turso.tech) database and auth token.

## Quick Setup

```bash
# 1. Install all workspace dependencies
npm ci

# 2. Configure environment variables (optional for local dev; required for production)
cp .env.example .env

# 3. Run static safeguard checks
npm run check

# 4. Run all workspace test suites (backend, shared, frontend)
npm test

# 5. Build frontend for production
npm run build
```

## Technology Stack

- **Database:** Turso / libSQL (`@libsql/client`) with automatic idempotent schema creation in `backend/src/config/schema.js` (superseding the initial MongoDB proposal).
- **Backend:** Express.js on Node.js (`backend/src/app.js`).
- **Frontend:** React + Vite with a zero-dependency system font stack (no external Google Fonts requests).
- **File Storage:** Local disk for development; **Cloudinary** or **AWS S3** recommended for persistent production uploads on serverless hosts (`STORAGE_PROVIDER=cloudinary` or `s3`).
- **Email & Push:** Optional **Resend** (`RESEND_API_KEY`) for transactional emails and **Web Push** (`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`) for browser/device notifications.

## Important Constraints

- Inspect existing code before making changes and preserve working features.
- Do not call Mongoose-only methods (`.set()`, `findOneAndDelete()`) on `createTursoModel` models.
- Never commit secrets or `.env` files.
- Follow the Definition of Done and status lifecycle in `BLUEPRINT.md` and keep `README.md` current.
