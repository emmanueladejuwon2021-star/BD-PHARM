# BD-Pharm (PharmaLink UNILAG) — Engineering Blueprint

This document is the engineering reference for **BD-Pharm / PharmaLink UNILAG**. It reflects the implemented codebase and serves as the guide for ongoing maintenance, audits, and feature work.

> **Note:** An earlier draft of this file contained only a placeholder string (`Loading full content from local file`). This blueprint restores a complete, accurate engineering reference grounded in the current repository.

---

## 1. Product Summary & Access Boundary

- **Target community:** University of Lagos (UNILAG) Faculty of Pharmacy students (**200L–600L**, including the Pharm. D. programme). The Course Handbook also covers **100L–600L** (151 official courses across 8 course areas).
- **Private community:** Authenticated, admin-verified students only for community feeds, materials, messaging, search, and profiles. Unverified/pending accounts stay on the waiting list screen until approved.
- **Direct Messages:** Supported (`/api/messages` and `MessagesSection.jsx`). Every endpoint enforces participant-only access, mutual block checks, and `privacy.allowDMs`.
- **Anonymous Questions:** Optional `isAnonymous` flag in Community Hub Q&A (`communityHubController.js`). Author identity is masked for regular students while retained server-side for moderation/staff.
- **No paid materials:** All Materials Vault academic resources are free to verified students.
- **No false endorsement claims:** Official PANS / faculty notices carry explicit sender and category attribution.

---

## 2. Architecture & Technology Stack

This repository is an **npm workspaces monorepo** (`node >= 18.0.0`, `npm >= 9.0.0`):

| Workspace | Package | Purpose | Tech Stack |
| --- | --- | --- | --- |
| `frontend/` | `@pharmalink/frontend` | Responsive SPA & PWA client | React 18, Vite 5, Lucide icons, vanilla CSS design tokens (system font stack, light/dark modes) |
| `backend/` | `@pharmalink/backend` | REST API & server logic | Node.js, Express 4, Helmet, CORS, `express-rate-limit`, JWT, `bcryptjs`, Multer, Cloudinary, `web-push`, Resend (via `fetch`) |
| `shared/` | `@pharmalink/shared` | Shared constants, enums, validation | CommonJS utilities consumed by backend and tests |
| `api/index.js` | — | Vercel serverless entrypoint | Wraps `backend/src/app.js` and initializes Turso on cold start |
| `netlify/functions/api.js` | — | Netlify Functions entrypoint | Wraps `backend/src/app.js` via `serverless-http` |

### Database

- **Engine:** Turso / libSQL (`@libsql/client`) replacing the earlier MongoDB proposal.
- **Local / Test:** File-backed SQLite/libSQL (`file:./pharmalink_local.db` or test fixture DB).
- **Production:** Remote Turso database over `libsql://` (`TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`).
- **Schema & Model Layer:**
  - `backend/src/config/schema.js` — creates all tables and indexes idempotently on connection.
  - `backend/src/db/createTursoModel.js` — lightweight model wrapper. Do **not** call Mongoose-only methods (such as `.set()` or `findOneAndDelete()`). Always guard `$in`/`$nin` usage and unique-index race conditions.

### Typography & Offline Resilience

- Zero external font CDN dependencies (no `fonts.googleapis.com` / `fonts.gstatic.com` requests).
- Uses a native system UI font stack in `frontend/index.html` and `frontend/src/styles/index.css` for fast first paint, offline resilience on campus networks, and no third-party font tracking.

---

## 3. Repository Layout

```text
BD-PHARM/
├── api/index.js                 # Vercel serverless API handler
├── netlify/functions/api.js     # Netlify serverless API handler
├── backend/
│   ├── src/
│   │   ├── app.js               # Express app wiring & middleware
│   │   ├── config/              # Env, database, schema, Turso client
│   │   ├── controllers/         # Request handlers
│   │   ├── data/                # Seed/handbook data
│   │   ├── db/                  # createTursoModel.js
│   │   ├── middleware/          # Auth, RBAC, security, upload, errors
│   │   ├── models/              # Turso model definitions
│   │   ├── routes/              # Express route modules
│   │   ├── services/            # Email, storage, push, audit, points, courses
│   │   └── utils/               # Permissions & helpers
│   └── tests/                   # Jest + Supertest integration/unit suites
├── frontend/
│   ├── index.html               # App shell (no external font links)
│   ├── public/                  # manifest.webmanifest, sw.js, icons, images
│   ├── vite.config.js           # Vite build, dev proxy, Vitest config
│   └── src/
│       ├── api/                 # API client modules
│       ├── components/          # UI views, modals, admin panels
│       ├── styles/              # index.css, seasonal.css
│       ├── utils/               # Upload, CSV export, push, seasonal theme
│       ├── setupTests.js        # Vitest + jsdom polyfills & cleanup
│       └── *.test.{js,jsx}      # Vitest + Testing Library test suites
├── shared/
│   └── src/                     # Constants, validation, Node test suite
├── scripts/check-code.js        # Static safeguard checker (syntax, no-undef, ESM-require, api/index.js load)
├── docs/                        # PRD_GUIDE.md, PREREQUISITES.md, screenshots
├── DEPLOYMENT.md                # Turso, Vercel, Netlify, Docker deployment guide
├── AGENTS.md                    # Mandatory agent instructions
└── BLUEPRINT.md                 # This file
```

