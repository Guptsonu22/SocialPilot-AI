# SocialPilot AI

**AI-Powered Social Media Content & Publishing Automation Platform**

Built with Next.js App Router, TypeScript, Tailwind CSS, Express.js, PostgreSQL, Prisma ORM, Redis, and BullMQ.

---

## Project Overview

SocialPilot AI is an operational social media content studio and publishing workflow platform designed for multi-workspace brand teams targeting **Facebook** and **Instagram**. It combines business-profile-grounded AI content generation, deterministic factual claim flagging, role-based approval governance, UTC/local content scheduling, and a resilient Redis + BullMQ background worker running a clearly labelled `MockPublishingProvider`.

---

## Screenshots

> Capture or insert screenshots of the live local application after starting the stack (`npm run dev`):
> - **Dashboard Overview**: KPI cards, PostgreSQL job telemetry charts, and recent activity feeds (`/`).
> - **AI Content Studio**: Grounded prompt builder, Demo Mode / Live AI banner, live claim warnings, and Facebook/Instagram previews (`/studio`).
> - **Approval Center**: Pending review queue with claim-acknowledgement gate, rejection feedback, and immutable audit log (`/approvals`).
> - **Content Calendar & Publishing Queue**: Month/Week/Day/List UTC scheduling (`/calendar`) and live BullMQ retry/attempt monitoring (`/queue`).

---

## Core Features

- **Workspace Isolation & RBAC**: Multi-workspace memberships (`ADMIN`, `EDITOR`, `VIEWER`) enforced server-side via `X-Workspace-Id` validation and HttpOnly JWT cookies + `bcrypt` password hashing.
- **Business Profile Grounding & Claim Validation**: Stores brand voice, approved facts, and prohibited claims; runs deterministic claim checks across AI Studio, Post Editor, and Approval Center with explicit human-review confirmation before approval.
- **AI Content Studio**: Provider abstraction supporting Google Gemini (`GEMINI_API_KEY`) and OpenAI (`OPENAI_API_KEY`) with Zod-validated structured JSON output (`caption`, `headline`, `hashtags`, `cta`, `contentRationale`, `suggestedPostingTime`, `factualClaimWarnings`) plus a clearly labelled **Demo Fallback Mode** when API credentials are unset.
- **Post Lifecycle & Content-Hash Integrity**: 10-state lifecycle (`DRAFT` -> `PENDING_APPROVAL` -> `APPROVED` -> `SCHEDULED` -> `QUEUED` -> `PROCESSING` -> `PUBLISHED` / `FAILED` / `CANCELLED` / `REJECTED`). Editing an approved or scheduled post automatically invalidates its SHA-256 `approvedContentHash`, cancels pending schedules, returns status to `DRAFT`, and writes an `APPROVAL_INVALIDATED` audit record.
- **Content Calendar**: Month, Week, Day, and List views storing UTC timestamps in PostgreSQL while rendering in the user's selected local timezone or UTC.
- **Redis + BullMQ Publishing Worker**: Dedicated worker process handling immediate and delayed jobs with unique idempotency keys, `@@unique([postId, platform])` DB constraint, row-level transaction locks, exponential backoff retries, attempt audit logging, and graceful shutdown.
- **Analytics & History**: Real operational metrics from PostgreSQL alongside clearly segregated, explicitly labelled simulated engagement previews.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | Next.js (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React, React Hook Form, Zod, TanStack Query, Recharts, date-fns, Sonner |
| Backend API | Node.js, Express.js, TypeScript, Zod, JWT (`jsonwebtoken`), `bcrypt`, Helmet, CORS, `express-rate-limit`, Pino |
| Database | PostgreSQL, Prisma ORM |
| Queue & Worker | Redis, BullMQ, IORedis |
| AI Providers | Google Gemini REST API, OpenAI Chat Completions API, Labelled Demo Fallback Generator |
| Testing | Vitest, Supertest, React Testing Library, Playwright |
| Containers | Docker, Docker Compose |

---

## Architecture

```mermaid
flowchart LR
    User["Browser (Next.js App Router :3000)"] -->|HttpOnly Cookie + X-Workspace-Id| API["Express REST API (:4000 /api/v1)"]
    API -->|Prisma ORM| PG[("PostgreSQL")]
    API -->|Enqueue / Reschedule / Retry| Redis[("Redis (BullMQ Queue)")]
    API -->|AI_PROVIDER=gemini or openai or demo| AI["AI Provider Abstraction (Gemini / OpenAI / Demo)"]
    Redis -->|Consume publishing-jobs| Worker["Dedicated BullMQ Worker"]
    Worker -->|Verify Approval & Hash + Log Attempts| PG
    Worker -->|Publish Simulation| Mock["MockPublishingProvider"]
```

---

## Approval & Publishing Workflow

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Create / AI Generate
    DRAFT --> PENDING_APPROVAL: Submit for Approval
    PENDING_APPROVAL --> APPROVED: Admin Approve (Claim Review Checked)
    PENDING_APPROVAL --> REJECTED: Admin Reject / Request Changes
    REJECTED --> PENDING_APPROVAL: Edit & Resubmit
    APPROVED --> DRAFT: Edit Content (Invalidates Approval)
    APPROVED --> SCHEDULED: Schedule Future UTC Time
    APPROVED --> QUEUED: Publish Now
    SCHEDULED --> QUEUED: Delayed BullMQ Job Fires
    SCHEDULED --> CANCELLED: Cancel Schedule
    QUEUED --> PROCESSING: Worker Claims Job
    PROCESSING --> PUBLISHED: MockPublishingProvider Success
    PROCESSING --> QUEUED: Transient Failure (Exponential Backoff Retry)
    PROCESSING --> FAILED: Max Attempts Exhausted
    FAILED --> QUEUED: Admin Retry (Re-verifies Approval Hash)
```

---

## Folder Structure

```text
socialpilot-ai/
├── apps/
│   ├── api/                 # Express REST API, auth, RBAC, BullMQ producer, AI provider abstraction
│   ├── web/                 # Next.js App Router dashboard, studio, calendar, queue, analytics
│   └── worker/              # Dedicated BullMQ worker & MockPublishingProvider
├── packages/
│   └── shared/              # Shared TypeScript enums, Zod schemas, state rules, ClaimValidator
├── prisma/
│   ├── schema.prisma        # Relational PostgreSQL schema
│   ├── migrations/          # Prisma SQL migrations
│   └── seed.ts              # Idempotent demo user, workspace, profile, and post seeder
├── docker/
│   ├── api.Dockerfile
│   ├── web.Dockerfile
│   └── worker.Dockerfile
├── e2e/                     # Playwright critical workflow specs
├── docker-compose.yml
├── render.yaml              # Render blueprint for API, Worker, Postgres, Redis
├── .env.example
└── package.json
```

---

## Prerequisites

- **Node.js** >= 20 (tested on Node v24.21.0)
- **npm** >= 10
- **PostgreSQL** >= 16 (or Docker)
- **Redis** >= 6.2 (or Memurai on Windows / Docker)
- **Docker & Docker Compose** (optional, for containerized stack)

---

## Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Key variables:
- `DATABASE_URL`: PostgreSQL connection string (`postgresql://postgres:postgres@127.0.0.1:5433/socialpilot_ai?schema=public`)
- `TEST_DATABASE_URL`: Isolated PostgreSQL database for integration & worker tests
- `REDIS_URL`: Redis connection string (`redis://127.0.0.1:6379`)
- `JWT_SECRET`: Secret key for signing JWTs (use a 32+ character random string in production)
- `COOKIE_SECURE`: Set `true` behind HTTPS in production
- `NEXT_PUBLIC_API_URL`: Browser-accessible URL to API (e.g. `http://localhost:4000/api/v1`)
- `CORS_ORIGIN`: Allowed frontend origin(s)
- `AI_PROVIDER`: `gemini`, `openai`, or `demo`
- `GEMINI_API_KEY` / `OPENAI_API_KEY`: Optional server-side API keys (never exposed to `NEXT_PUBLIC_*`)

---

## Installation & Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Build shared package & generate Prisma client**:
   ```bash
   npm run build:shared
   npm run prisma:generate
   ```
3. **Run database migrations & seed demo data**:
   ```bash
   npm run prisma:migrate
   npm run prisma:seed
   ```
4. **Start all services (API + Worker + Web)**:
   ```bash
   npm run dev
   ```
   Or run each process in its own terminal:
   ```bash
   npm run dev:api      # Express API on http://localhost:4000
   npm run dev:worker   # Dedicated BullMQ worker
   npm run dev:web      # Next.js frontend on http://localhost:3000
   ```

---

## Docker Setup

Run the full containerized stack (PostgreSQL, Redis, API with auto-migration & seed, Worker, and Web):

```bash
docker compose up --build
```

Services:
- Web UI: `http://localhost:3000`
- REST API Health Check: `http://localhost:4000/health`
- OpenAPI Specification: `http://localhost:4000/api/v1/docs`

---

## Demo Login Credentials

Seeded by `prisma/seed.ts` (also available as quick-fill buttons on `/login`):

| Role | Email | Password | Workspace Permissions |
| :--- | :--- | :--- | :--- |
| **ADMIN** | `admin@socialpilot.demo` | `DemoAdmin123!` | Full workspace, profile, approval, scheduling, publishing & user management |
| **EDITOR** | `editor@socialpilot.demo` | `DemoEditor123!` | AI generation, draft CRUD, submit for approval (cannot approve or publish) |
| **VIEWER** | `viewer@socialpilot.demo` | `DemoViewer123!` | Read-only access to dashboard, posts, calendar, queue, history & analytics |

---

## Running Tests

Ensure `TEST_DATABASE_URL` points to a migrated PostgreSQL test database (`npx prisma db push --schema=prisma/schema.prisma`) and Redis is running:

```bash
# Typecheck all workspaces
npm run typecheck

# Run unit, API Supertest integration, Worker, and React Testing Library suites
npm test

# Run Playwright end-to-end tests (with web, api, and worker running)
npm run test:e2e
```

---

## API Documentation

All endpoints are mounted under `/api/v1` (OpenAPI 3.0 JSON served at `GET /api/v1/docs`):

- **Health**: `GET /health`, `GET /api/v1/health`
- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- **Workspaces**: `GET /workspaces`, `POST /workspaces`, `PATCH /workspaces/current`, `GET /workspaces/current/members`, `POST /workspaces/current/members`, `PATCH /workspaces/current/members/:memberId`, `DELETE /workspaces/current/members/:memberId`
- **Business Profiles**: `GET /business-profiles`, `POST /business-profiles`, `GET /business-profiles/:id`, `PATCH /business-profiles/:id`, `DELETE /business-profiles/:id`
- **AI Studio**: `GET /ai/status`, `POST /ai/generate`, `POST /ai/regenerate`, `GET /ai/history`
- **Posts**: `GET /posts`, `POST /posts`, `GET /posts/:id`, `PATCH /posts/:id`, `DELETE /posts/:id`, `POST /posts/:id/duplicate`, `POST /posts/:id/submit-approval`, `POST /posts/:id/reopen-draft`
- **Approvals**: `GET /approvals`, `POST /posts/:id/approve`, `POST /posts/:id/reject`
- **Scheduling & Publishing**: `POST /posts/:id/schedule`, `POST /posts/:id/publish-now`, `POST /posts/:id/cancel-schedule`, `GET /publishing/jobs`, `GET /publishing/jobs/:id`, `POST /publishing/jobs/:id/retry`, `POST /publishing/jobs/:id/cancel`, `GET /publishing/history`
- **Analytics & Notifications**: `GET /analytics/overview`, `GET /analytics/publishing`, `GET /analytics/platforms`, `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`

---

## AI Provider Configuration

Set `AI_PROVIDER=gemini` (with `GEMINI_API_KEY`) or `AI_PROVIDER=openai` (with `OPENAI_API_KEY`) in `.env` on the API server.
- All outputs are parsed against `aiStructuredOutputSchema` (Zod) and passed through `validateContentClaims` against the Business Profile's `approvedFacts` and `prohibitedClaims`.
- If the configured provider's API key is empty or `AI_PROVIDER=demo`, the backend automatically selects `DemoAIProvider`, marks `isDemoMode: true`, and displays a prominent **Demo Mode** notice in AI Content Studio and the Dashboard.

---

## Mock Publishing Explanation

`apps/worker/src/providers/publishing-provider.ts` implements the `PublishingProvider` interface with `MockPublishingProvider`:
- Simulates realistic network latency (`MOCK_PUBLISH_MIN_LATENCY_MS` to `MOCK_PUBLISH_MAX_LATENCY_MS`).
- Generates mock external IDs (`mock_fb_*` / `mock_ig_*`) and records every execution attempt in `PublishingAttempt`.
- Supports deterministic failure testing via `simulateFailure`, `[SIMULATE_FAILURE]`, `[SIMULATE_TRANSIENT_FAIL_ONCE]`, or `MOCK_PUBLISH_FORCE_FAIL=true`.
- Clearly labelled across Queue, History, Dashboard, and Analytics as a **simulation**: no live Facebook or Instagram API calls are made.

---

## Production Deployment Architecture

Deploy each service independently (deploying the Next.js frontend to Vercel does **not** run the Express API or BullMQ worker):

1. **Managed PostgreSQL** (e.g., Neon, Supabase, RDS, or Render PostgreSQL): apply migrations with `npx prisma migrate deploy --schema=prisma/schema.prisma`.
2. **Managed Redis** (e.g., Upstash Redis with TLS or Render Key Value): provide `REDIS_URL` to both API and Worker.
3. **Express API (`apps/api`)**: deploy as a Node Web Service on Render (see `render.yaml`) or Railway/Fly.io with health check `/health`, `COOKIE_SECURE=true`, and `CORS_ORIGIN` matching your Vercel domain.
4. **Background Worker (`apps/worker`)**: deploy as a dedicated **Render Background Worker** (`node apps/worker/dist/index.js`) sharing the same `DATABASE_URL` and `REDIS_URL`.
5. **Next.js Frontend (`apps/web`)**: deploy to **Vercel** using `apps/web/vercel.json`, setting `NEXT_PUBLIC_API_URL` to your deployed API `/api/v1` URL.

---

## Known Limitations

- **Mock Social Publishing**: Facebook and Instagram integrations currently run through `MockPublishingProvider` rather than live Meta Graph OAuth tokens; real tokens can be wired by implementing the `PublishingProvider` interface.
- **Simulated Engagement Metrics**: Reach and engagement numbers on Analytics/Dashboard charts are illustrative placeholders tied to mock publications because no live Meta Insights API is connected.
- **Automated Claim Checking**: Regex and profile-corpus matching flags common unverified statistics, prices, guarantees, awards, and prohibited terms, but cannot guarantee factual accuracy and requires explicit human confirmation before approval.