---

## 4. API Surface (`backend/src/routes/`)

All endpoints are mounted under `/api`:

- `/api/health` — Database & service health check (`healthRoutes.js`)
- `/api/auth` — Register, login, logout, password reset (`authRoutes.js`)
- `/api/verification` — Student ID/proof submission and status (`verificationRoutes.js`)
- `/api/profile` — Profile editing, privacy, follow/block/mute (`profileRoutes.js`)
- `/api/posts` — Feed posts, comments, likes, views, reposts (`postRoutes.js`)
- `/api/bookmarks` — Saved posts (`bookmarkRoutes.js`)
- `/api/materials` — Materials Vault upload, browse, preview, download (`materialRoutes.js`)
- `/api/academic` — 151-course handbook & academic sessions (`academicRoutes.js`)
- `/api/announcements` — Official PANS / faculty notices (`announcementRoutes.js`)
- `/api/messages` — Private 1:1 Direct Messages (`chatRoutes.js`)
- `/api/engagement` — Community Hub (Polls, Ask a Senior, Class Battle, Reviews, Campus Moments) (`engagementRoutes.js`)
- `/api/quiz` & `/api/quests` — Daily Dose Quizzes & Side Quests (`quizRoutes.js`, `questRoutes.js`)
- `/api/gamification` — Points, streaks, badges, leaderboards (`gamificationRoutes.js`)
- `/api/search` — Global search & student directory (`searchRoutes.js`)
- `/api/notifications` & `/api/push` — In-app inbox & Web Push subscriptions (`notificationRoutes.js`, `pushRoutes.js`)
- `/api/reports` — Moderation reporting (`reportRoutes.js`)
- `/api/support` — FAQs, feedback, support tickets (`supportRoutes.js`)
- `/api/analytics` — Platform metrics (`analyticsRoutes.js`)
- `/api/admin` — Staff console: verification queue, moderation, discipline, roles, invites, resets, audit log (`adminRoutes.js`)

---

## 5. Quality Gates & Definition of Done

A feature or fix is complete only when:

1. Frontend, backend, validation, authorization, and persistence work end-to-end with no mock data or fake counters.
2. Access control is enforced on the server (JWT auth, verified status, RBAC, participant/block/privacy checks).
3. UI is compact, responsive (phone to desktop), accessible, and handles loading/empty/success/error states.
4. Automated checks pass:
   - `npm run check` (static AST checks, `no-undef`, ESM-only `require()`, `api/index.js` load)
   - `npm test --workspace=@pharmalink/backend` (Jest + Supertest)
   - `npm test --workspace=@pharmalink/shared` (`node --test`)
   - `npm test --workspace=@pharmalink/frontend` (Vitest + Testing Library + jsdom)
   - `npm run build --workspace=@pharmalink/frontend` (Vite production build)
5. Documentation (`README.md`, `DEPLOYMENT.md`, `.env.example`) accurately reflects the change.

### Status Lifecycle

Use exactly these statuses in `README.md` and issue tracking:

- `Not Started`
- `In Progress`
- `Implemented`
- `Tested`
- `Verified in Production`

---

## 6. Deployment & Verification

- **Primary Production Host:** Vercel (`vercel.json`, `api/index.js`) -> `https://bdpharm.vercel.app`
- **Alternative Serverless Host:** Netlify (`netlify.toml`, `netlify/functions/api.js`)
- **Containerized Hosting:** Docker (`docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`)
- See [DEPLOYMENT.md](DEPLOYMENT.md) for environment variable configuration, database setup, and live verification steps.

---

## 7. Security & Operational Safeguards

- Secrets are never committed; configure via host environment variables (`.env.example` lists all keys).
- Passwords hashed with `bcryptjs`; sessions authenticated with signed JWTs.
- Production startup rejects missing/default `JWT_SECRET`.
- Security headers enforced via Helmet (API) and platform TLS/HSTS.
- Rate limiting applied globally and more strictly on auth endpoints (`express-rate-limit`).
- `scripts/check-code.js` runs in CI to catch undeclared identifiers and ESM-only `require()` crashes (e.g. `web-push`) before serverless deployment.