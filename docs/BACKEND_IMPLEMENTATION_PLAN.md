# Easy HiCare — Backend Implementation Plan

**Version:** 1.0 — Proposed
**Date:** 2026-11-01
**Scope:** `apps/api`, `packages/db`, `packages/shared-types`, `packages/api-client`, and the frontend cutover needed to consume them.
**Owner:** Engineer C (backend, database, contracts), with Engineers A and B for portal wiring.
**Companion documents:** `docs/FRONTEND_BACKEND_ANALYSIS_REPORT.md`, `docs/REPORT_PART_2_UI_INVENTORY.md`, `Pest_Fast_Schema.docx`, `AGENTS.md`, `rules.md`.

---

## 0. TL;DR

| Question | Answer |
|---|---|
| Does a backend exist today? | **No.** `apps/api` contains only `AGENTS.md`. `packages/db` contains only `README.md`. There are no API, database, Redis, or Socket.IO dependencies installed. |
| What is running today? | A Vite middleware at `/api/state` that reads and writes a single JSON file, `.pest-free-live-state.json`. |
| Is the frontend complete? | Visually yes. Functionally, the customer and worker portals share the JSON file; the agency and admin portals are mostly `useState` mock data. |
| Will building `apps/api` alone make every button work? | **No.** Several portal buttons only show toasts or mutate local state. They need frontend wiring by their owners. See §2.4 and §13. |
| What is the biggest risk? | Client-side PII leakage, client-authoritative OTP/PIN/pricing, and a status-enum contract conflict between code and documentation. |
| What does this plan deliver? | 27 tables, ~110 route handlers, 11 Socket.IO events, 8 background jobs, server-authoritative booking/privacy/payment rules, and a phased cutover. |
| How long? | **41 engineer-days base**, ~50 with a 20% buffer, for one backend engineer. Demo-ready after Phase 3 (~20 ED); production-ready after Phase 7. |
| What must be decided before coding? | Framework flavour, payment gateway, KYC provider, messaging provider, multi-agency scope, and permission to rewire frontend mock buttons. See §15. |

**Recommended path:** Phase 0 → Phase 3 for a demoable, secure end-to-end flow without money; then Phase 4 → Phase 7 for payments, realtime, admin kernel, and cutover.

---

## 1. How This Plan Was Produced

This plan is based on a read-only inspection of:

- All four applications in `apps/` and their Vite configs, stores, pages, and modals.
- All shared packages in `packages/`.
- `dev.mjs`, `turbo.json`, both lockfiles, and the mock state file.
- `AGENTS.md`, `rules.md`, `.ai/*`, `docs/*`, `docs/shared/*`, `AUDIT.md`, and the two `.docx` specifications (`Pest_Fast_Schema.docx`, `Easy HiCare — Frontend & Backend Master Analysis (1).docx`).
- Git history and branches (`backend`, `origin/backend`, `origin/ajithchandra`). No backend implementation exists on any branch.

Where documentation and code disagree, **the code is treated as the current reality and the documentation as intent**. The plan resolves conflicts explicitly in §4 and §15 rather than silently choosing one.

---

## 2. Current-State Analysis

### 2.1 What exists

| Area | Files / evidence | State |
|---|---|---|
| Customer portal | `apps/customer-app/src/` | Complete UI. Booking, tracking, review, PIN reveal, UPI QR, history, warranty modal. Uses Zustand + `/api/state` polling. |
| Worker portal | `apps/worker-app/src/` | Complete UI. Job dispatch, OTP keypad, 6-step checklist, photo proof, PIN entry, QR, earnings. Uses a near-duplicate Zustand store. |
| Agency portal | `apps/agency-dashboard/src/` | Complete UI. Radar, approvals, KYC dossier, fleet, clients, stock, services editor, analytics. Bookings/KYC/settings are local `useState`. Only **services** are written to `/api/state`. |
| Admin portal | `apps/admin-dashboard/src/` | Complete UI. Telemetry, KYC, disputes, financials, services audit, config/PII/socket/PostGIS modals. Almost everything is local `useState`; it **reads** services from `/api/state`. |
| API service | `apps/api/` | **Empty** except `AGENTS.md`. No `package.json`, no source, no tests. |
| Database package | `packages/db/` | **Empty** except `README.md`. No schema, no migrations, no seed. |
| Shared contracts | `packages/shared-types/` | Exports two mock arrays in `index.js`; also contains orphaned TypeScript files (`booking.ts`, `agency.ts`, `customer.ts`, `worker.ts`, `mock.ts`, `index.ts`) that violate the zero-TypeScript rule. |
| API client | `packages/api-client/index.js` | Three functions (`fetchLiveState`, `pushLiveState`, `resetLiveState`). `pushLiveState` calls `res.json()` on an HTTP 204 response and always returns `null`. The stores bypass it by calling `fetch` directly. |
| Shared domain logic | `packages/shared-utils/` | Pricing, multi-service pricing, quote recommendation, dispatch scoring, booking state machine, formatters, safety Q&A, CSV export. Reusable by the backend, but the state machine has demo assumptions. |
| Shared config | `packages/shared-config/` | Pest catalog, property sizes, plans, slots, chemical sheets, theme tokens, mock candidate workers. Good seed source. |
| Dev orchestration | `dev.mjs` | Starts **one** Vite server (customer-app) on a dynamic port and mounts all four portals through aliases. No API process, no Redis, no database. |
| Tests | `apps/customer-app/src/lib/api/__tests__/api.test.js` | 28 Vitest tests covering pricing, ranking, state transitions, recommendations, and safety answers. `package.json` has no `"test"` script, so the documented command fails. |
| Build | `turbo.json` | Already uses Turbo 2 `"tasks"` (the old audit finding about `"pipeline"` is stale). |

### 2.2 How the mock "backend" works

Implemented twice, as a Vite `configureServer` middleware:

- `apps/customer-app/vite.config.js:13-105`
- `apps/worker-app/vite.config.js:13-100`

| Endpoint | Behaviour |
|---|---|
| `GET /api/state` | Reads `.pest-free-live-state.json` from the repo root, or returns `{}`. |
| `POST /api/state` | Shallow-merges the payload, keeps "sticky" booleans (`workCompletedByWorker`, `customerReview`, `pinVerifiedByWorker`, `paymentQrGenerated`, `customerPaid`), blocks status regression using a rank table, writes a temp file, then atomically renames it. Returns **204 No Content**. |
| `POST /api/state/reset` | Deletes the JSON file. |
| `POST /api/ai/quote` | Returns a hardcoded plan recommendation. |
| `POST /api/ai/safety` | Returns a static "refer to the physical CSDS booklet" message. |

The current file (`.pest-free-live-state.json`) proves the privacy problem: it contains the full customer address, `startOtp: "4058"`, `completionPin: "1666"`, `contactUnlocked: true`, and a real-looking worker phone number in plaintext. Any browser on the network can read it.

### 2.3 What the frontends actually depend on

| Frontend contract | Reality |
|---|---|
| Booking status | `BOOKING_PLACED → AGENCY_APPROVED → TECHNICIAN_ACCEPTED → ON_THE_WAY → ARRIVED → IN_PROGRESS → COMPLETED`, plus `CANCELLED`. Used by both stores, `LIFECYCLE_STAGES`, tests, and the mock rank table. |
| Booking payload | `id`, `status`, `pestType`, `pestTypes[]`, `pestLabel`, `chemicalUsed`, `propertySize`, `sizeLabel`, `plan`, `planLabel`, `warrantyDays`, `dispatchMode`, `address`, `note`, `slot`, `day`, `coords{lat,lng}`, `price`/`pricing`, `createdAt`, `rating`, `reviewComment`. |
| Live flags | `contactUnlocked`, `incomingJob`, `startOtp`, `completionPin`, `workCompletedByWorker`, `pinVerifiedByWorker`, `paymentQrGenerated`, `customerPaid`, `customerReview`, `etaSeconds`, `liveCustomerLocation`, `workerPosition`, `assignedWorker`. |
| Polling | Both stores call `/api/state` every 3 seconds (`CustomerView.jsx:93`, `worker-app/src/App.jsx:129-133`). |
| Agency services | `Dashboard.jsx:27-62` reads and writes `agencyServices` via `/api/state`. This is the only real cross-port agency mutation. |
| Admin services | `AdminServicesAuditTab.jsx` polls `/api/state` every 4 seconds. |

### 2.4 Backend-relevant findings (ordered by severity)

| # | Finding | Evidence | Impact |
|---|---|---|---|
| F1 | **PII is broadcast in plaintext to the worker client before release.** The customer store writes full address/phone and the worker fetches the same object; masking is a JSX ternary. | `apps/customer-app/src/lib/api/store.js:213-249`, `apps/worker-app/src/lib/api/store.js:114-143`, `.pest-free-live-state.json` | Anyone with DevTools can read the customer's real phone and address before arrival. This breaks the product's core privacy promise. |
| F2 | **OTP and PIN are client-generated, fixed, and stored in plaintext.** `startOtp = '4058'`, `completionPin = '1666'`, `Math.random()` IDs. | Both stores; `.pest-free-live-state.json:87-88` | No real doorstep security. A crafted request can complete a job. |
| F3 | **Transitions are not authoritative.** `safeTransition()` catches `InvalidTransitionError` and returns the booking unchanged; many actions pass a raw status string that simply overwrites the status. | `apps/customer-app/src/lib/api/store.js:16-26`, `apps/worker-app/src/lib/api/store.js:15-25,292-342` | Illegal transitions can happen, and the state machine's tests give false confidence. |
| F4 | **Pricing is client-authoritative.** `placeBooking` sends the computed price. The server (file middleware) accepts it. | `store.js:199-233`; `vite.config.js:44-78` | Price tampering, stale agency rates, and GST errors. Also, `placeBooking` does not pass `agencyServices` to `calculateMultiServicePrice`, so agency-edited prices do not affect the booking total. |
| F5 | **The review gate exists only in JSX.** The worker can complete without a review in the real request path. | `TrackSection.jsx:578+`, `worker-app/ActiveJobWorkspaceSection.jsx` | The mandatory-review business rule is bypassable. |
| F6 | **Agency approval, release, KYC, stock, settings, disputes, and financials are not wired at all.** | `agency-dashboard/src/pages/Dashboard.jsx:90-95,232-262`; `admin-dashboard/src/App.jsx:43-131` | A backend alone will not make these buttons work. Frontend work is required. |
| F7 | **Admin "Maintenance Mode" and all kill switches are local state.** | `AdminModals.jsx:5-11,59-64` | The toggle affects nothing, including customer bookings. |
| F8 | **Admin PII vault contains plaintext Aadhaar numbers and exposes them in the browser.** | `AdminModals.jsx:385-432` | Must never ship. Real design: masked by default, step-up reveal, audited. |
| F9 | **Agency KYC mock data contains PAN numbers and document-like values.** | `Dashboard.jsx:98-148` | Even as demo data, this trains the wrong data model. The API must store provider tokens/status only. |
| F10 | **Single-booking state.** The JSON file holds one `booking` object. | `.pest-free-live-state.json` | A second customer overwrites the first. The backend must be multi-booking from day one. |
| F11 | **Status enum conflict.** `packages/shared-types/booking.ts` and `docs/backend-schema.md` use `pending_owner_approval`, `approved`, `worker_assigned_masked`, `contact_released`; the running code uses `BOOKING_PLACED`…`CANCELLED`. | Compare `booking.ts:4-11` with `shared-utils/booking.js:92-299` | A backend built from the docs would reject every frontend request. |
| F12 | **Documentation stack conflict.** `docs/TRD.md` and `apps/api/AGENTS.md` say NestJS + TypeScript. The root `AGENTS.md` and `rules.md` forbid TypeScript. | `docs/TRD.md:9`, `apps/api/AGENTS.md:8`, `AGENTS.md` hard rule 2 | Must be resolved before scaffolding. |
| F13 | **`pushLiveState` is broken** (JSON parse on 204). | `packages/api-client/index.js:32` | Any future client that uses it fails silently. |
| F14 | **The dev server hosts all portals on one origin.** | `dev.mjs:76-103`, `customer-app/src/App.jsx:17-27` | Convenient for development, but production admin must be isolated on its own origin. Role separation cannot rely on the URL path. |
| F15 | **Demo shortcuts are wired into production-looking UI**: auto-fill OTP/PIN, "Simulate Customer Review", "Skip Timer", "Grant Agency Clearance (Simulate Step 1)". | `worker-app/ActiveJobWorkspaceSection.jsx`, `WorkerOverviewSection.jsx` | These must become dev-only, or the backend's real rules will make the demo unusable. |

**Stale audit findings (do not re-fix):**

- `turbo.json` already uses `"tasks"`; the build-pipeline error in the October audit is resolved.
- The 28 tests pass with `npx vitest run`; only the `"test"` script is missing.
- `dev.mjs` already runs single-port mode; multi-port is gone.

### 2.5 Documentation contradictions to resolve

| Topic | Docs say | Code says | Resolution in this plan |
|---|---|---|---|
| Booking statuses | `pending_owner_approval` … `contact_released` | `BOOKING_PLACED` … `CANCELLED` | **Adopt the code enum** as canonical and update the docs/contracts (§4.2). |
| Backend language | NestJS + TypeScript | Pure JavaScript monorepo; root rule forbids TypeScript | **NestJS in pure JavaScript** (Babel decorators), or Fastify as fallback (§4.1). |
| Mobile | React Native / Expo | React 19 web SPAs | Out of backend scope. Backend must expose a mobile-friendly bearer-token API. |
| Multi-agency | `zone_agency_retention_plan.md` describes 4 Hyderabad zones and multi-agency competition | `projectbrief.md` says single-agency / managed partner network | **Single-agency for now**; schema keeps `agency_id` so multi-agency is an additive change. Explicit decision required (§15). |
| Product name | "Pest Free" in legacy docs | "Easy HiCare" in UI | Use "Easy HiCare" in new code; do not mass-rename legacy docs. |
| Ports | 3000 / 5174 / 5175 / 5176 | One dynamic port (default 3000) | API runs on **:4000**; frontends proxy `/api/v1`. |

---

## 3. Backend Scope — Functional Inventory

The backend must cover **every server-side effect implied by the four portals**, not just the happy path. The table below is the scope of record.

| # | Module | What it owns | Primary UI source | Phase |
|---|---|---|---|---|
| M1 | Identity & sessions | 4 role spaces, OTP login, passwords, JWT/refresh, devices, lockout | Login screens, profile modals | 1 |
| M2 | Customer profile | Name, phone, addresses, saved pins, deletion request | Profile modal, booking address chips | 1 / 2 |
| M3 | Agency profile & settings | Agency record, GSTIN, license, hub location, notification settings | Agency settings, admin hubs | 1 / 6 |
| M4 | Technician profile & onboarding | Application, KYC status, license, duty state, payout account | Agency KYC queue, fleet roster | 1 |
| M5 | KYC | Provider-hosted verification, webhook, status only, no raw documents | Agency KYC dossier, admin agency KYC | 1 / 6 |
| M6 | Catalog & pricing | Services, offers, warranties, server-side price calculation, availability | Agency services editor, customer booking, admin rates audit | 2 |
| M7 | Bookings | Create, read, list, cancel, history, timeline, multi-booking | Customer booking/track/history, agency queue | 2 |
| M8 | Dispatch | PostGIS nearest-worker search, ranking, assignment, reassignment | Agency "Assign Tech", worker dispatch | 3 |
| M9 | Privacy gate | Two-step contact release, role projections, proxy contact | Agency release, worker masked view | 3 |
| M10 | Field execution | Accept/decline, arrive with geofence, start OTP, 6-step safety, photo proof | Worker workspace | 3 |
| M11 | Review gate & completion | Work-completed sub-state, mandatory review, completion PIN, warranty | Customer track, worker PIN pad | 3 |
| M12 | Payments | UPI intent/QR, webhook, cash, receipts, refunds | Customer QR modal, worker soundbox | 4 |
| M13 | Earnings & payouts | Worker ledger, instant IMPS payout, settlement batches | Worker earnings, admin financials | 4 |
| M14 | Notifications | WhatsApp, SMS, email, push, outbox, retries | Owner reminders, arrival notices | 5 |
| M15 | Realtime | Socket.IO tracking, dispatch, status, SOS, admin stream | Radar maps, live status | 5 |
| M16 | Admin kernel | Telemetry, kill switches, cache flush, PostGIS tool, stream inspector | Admin overview and modals | 6 |
| M17 | Compliance & audit | Audit log, PII reveal workflow, retention, deletion, KYC access logs | PII vault, compliance export | 6 |
| M18 | Disputes | Escalations, resolution actions, SLA metrics | Admin disputes | 6 |
| M19 | Analytics & exports | Agency KPIs, worker activity, GMV, CSV/PDF exports | Agency dashboard, admin financials | 6 |
| M20 | AI assistance | Grounded quote recommendation and chemical safety Q&A | Smart quote, worker safety assistant | 2 / 3 (thin) |
| M21 | Platform ops | Health, readiness, metrics, migrations, seed, OpenAPI | Engineers | 0/6 |

**Explicitly deferred (no current UI):**

- Customer agency discovery/ranking (`docs/workflow.md` describes it; no screen exists).
- Multi-agency zone routing and capacity overflow (`zone_agency_retention_plan.md`).
- Native mobile shells, paid route optimization, telephony beyond WhatsApp/direct URI.

---

## 4. Architecture & Key Decisions

### 4.1 Target architecture

```mermaid
flowchart LR
  subgraph Clients
    C[Customer portal]
    W[Worker portal]
    A[Agency portal]
    X[Admin portal]
  end

  C & W & A & X -->|HTTPS /api/v1| API[NestJS API :4000]
  C & W & A & X <-->|Socket.IO| RT[Realtime gateways]

  API --> PG[(PostgreSQL 16 + PostGIS 3.4)]
  API --> RD[(Redis 7)]
  RT --> RD
  API --> Q[BullMQ workers]
  Q --> RD
  Q --> EXT[UPI / KYC / WhatsApp / SMS / Email]
  API --> OBJ[(S3-compatible object storage)]
  API --> KMS[KMS / AES-256-GCM envelope keys]
```

**Rules**

1. All four portals talk only to `apps/api`. No direct database access from a portal.
2. `packages/shared-types` is the single source of request/response shapes and enums.
3. The API is authoritative for pricing, status, OTP/PIN, privacy, payments, and payouts.
4. The mock `/api/state` remains during development until Phase 7, behind a feature flag, so the UI never breaks mid-migration.
5. Production admin is deployed on a separate origin, with a separate token audience.

### 4.2 ADR-01 — Canonical booking status enum

**Decision:** Adopt the running code enum as canonical.

```text
BOOKING_PLACED → AGENCY_APPROVED → TECHNICIAN_ACCEPTED → ON_THE_WAY
→ ARRIVED → IN_PROGRESS → COMPLETED
Any of the first three → CANCELLED
```

**Why:** All four portals, the tests, the mock rank table, and `LIFECYCLE_STAGES` already use it. The `shared-types/booking.ts` enum is unused and stale.

**Consequences:**

- Update `packages/shared-types` to JavaScript exports of the enum and schemas.
- Update `docs/backend-schema.md`, `docs/workflow.md`, and `docs/TRD.md` to the canonical names.
- Add a contract test that compares the JS enum, the PostgreSQL enum, and the API's accepted strings.

### 4.3 ADR-02 — Model the review gate without a ninth status

The UI flow is:

```text
IN_PROGRESS → worker marks work complete → review unlocks → customer reviews
→ completion PIN unlocks → worker enters PIN → COMPLETED
```

The existing 8-status machine has `COMPLETE_TREATMENT: IN_PROGRESS → COMPLETED`, which skips the review and PIN.

**Decision:** Keep 8 statuses and add explicit sub-state timestamps on `bookings`:

- `work_completed_at`
- `review_submitted_at`
- `completion_pin_verified_at`

The booking remains `IN_PROGRESS` between "work complete" and "PIN verified". The UI's `workCompletedByWorker` becomes a derived boolean (`work_completed_at != null`), which is backward compatible.

**Why:** No enum migration, no UI status remapping, and the review gate becomes a server guard instead of a status.

### 4.4 ADR-03 — Server-authoritative pricing

**Decision:** The client may display a quote, but `POST /bookings` ignores any client-supplied price. The server:

1. Loads the agency's active `service_catalog` rows.
2. Recomputes using `calculateMultiServicePrice()` from `@pest-free/shared-utils` (same tested function the frontend uses), passing the DB catalog as `customServices`.
3. Reads plan multipliers/warranty days and property-size multipliers from `@pest-free/shared-config`.
4. Snapshots the breakdown into `bookings` and `booking_items`.
5. Rejects bookings when the client total differs from the server total by more than ₹1 (audit-logged as `PRICE_TAMPER_ATTEMPT`), or simply ignores the client value.

**Why:** Prevents tampering and fixes the current bug where agency-edited prices do not affect `placeBooking`.

### 4.5 ADR-04 — Role-based response projection

**Decision:** There is no "booking DTO" with optional fields that a client may ignore. Each route selects a projection:

- `CustomerBookingView`
- `TechnicianBookingView` (masked or released)
- `AgencyBookingView`
- `AdminBookingView`

Projection is applied in one serializer module and covered by negative tests. Raw PII never leaves PostgreSQL for an unauthorized role, not even in a field the UI hides.

### 4.6 ADR-05 — Framework and language

**Decision:** **NestJS 11 in pure JavaScript** (`.js` + JSDoc + Zod), compiled with Babel decorators.

**Why:** The repository docs and ownership model already name NestJS; its guards, interceptors, pipes, and gateways map directly to RBAC, audit, validation, and realtime needs.

**Tradeoff:** NestJS normally assumes TypeScript. Running it in JS requires a small Babel config and discipline with DTOs. If that is unacceptable, the fallback is **Fastify + plain JS modules** with the same module boundaries and contracts. This is a blocking decision (§15, D1) because it changes every file.

**Hard constraint:** No `.ts`, `.tsx`, or `tsconfig.json` anywhere. `apps/api/AGENTS.md` must be corrected from "NestJS/TypeScript" to "NestJS/JavaScript".

### 4.7 ADR-06 — Database access

**Decision:** `pg` (node-postgres) + SQL migrations in `packages/db/migrations`, with a small JS migration runner. No ORM.

**Why:**

- PostGIS queries (`ST_DWithin`, `ST_Distance`, GiST) are first-class SQL.
- Pure JS, no generated TypeScript.
- Migrations are reviewable and C-owned.
- Transactions and `SELECT … FOR UPDATE` are explicit for state transitions and idempotency.

**Tradeoff:** More handwritten SQL. Mitigated by repository modules per table and integration tests against a real PostGIS container.

### 4.8 ADR-07 — Idempotency and concurrency

**Decision:**

- Every mutating command that can be retried requires `Idempotency-Key`.
- `idempotency_keys` stores `(scope, key, request_hash, response_status, response_body, expires_at)` with a unique constraint.
- Booking transitions run in a transaction with `SELECT … FOR UPDATE` on the booking row.
- Assignment uses a conditional `UPDATE … WHERE status = 'BOOKING_PLACED' AND technician_id IS NULL RETURNING *` to prevent double assignment.
- `booking_contact_releases(booking_id)` is unique.
- `reviews(booking_id)` is unique.
- Payment capture is idempotent by `gateway_payment_id`.

### 4.9 ADR-08 — Single-agency now, multi-agency-ready schema

`projectbrief.md` scopes the product to a single agency / managed partner network. The schema still carries `agency_id` on agencies, technicians, services, bookings, and settlements. Zone routing is **not** implemented. If the Hyderabad multi-agency plan is approved, it becomes an additive phase (zones table, agency-zone binding, discovery ranking, capacity overflow) rather than a rewrite.

---

## 5. Data Model

### 5.1 Table inventory (27)

**Core identity**

| Table | Purpose | Key constraints |
|---|---|---|
| `users` | Central identity for all four roles | `phone` unique; `email` unique when present; `role`, `status` |
| `auth_sessions` | Refresh-token sessions | `refresh_hash` unique; `revoked_at`; `expires_at`; device metadata |
| `otp_challenges` | Login OTP challenges | `(phone, purpose)` index; `code_hash`; `attempts`; `expires_at`; `consumed_at` |
| `customer_profiles` | Customer profile | `user_id` unique |
| `customer_addresses` | Saved addresses and pins | `customer_id` index |
| `agency_profiles` | Agency/hub | `user_id` unique; `gstin` unique; `hub_location geography(Point,4326)` GiST |
| `technician_profiles` | Field technician | `user_id` unique; `agency_id`; `license_code`; `kyc_status`; `is_on_duty`; `last_known_location` GiST |
| `kyc_records` | Provider verification tokens | `(subject_type, subject_id, provider)` unique; **no document numbers** |

**Catalog and compliance**

| Table | Purpose | Key constraints |
|---|---|---|
| `service_catalog` | Agency-editable services | `(agency_id, code)` unique; base price, warranty, offer, chemical, active |
| `agency_chemical_inventory` | Batch stock | `(agency_id, chemical_code, batch_number)` unique; expiry, quantity |
| `chemical_data_sheets` | CIB&RC reference sheets | `code` unique; seeded from `@pest-free/shared-config` |

**Booking engine**

| Table | Purpose | Key constraints |
|---|---|---|
| `bookings` | Central state machine | `booking_reference` unique; status enum; price snapshot; OTP/PIN hashes + ciphertext; timestamps |
| `booking_items` | Multi-service breakdown | `booking_id` index |
| `booking_events` | Append-only timeline | `(booking_id, created_at)` index |
| `booking_contact_releases` | Two-step privacy gate | `booking_id` unique; actor, IP, UA, encrypted snapshot |
| `chemical_treatment_records` | 6-step checklist + photo | `booking_id` unique; chemical batch FK; dosage; photo key |
| `reviews` | Mandatory review gate | `booking_id` unique; rating 1-5 |

**Money**

| Table | Purpose | Key constraints |
|---|---|---|
| `payments` | UPI/cash transactions | `gateway_payment_id` unique; status; split snapshot |
| `worker_earnings` | Per-booking ledger | `booking_id` unique; accrued/available/paid |
| `worker_payouts` | Instant IMPS payouts | provider ref unique; status; UTR |
| `agency_settlements` | Weekly batches | `(agency_id, period_start, period_end)` unique; UTR |

**Platform**

| Table | Purpose | Key constraints |
|---|---|---|
| `technician_gps_telemetry` | Time-series GPS | `(technician_id, recorded_at desc)`; BRIN on `recorded_at`; 30-day retention |
| `notifications_log` | Outbox + delivery log | `dedupe_key` unique; channel; status; attempts |
| `disputes` | Warranty/SLA escalations | `booking_id` index; status; resolution |
| `system_config` | Kill switches and tunables | `key` unique; JSONB value; `is_public` |
| `system_audit_logs` | Security and transition audit | `(entity_name, entity_id)`; `(created_at desc)`; JSONB before/after |
| `idempotency_keys` | Retry safety | `(scope, key)` unique; `expires_at` |

### 5.2 Core booking columns

```text
bookings
  id                     uuid pk
  booking_reference      varchar(20) unique          -- EHC-2026-00001
  customer_id            uuid fk
  agency_id              uuid fk
  technician_id          uuid fk null
  status                 booking_status
  plan_code              varchar(20)                  -- standard | barrier | shield
  property_size_code     varchar(20)
  dispatch_mode          varchar(20)                  -- treat_on_arrival | inspection
  subtotal_amount        numeric(10,2)
  bundle_discount_amount numeric(10,2)
  offer_discount_amount  numeric(10,2)
  gst_amount             numeric(10,2)
  total_amount           numeric(10,2)
  pricing_snapshot       jsonb
  service_address_enc    bytea                        -- AES-256-GCM
  service_pincode        varchar(10)
  service_coordinates    geography(Point,4326)
  scheduled_slot_start   timestamptz
  scheduled_slot_end     timestamptz
  start_otp_hash         text
  start_otp_enc          bytea                        -- reveal to customer at ARRIVED
  start_otp_expires_at   timestamptz
  start_otp_attempts     int default 0
  completion_pin_hash    text
  completion_pin_enc     bytea                        -- reveal after review
  completion_pin_expires_at timestamptz
  completion_pin_attempts   int default 0
  work_completed_at      timestamptz
  review_submitted_at    timestamptz
  completion_pin_verified_at timestamptz
  payment_status         payment_status
  warranty_expires_at    timestamptz
  warranty_certificate_no varchar(30)
  cancelled_at           timestamptz
  cancellation_reason    text
  created_at             timestamptz
  updated_at             timestamptz
```

**Why both hash and ciphertext for OTP/PIN?** The customer must be able to read the code on screen, so a one-way hash alone cannot work. Store a hash for constant-time verification plus an AES-256-GCM ciphertext for authorized reveal. Never log or serialize the ciphertext.

### 5.3 Corrections to `Pest_Fast_Schema.docx`

The `.docx` is a good starting point, but these must change before implementation:

1. **`arrival_otp` / `completion_pin` are plaintext.** Replace with hash + encrypted value + expiry + attempts.
2. **`booking_contact_releases` duplicates raw phone/address in plaintext.** Store encrypted snapshots or store only the release event and read encrypted PII from the booking/customer record.
3. **`chemical_treatment_records` has 4 booleans; the UI has 6 steps.** Store `safety_steps jsonb` (6 entries with id/label/completed) plus `after_photo_key`.
4. **`bookings` lacks** `plan_code`, `dispatch_mode`, `pricing_snapshot`, `work_completed_at`, `review_submitted_at`, `completion_pin_verified_at`, `warranty_expires_at`, `payment_status`, cancellation fields.
5. **`service_catalog` lacks** offer fields (`has_active_offer`, `offer_label`, `offer_discount_percent`), `chemical_used`, `tagline`, `image_key`, `active`.
6. **`reviews` must be insertable while the booking is still `IN_PROGRESS`** (after `work_completed_at`), not only after `COMPLETED`.
7. **`system_audit_logs.entity_id` should be `text`**, because some audited entities are codes, not UUIDs.
8. **Missing tables:** `kyc_records`, `notifications_log`, `worker_earnings`, `worker_payouts`, `agency_settlements`, `disputes`, `system_config`, `idempotency_keys`, `booking_events`, `auth_sessions`, `otp_challenges`, `customer_addresses`, `chemical_data_sheets`.
9. **`users.phone` global uniqueness** means one phone cannot be both customer and worker. Confirm this is intended; otherwise use `(role, phone)`.
10. **Telemetry should be partitioned or retention-managed.** BRIN + 30-day retention is enough for MVP.

### 5.4 Indexes that matter

```sql
CREATE INDEX idx_users_phone            ON users (phone);
CREATE INDEX idx_bookings_agency_status ON bookings (agency_id, status, scheduled_slot_start);
CREATE INDEX idx_bookings_customer      ON bookings (customer_id, created_at DESC);
CREATE INDEX idx_bookings_technician    ON bookings (technician_id, status);
CREATE INDEX idx_bookings_coords        ON bookings USING GIST (service_coordinates);
CREATE INDEX idx_tech_location          ON technician_profiles USING GIST (last_known_location);
CREATE INDEX idx_agency_hub             ON agency_profiles USING GIST (hub_location);
CREATE INDEX idx_telemetry_tech_time    ON technician_gps_telemetry (technician_id, recorded_at DESC);
CREATE INDEX idx_audit_entity           ON system_audit_logs (entity_name, entity_id);
CREATE INDEX idx_audit_time             ON system_audit_logs (created_at DESC);
CREATE UNIQUE INDEX uq_release_booking  ON booking_contact_releases (booking_id);
CREATE UNIQUE INDEX uq_review_booking   ON reviews (booking_id);
CREATE UNIQUE INDEX uq_earning_booking  ON worker_earnings (booking_id);
CREATE UNIQUE INDEX uq_idempotency      ON idempotency_keys (scope, key);
```

### 5.5 Migration and seed strategy

- Migrations are plain `.sql` files, numbered, forward-only, with a `schema_migrations` table.
- Expand/contract only: add columns/tables first, deploy code, backfill, then drop in a later release.
- Seed script (`packages/db/seeds/001_dev_seed.js`) loads:
  - 1 agency (EcoPest Solutions, Bengaluru hub)
  - 1 agency owner, 4 technicians (2 verified/on-duty, 1 pending KYC, 1 suspended)
  - 3 customers with saved addresses
  - 7 services from `PEST_TYPES` plus a custom service
  - 6 chemical batches from `BUNDLED_CHEMICAL_SHEETS`
  - 8 bookings across every status
  - 2 payouts, 1 settlement, 2 disputes
  - `system_config` defaults
- The seed is idempotent (`ON CONFLICT DO NOTHING`) and safe to rerun.

---

## 6. API Specification

### 6.1 Conventions

| Concern | Rule |
|---|---|
| Base path | `/api/v1` |
| Format | JSON, camelCase |
| Auth | `Authorization: Bearer <access JWT>`; refresh token in an httpOnly cookie (web) or secure storage (Capacitor) |
| Role spaces | Separate JWT `aud`: `customer`, `technician`, `agency`, `admin`. A token from one audience is rejected everywhere else. |
| Errors | `{ "error": { "code": "...", "message": "...", "details": [...], "requestId": "..." } }` |
| Pagination | `?cursor=<opaque>&limit=20` → `{ data: [...], nextCursor: string | null }` |
| Idempotency | `Idempotency-Key: <uuid>` required on the commands listed in §6.4 |
| Uploads | `POST /uploads/presign` → `{ uploadUrl, key, expiresAt }`; client PUTs directly; API stores the key |
| OpenAPI | `GET /api/docs` (Swagger UI) and `GET /api/openapi.json` |
| Request ID | `X-Request-Id` echoed; generated if absent; included in logs and errors |
| Rate limits | Auth: 5/min/IP and 5/min/phone; writes: 60/min/user; reads: 300/min/user; webhooks: provider-specific |
| Maintenance | When `maintenance_mode=true`, `POST /bookings` returns `503 MAINTENANCE_MODE`; reads and active tracking still work |

### 6.2 Error codes

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Schema violation |
| 401 | `UNAUTHENTICATED` | Missing/expired token |
| 403 | `FORBIDDEN_ROLE` | Wrong role audience |
| 403 | `FORBIDDEN_SCOPE` | Resource belongs to another customer/agency/technician |
| 403 | `CONTACT_NOT_RELEASED` | Worker requested a field before the agency release |
| 404 | `NOT_FOUND` | Unknown resource, or hidden by scope |
| 409 | `ILLEGAL_TRANSITION` | Command not allowed from current status |
| 409 | `IDEMPOTENCY_CONFLICT` | Same key, different payload |
| 409 | `REVIEW_REQUIRED` | Completion PIN requested before a review |
| 409 | `WORK_NOT_COMPLETED` | Review requested before the worker finished |
| 422 | `GEOFENCE_FAILED` | Arrival outside the configured radius |
| 422 | `OTP_EXPIRED` / `OTP_INVALID` / `OTP_LOCKED` | Doorstep verification failure |
| 422 | `CAPACITY_FULL` | No eligible technician / daily cap reached |
| 429 | `RATE_LIMITED` | Too many requests |
| 503 | `MAINTENANCE_MODE` | Booking creation blocked by admin |

### 6.3 Endpoint matrix

Legend: **Ph** = implementation phase. `★` = required for the MVP cut (end of Phase 3).

#### Auth (M1)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 1 ★ | POST | `/auth/customer/otp` | public | Send login OTP |
| 1 ★ | POST | `/auth/customer/verify` | public | Verify OTP, issue tokens |
| 1 ★ | POST | `/auth/worker/login` | worker | Phone + password |
| 1 ★ | POST | `/auth/agency/login` | agency | Email + password |
| 1 | POST | `/auth/agency/mfa` | agency | TOTP challenge if enabled |
| 1 ★ | POST | `/auth/admin/login` | admin | Email + password + TOTP |
| 6 | POST | `/auth/admin/step-up` | admin | Re-auth for PII reveal |
| 1 ★ | POST | `/auth/refresh` | any | Rotate refresh token |
| 1 ★ | POST | `/auth/logout` | any | Revoke session |
| 1 ★ | GET | `/auth/me` | any | Current principal + profile |
| 1 | POST | `/auth/devices` | any | Register push token |

#### Customers (M2)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 1 ★ | GET / PATCH | `/customers/me` | customer | Profile |
| 1 | GET / POST | `/customers/me/addresses` | customer | Saved addresses |
| 1 | PATCH / DELETE | `/customers/me/addresses/:id` | customer | Edit/remove address |
| 2 ★ | GET | `/customers/me/bookings` | customer | History + active |
| 2 | GET | `/customers/me/warranties` | customer | Warranty register |
| 6 | POST | `/customers/me/deletion-request` | customer | DPDP/Play Store deletion |

#### Catalog (M6, M20)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 2 ★ | GET | `/catalog/services` | public/customer | Active services for the agency |
| 2 | GET | `/catalog/services/:code` | public | Service detail |
| 2 ★ | GET | `/catalog/plans` | public | Plans, property sizes, slots |
| 3 | GET | `/catalog/chemicals` | public | CIB&RC sheets |
| 2 ★ | GET | `/catalog/availability` | customer | Slot/capacity check |
| 2 | POST | `/ai/quote` | customer | Grounded plan recommendation |
| 3 | POST | `/ai/safety` | worker | Grounded chemical Q&A |

#### Bookings (M7, M9, M11)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 2 ★ | POST | `/bookings` | customer | Create booking (server pricing) |
| 2 ★ | GET | `/bookings/:id` | scoped | Role-projected booking |
| 2 ★ | GET | `/bookings/:id/timeline` | scoped | Event timeline |
| 2 ★ | POST | `/bookings/:id/cancel` | customer/agency | Cancel before departure |
| 3 ★ | GET | `/bookings/:id/otp` | customer | Reveal start OTP at `ARRIVED` |
| 3 ★ | POST | `/bookings/:id/reviews` | customer | Mandatory review |
| 3 ★ | GET | `/bookings/:id/completion-pin` | customer | Reveal PIN after review |
| 3 | GET | `/bookings/:id/warranty` | customer | Warranty certificate |
| 4 | GET | `/bookings/:id/invoice` | customer/agency | GST invoice |
| 2 | GET | `/bookings/:id/events` | agency/admin | Internal audit timeline |

#### Agency (M3, M5, M8, M9, M13, M19)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 1 ★ | GET / PATCH | `/agency/me` | agency | Profile/settings |
| 2 ★ | GET | `/agency/bookings` | agency | Approval/dispatch queue |
| 2 ★ | GET | `/agency/bookings/:id` | agency | Full booking view |
| 3 ★ | POST | `/agency/bookings/:id/approve` | agency | Approve + assign (manual or auto) |
| 3 ★ | POST | `/agency/bookings/:id/release-contact` | agency | Second privacy gate |
| 3 ★ | POST | `/agency/bookings/:id/reassign` | agency | Replace technician before departure |
| 2 ★ | POST | `/agency/bookings/:id/cancel` | agency | Agency cancellation |
| 3 ★ | GET | `/agency/technicians` | agency | Fleet roster + filters |
| 1 | POST | `/agency/technicians` | agency | Invite/create technician |
| 3 | GET / PATCH | `/agency/technicians/:id` | agency | Detail/update |
| 3 | POST | `/agency/technicians/:id/suspend` | agency | Suspend |
| 3 | POST | `/agency/technicians/:id/ping` | agency | Route ping |
| 1 ★ | GET | `/agency/kyc/applications` | agency | Worker KYC queue |
| 1 ★ | GET | `/agency/kyc/applications/:id` | agency | Dossier (masked) |
| 1 ★ | POST | `/agency/kyc/applications/:id/approve` | agency | Approve + deploy |
| 1 ★ | POST | `/agency/kyc/applications/:id/reject` | agency | Reject |
| 6 | GET | `/agency/clients` | agency | Client directory |
| 6 | GET | `/agency/warranties` | agency | Warranty register |
| 6 | GET | `/agency/inventory` | agency | Chemical stock |
| 6 | POST | `/agency/inventory` | agency | Add batch |
| 6 | PATCH | `/agency/inventory/:id` | agency | Adjust stock |
| 2 ★ | GET | `/agency/services` | agency | Catalog |
| 2 ★ | PATCH | `/agency/services/:id` | agency | Update price/warranty/offer |
| 2 | POST | `/agency/services` | agency | Add custom service |
| 2 | DELETE | `/agency/services/:id` | agency | Deactivate service |
| 2 | POST | `/agency/services/reset` | agency | Reset to platform defaults |
| 6 | GET | `/agency/analytics/summary` | agency | KPIs |
| 6 | GET | `/agency/analytics/worker-activity` | agency | Workers by area/day |
| 4 | GET | `/agency/settlements` | agency | Settlement history |
| 1 | PATCH | `/agency/settings` | agency | Notifications/GPS/auto-dispatch |

#### Worker (M4, M10, M11, M13)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 1 ★ | GET / PATCH | `/worker/me` | worker | Profile |
| 3 ★ | PATCH | `/worker/me/duty` | worker | On/off duty |
| 4 | PATCH | `/worker/me/payout-account` | worker | UPI VPA |
| 3 ★ | GET | `/worker/jobs` | worker | Assigned jobs |
| 3 ★ | GET | `/worker/jobs/:id` | worker | Masked/released view |
| 3 ★ | POST | `/worker/jobs/:id/accept` | worker | Accept |
| 3 ★ | POST | `/worker/jobs/:id/decline` | worker | Decline/release |
| 3 | POST | `/worker/jobs/:id/ping-owner` | worker | Remind agency to release contact |
| 3 ★ | POST | `/worker/jobs/:id/arrive` | worker | Geofenced arrival |
| 3 ★ | POST | `/worker/jobs/:id/start` | worker | Verify start OTP |
| 3 ★ | POST | `/worker/jobs/:id/checklist` | worker | 6-step safety |
| 3 ★ | POST | `/worker/jobs/:id/photo` | worker | Attach after-photo key |
| 3 ★ | POST | `/worker/jobs/:id/complete-work` | worker | Mark work done |
| 3 ★ | POST | `/worker/jobs/:id/complete` | worker | Verify completion PIN |
| 3 | GET | `/worker/jobs/:id/route` | worker | Route/ETA |
| 4 | GET | `/worker/earnings` | worker | Ledger + totals |
| 4 ★ | GET | `/worker/payouts` | worker | Payout history |
| 4 ★ | POST | `/worker/payouts/instant` | worker | IMPS payout request |

#### Payments (M12)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 4 ★ | POST | `/payments/intents` | customer | Create UPI intent/QR |
| 4 ★ | GET | `/payments/intents/:id` | customer/worker | Status/QR payload |
| 4 | POST | `/payments/:id/confirm` | customer/worker | Confirm cash / client success |
| 4 | POST | `/payments/webhooks/:provider` | public (signed) | Gateway callback |
| 4 | GET | `/payments/:id/receipt` | customer/agency | Receipt |
| 6 | POST | `/payments/:id/refund` | admin | Refund |

#### Admin (M16, M17, M18, M19)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 6 | GET | `/admin/telemetry/overview` | admin | System KPIs |
| 6 | GET | `/admin/telemetry/fleet` | admin | Live fleet table |
| 6 | GET | `/admin/telemetry/streams` | admin | Recent socket events |
| 6 | GET | `/admin/agencies` | admin | Hubs/agencies |
| 6 | GET | `/admin/agencies/:id` | admin | Detail |
| 6 | POST | `/admin/agencies/:id/approve` | admin | Approve agency KYC |
| 6 | POST | `/admin/agencies/:id/reject` | admin | Reject agency |
| 6 | GET | `/admin/kyc/applications` | admin | All KYC queue |
| 6 | GET | `/admin/bookings` | admin | Search |
| 6 | GET | `/admin/disputes` | admin | Escalations |
| 6 | POST | `/admin/disputes/:id/resolve` | admin | Resolve (retreat/refund/reject) |
| 6 | GET | `/admin/financials/summary` | admin | GMV/take-rate/net |
| 6 | GET | `/admin/settlements` | admin | Settlement batches |
| 6 | POST | `/admin/settlements/disburse` | admin | Weekly disbursement |
| 6 | GET | `/admin/services` | admin | Rates audit |
| 6 | GET | `/admin/system/config` | admin | Config |
| 6 | PUT | `/admin/system/config` | admin | Update config |
| 6 | POST | `/admin/system/flush-cache` | admin | Flush Redis caches |
| 6 | GET | `/admin/pii/records` | admin | Masked PII index |
| 6 | POST | `/admin/pii/:entity/:id/reveal` | admin | Step-up + audit reveal |
| 6 | POST | `/admin/pii/:entity/:id/remask` | admin | End reveal window |
| 6 | POST | `/admin/pii/rotate-key` | admin | KMS rotation job |
| 6 | GET | `/admin/audit-logs` | admin | Audit search |
| 6 | GET | `/admin/audit-logs/export` | admin | Compliance dossier |
| 6 | GET | `/admin/postgis/nearest` | admin | Parameterized proximity query |
| 6 | POST | `/admin/postgis/reindex` | admin | Background reindex |
| 6 | POST | `/admin/streams/throttle` | admin | Set broadcast interval |
| 6 | POST | `/admin/streams/ping` | admin | Emit test event |
| 6 | GET | `/admin/exports/:entity.csv` | admin | CSV export |

#### Uploads and ops (M21)

| Ph | Method | Path | Role | Purpose |
|---|---|---|---|---|
| 3 | POST | `/uploads/presign` | worker/agency | Signed upload URL |
| 0 | GET | `/health` | internal | Liveness |
| 0 | GET | `/ready` | internal | DB/Redis readiness |
| 6 | GET | `/metrics` | internal | Prometheus |
| 0 | GET | `/openapi.json` | internal | Contract |

**Total:** ~110 route handlers. The MVP cut (`★`) is ~55.

### 6.4 Idempotent commands

Require `Idempotency-Key` on:

- `POST /bookings`
- `POST /agency/bookings/:id/approve`
- `POST /agency/bookings/:id/release-contact`
- `POST /agency/bookings/:id/reassign`
- `POST /worker/jobs/:id/accept`
- `POST /worker/jobs/:id/arrive`
- `POST /worker/jobs/:id/start`
- `POST /worker/jobs/:id/complete-work`
- `POST /worker/jobs/:id/complete`
- `POST /payments/intents`
- `POST /payments/:id/confirm`
- `POST /worker/payouts/instant`
- `POST /admin/settlements/disburse`

A replay with the same key and same body returns the stored response (including status). A replay with a different body returns `409 IDEMPOTENCY_CONFLICT`.

### 6.5 Role projection matrix

| Status | Customer sees | Technician sees | Agency sees | Admin sees |
|---|---|---|---|---|
| `BOOKING_PLACED` | Own address/phone, quote, no OTP/PIN | Nothing (not assigned) | Full booking + customer contact | Full, masked PII by default |
| `AGENCY_APPROVED` | Technician masked name + proxy phone; no real phone/coords | **Masked name, proxy phone, locality/pincode only; no coordinates, no OTP/PIN** | Full customer + technician contact | Same as agency, PII masked |
| `TECHNICIAN_ACCEPTED` | Same as above | Same masked view | Full | Same |
| `ON_THE_WAY` (released) | Technician name + proxy phone + live radar | **Real name, real phone, full address, coordinates**; still no OTP/PIN | Full + tracking | Same |
| `ARRIVED` | **Start OTP visible**; completion PIN hidden | Real contact; no OTP/PIN | Full; OTP status only | Full; OTP status only |
| `IN_PROGRESS` | Treatment live; OTP hidden; PIN hidden | Real contact; checklist | Full; checklist | Full |
| Work completed | Review form unlocks | Real contact; checklist done | Full | Full |
| Review submitted | **Completion PIN visible** | PIN entry unlocks | Full; review | Full |
| `COMPLETED` | Warranty, receipt, rating | Job history, earnings | Full | Full |
| `CANCELLED` | Reason, refund status | Removed from active list | Full | Full |

**Hard rules**

- The technician projection for `AGENCY_APPROVED`/`TECHNICIAN_ACCEPTED` must not contain the customer's real name, phone, door number, street, or coordinates — not even under a different key.
- The customer never receives the technician's real phone; use the proxy number.
- OTP/PIN values are never returned to the technician, agency, or admin. Only the customer may read them; agencies see verification status.
- Admin PII is masked by default; reveal requires step-up auth, a reason, and produces an audit entry.

---

## 7. Booking State Machine (Server-Authoritative)

### 7.1 Commands and guards

| From | Command | Actor | To | Guards | Side effects |
|---|---|---|---|---|---|
| — | `CREATE_BOOKING` | customer | `BOOKING_PLACED` | Services active; slot available; address ≥10 chars; coords valid; maintenance off; server price matches; customer not blocked | Snapshot price/items; generate OTP/PIN; enqueue owner notification + 15-min timeout |
| `BOOKING_PLACED` | `AGENCY_APPROVE` | agency | `AGENCY_APPROVED` | Same agency; technician eligible or auto-dispatch succeeds; service still active | Assign technician; event; dispatch notification |
| `AGENCY_APPROVED` | `WORKER_ACCEPT` | assigned worker | `TECHNICIAN_ACCEPTED` | Assigned to caller; not expired; on duty | Event; notify agency |
| `AGENCY_APPROVED` | `WORKER_DECLINE` | assigned worker | `AGENCY_APPROVED` (unassigned) | Assigned to caller; before departure | Clear technician; event; notify agency |
| `TECHNICIAN_ACCEPTED` | `OWNER_RELEASE_CONTACT` | agency | `ON_THE_WAY` | Booking assigned; release does not exist; technician accepted | Insert encrypted release; event; notify worker + customer; start tracking |
| `ON_THE_WAY` | `WORKER_ARRIVE` | assigned worker | `ARRIVED` | Release exists; GPS within `geo_fence_radius_m` (default 500 m); not already arrived | Store arrival coords/time; event; notify customer (OTP unlocked) |
| `ARRIVED` | `VERIFY_START_OTP` | assigned worker | `IN_PROGRESS` | OTP hash matches; not expired; attempts < 5 | Clear/rotate OTP; event; start treatment |
| `IN_PROGRESS` | `SUBMIT_CHECKLIST` | assigned worker | `IN_PROGRESS` | All 6 steps present; chemical batch valid; dosage > 0 | Upsert treatment record |
| `IN_PROGRESS` | `ATTACH_PHOTO` | assigned worker | `IN_PROGRESS` | Valid storage key; content type image; size ≤ 10 MB | Store key |
| `IN_PROGRESS` | `COMPLETE_WORK` | assigned worker | `IN_PROGRESS` (`work_completed_at`) | Checklist complete; photo present; chemical recorded | Set timestamp; event; unlock review |
| `IN_PROGRESS` + work done | `SUBMIT_REVIEW` | customer | `IN_PROGRESS` (`review_submitted_at`) | Work completed; no existing review; rating 1-5 | Insert review; recompute technician rating; unlock PIN |
| `IN_PROGRESS` + review | `REVEAL_COMPLETION_PIN` | customer | `IN_PROGRESS` | Review exists; PIN not expired | Decrypt PIN for customer only; audit |
| `IN_PROGRESS` + review | `VERIFY_COMPLETION_PIN` | assigned worker | `COMPLETED` | Review exists; PIN hash matches; attempts < 5 | Set `completed_at`; warranty; earnings accrued; event; notify customer |
| `BOOKING_PLACED`/`AGENCY_APPROVED`/`TECHNICIAN_ACCEPTED` | `CANCEL` | customer/agency | `CANCELLED` | No departure | Cancel; refund if paid; event; notify |
| `COMPLETED` | `OPEN_DISPUTE` | customer/agency | `COMPLETED` | Within warranty window | Insert dispute; notify admin |
| `COMPLETED` | `CONFIRM_PAYMENT` | customer/worker | `COMPLETED` | Payment intent exists | Capture; ledger available; receipt |

### 7.2 Rules that must not be client-trusted

1. **Arrival:** never trust a button. Verify coordinates with PostGIS. If `geo_lock_enabled=false`, allow with an audit entry (demo/staging only).
2. **Start OTP:** verify server-side; never compare in the client.
3. **Review gate:** `VERIFY_COMPLETION_PIN` returns `409 REVIEW_REQUIRED` when no review exists.
4. **Completion:** the worker cannot transition to `COMPLETED` by sending a status string.
5. **Cancellation:** reject after `ON_THE_WAY`.
6. **Pricing:** recompute; never store a client total.
7. **Privacy:** the release row is the only source of truth; a boolean in a request body is ignored.

### 7.3 Compatibility with `packages/shared-utils/booking.js`

The existing pure state machine is a good test fixture but cannot be used as-is:

- It auto-assigns from hardcoded `CANDIDATE_WORKERS` at a Delhi coordinate.
- It has no review gate, PIN, geofence, or privacy release.
- It treats `COMPLETE_TREATMENT` as `IN_PROGRESS → COMPLETED`.

**Plan:** extract a parameterized pure function in Phase 0:

```js
transitionBooking(booking, event, {
  workers,            // candidates from the DB
  targetCoords,       // booking coordinates
  geoFenceMetres,
  releaseExists,
  reviewExists,
  verifyOtp,
  verifyPin,
})
```

Keep the existing exports and tests working (defaults preserve current behavior), then have the API call it inside a transaction after loading the DB state. This keeps one source of truth and preserves the 28 frontend tests.

---

## 8. Privacy, Security & Compliance

### 8.1 Four role spaces

| Role | Login | Token audience | Session | Special controls |
|---|---|---|---|---|
| Customer | Phone + OTP | `customer` | 30-day refresh | Device binding, OTP throttle |
| Technician | Phone + password (set at onboarding) | `technician` | 30-day refresh | Duty state, device binding |
| Agency owner | Email + password (+ TOTP optional) | `agency` | 12-hour refresh | Agency scope on every query |
| Super-admin | Email + password + **mandatory TOTP** | `admin` | 15-minute access, 8-hour refresh | Separate origin, IP allowlist, step-up for PII |

**Implementation**

- `argon2id` for passwords.
- Access JWT: 15 minutes, `aud` + `sub` + `role` + `agencyId`/`technicianId`.
- Refresh token: 256-bit random, hashed in `auth_sessions`, rotated on every use; reuse detection revokes the family.
- Separate cookie names per role; `HttpOnly`, `Secure`, `SameSite=Lax`.
- Admin tokens are not accepted by any public route, and public tokens are not accepted by admin routes.
- Rate limit + lockout: 5 failed attempts → 15-minute lock; OTP resend cooldown 60 s; max 3 OTPs/hour/phone.

### 8.2 OTP and PIN

| Secret | Length | TTL | Storage | Reveal |
|---|---|---|---|---|
| Login OTP | 6 digits | 5 min | `otp_challenges.code_hash` | SMS (never returned by API) |
| Start OTP | 4 digits | Until completion or 12 h | `start_otp_hash` + `start_otp_enc` + expiry + attempts | Customer only, at `ARRIVED` |
| Completion PIN | 4 digits | Until completion or 12 h | `completion_pin_hash` + `completion_pin_enc` + expiry + attempts | Customer only, after review |

- Generate with `crypto.randomInt`.
- Hash with `scrypt` or HMAC-SHA-256 + per-row salt.
- Encrypt the reveal copy with AES-256-GCM and AAD `bookingId:field`.
- Constant-time comparison.
- Lock after 5 wrong attempts; require agency/admin intervention to reissue.
- Never log, never put in analytics, never send in a URL.

### 8.3 PII handling

| Data | At rest | In transit | Projection |
|---|---|---|---|
| Customer phone | AES-256-GCM ciphertext (`phone_enc`) + blind index (`phone_hash`) for login lookup | TLS 1.3 | Full to customer/agency; masked to technician pre-release; admin masked by default |
| Customer address | AES-256-GCM (`service_address_enc`) | TLS | Full to customer/agency; locality/pincode only to technician pre-release |
| Coordinates | Plain `geography(Point,4326)` (needed for PostGIS) | TLS | Only released technician, customer, agency, admin |
| KYC identifiers | **Not stored** | Provider-hosted | Provider token + status only |
| KYC documents | **Not stored** | Provider-hosted | Never |
| Bank/UPI details | Gateway token only | TLS | Masked VPA in UI |
| OTP/PIN | Hash + encrypted reveal copy | TLS | Per §8.2 |

**PII vault (admin)**

- Default view is masked.
- "Authorize Decrypt" requires a fresh TOTP step-up, a written reason, and creates a `PII_REVEALED` audit entry.
- Reveal returns a 5-minute, single-purpose token; the plaintext is never cached in Redis.
- "Rotate KMS Key" re-wraps data keys in a background job and records the key version.
- "Download Compliance Audit Dossier" exports audit rows for a date range, masked by default unless a reveal was granted.

### 8.4 Audit logging

Log at minimum:

- Auth: success/failure, lockout, refresh reuse.
- Booking: every transition, actor, from/to, request ID, IP, UA.
- Privacy: release created, worker denied by projection, PII reveal, remask.
- KYC: submitted, provider callback, approved/rejected, dossier viewed.
- Money: intent, capture, refund, payout, settlement.
- Admin: config change, cache flush, PostGIS query, reindex, stream control.
- Security: price tamper attempt, idempotency conflict, rate limit trip, forged webhook.

Use `system_audit_logs` with JSONB before/after, redacted for secrets and PII. Audit writes must not fail the main transaction silently; use an outbox/queue for non-critical events and synchronous writes for state transitions and PII reveals.

### 8.5 Admin isolation

- Production: `admin.<domain>` on a separate deployment.
- No link from any public portal; no shared nav component.
- Separate CORS allowlist; no wildcard.
- `X-Robots-Tag: noindex`; no sitemap entry.
- IP allowlist or VPN where possible.
- Separate JWT secret/audience.
- All admin routes require `role=super_admin` and step-up for sensitive actions.
- The single-port dev composition is explicitly **development-only**; document this in `dev.mjs` and the README.

### 8.6 Compliance and retention

| Data | Retention | Action |
|---|---|---|
| Booking records | 7 years (tax/audit) | Archive; keep invoice fields |
| GPS telemetry | 30 days | Purge daily; aggregate counts retained |
| Auth sessions | 30 days after expiry | Purge |
| OTP challenges | 24 hours | Purge |
| Idempotency keys | 24 hours | Purge |
| Notifications log | 1 year | Purge bodies, keep metadata |
| Audit logs | 7 years | Immutable/append-only |
| KYC tokens | Per provider contract; revoke on account deletion | Delete token, keep status |
| Account deletion | 30-day grace, then anonymize | Remove PII, keep financial records |

Implement `POST /customers/me/deletion-request` and an admin deletion workflow. Document the retention windows in the Play Store data-safety form.

### 8.7 Security checklist (Phase 6 gate)

- [ ] No raw PII or secrets in logs, errors, analytics, or crash reports.
- [ ] All queries scoped by `customer_id` / `agency_id` / `technician_id`; negative tests for cross-tenant access.
- [ ] Worker cannot fetch address/phone pre-release, even by calling the API directly.
- [ ] Worker cannot complete without review, even by replaying requests.
- [ ] OTP/PIN brute force is rate-limited and locked.
- [ ] Webhooks verify signatures and reject replays.
- [ ] File uploads are type/size limited and served via signed URLs.
- [ ] SQL is parameterized; the admin PostGIS tool does not accept raw SQL.
- [ ] CORS is an explicit allowlist.
- [ ] Dependency audit and secret scan are clean.
- [ ] Backup restore has been rehearsed.
- [ ] Admin is unreachable from public origins.

---

## 9. Realtime & Background Processing

### 9.1 Socket.IO namespaces and rooms

| Namespace | Who connects | Rooms |
|---|---|---|
| `/tracking` | Customer, assigned technician, agency | `booking:<id>` |
| `/dispatch` | Technician, agency | `agency:<id>`, `technician:<id>` |
| `/admin` | Super-admin | `admin:ops` |

Handshake: `auth.token` = access JWT; verify `aud` and role; join only authorized rooms. Reconnect uses the same token until expiry; on `401` the client refreshes and reconnects.

### 9.2 Event contract

| Event | Direction | Emitter | Listeners | Payload |
|---|---|---|---|---|
| `worker:telemetry:ping` | C→S | Worker | API | `{ bookingId?, lat, lng, heading?, speedKmh?, battery?, ts }` |
| `customer:radar:update` | S→C | API | Customer, agency | `{ bookingId, workerCoords, etaSeconds, routePolyline?, ts }` |
| `booking:status:changed` | S→C | API | All four | `{ bookingId, previousStatus, newStatus, at }` |
| `booking:dispatch:new` | S→C | API | Technician | `{ bookingId, area, payout, expiresAt }` |
| `booking:contact:released` | S→C | API | Technician, customer | `{ bookingId, releasedAt }` |
| `booking:review:submitted` | S→C | API | Technician, customer, agency | `{ bookingId, rating }` |
| `payment:updated` | S→C | API | Customer, technician, agency, admin | `{ bookingId, paymentId, status }` |
| `worker:duty:changed` | S→C | API | Agency, admin | `{ technicianId, dutyStatus }` |
| `agency:alert:emergency` | C→S→C | Worker | Agency, admin | `{ technicianId, location, emergencyType, phone }` |
| `config:changed` | S→C | API | All | `{ key, value, at }` |
| `admin:stream:tick` | S→C | API | Admin | `{ channel, event, payload, at }` |

**Throttling:** accept at most 1 ping/second per technician; broadcast every 5 seconds (configurable); persist every 10 seconds or when the technician moves >25 m. Drop stale pings. This protects battery and database writes.

**ETA:** MVP computes `haversine / averageSpeedKmh` with a configurable speed (default 22 km/h) and a floor. Optional later: OSRM/GraphHopper.

### 9.3 Background jobs

| Queue / job | Trigger | Behaviour | Failure handling |
|---|---|---|---|
| `notifications.send` | Outbox row | Send WhatsApp/SMS/email/push | 5 retries, exponential backoff, DLQ, `notifications_log.status` |
| `booking.owner-approval-timeout` | Delayed 15 min after creation | If still `BOOKING_PLACED`, escalate to agency + admin, notify customer | Retry once; audit |
| `booking.arrival-notice` | On `ARRIVED` | SMS/push to customer with OTP instructions (no OTP in SMS) | Retry |
| `payments.reconcile` | Every 15 min | Poll pending intents, reconcile gateway status | Retry, alert on mismatch |
| `warranty.expiry` | Daily 09:00 IST | Notify 14 days before `warranty_expires_at` | Idempotent `dedupe_key` |
| `settlements.weekly` | Friday 18:00 IST | Build agency batch, 15% fee, net settlement | Manual retry from admin |
| `telemetry.retention` | Daily 02:00 IST | Delete telemetry older than 30 days, expired sessions/OTP/idempotency keys | Alert on failure |
| `postgis.reindex` | Admin action | `REINDEX INDEX CONCURRENTLY` | Background, audited |
| `pii.rotate-key` | Admin action | Re-wrap data keys, bump key version | Background, audited |

Use BullMQ with Redis. Every job must be idempotent, log a correlation ID, and have a DLQ. Add a small admin endpoint to inspect queue depth (for telemetry).

---

## 10. Integrations

| Integration | MVP approach | Production approach | Decision needed |
|---|---|---|---|
| UPI collection | Stub adapter; QR payload built from booking total | Razorpay or Cashfree order + UPI QR + signed webhook | Yes (D2) |
| Instant worker payout | Stub with generated UTR | RazorpayX / Cashfree Payouts IMPS | Yes (D2) |
| Agency settlement | DB batch + CSV | Provider batch transfer + reconciliation | Yes (D2) |
| e-KYC | Stub provider returning `pending` | DigiLocker / Signzy / Karza hosted flow + webhook | Yes (D3) |
| WhatsApp | Console/log adapter | WhatsApp Business API via BSP (Gupshup/Twilio/Interakt) | Yes (D4) |
| SMS | Console adapter | Indian DLT-registered provider (MSG91/Kaleyra) | Yes (D4) |
| Email | Console/MailHog | SES/Postmark/Resend | Yes (D4) |
| Push | No-op | FCM | Later |
| Maps | Existing Leaflet/OSM + haversine ETA | Optional OSRM for route polylines | No |
| Object storage | Local disk in dev | S3-compatible + signed URLs | Yes (D7) |
| AI quote / safety | Reuse deterministic functions | Optional LLM grounded on `chemical_data_sheets`; never authoritative for price/safety | No |

**Adapter pattern:** each integration is an interface with `stub` and `live` implementations selected by `INTEGRATION_MODE=stub|live`. This lets Phases 1-5 proceed without vendor contracts and makes the demo deterministic.

---

## 11. Non-Functional Requirements & Operations

### 11.1 Targets

| Metric | Target |
|---|---|
| Read API p95 | < 300 ms |
| Write API p95 | < 500 ms |
| Dispatch query p95 | < 50 ms at 10k technicians |
| Status propagation (Socket.IO) | < 1 s |
| Telemetry ingest | 100 events/s sustained, burst 500/s |
| Concurrent active bookings | 500 |
| Uptime | 99.9% |
| RPO / RTO | 15 min / 1 hour |

### 11.2 Observability

- **Logs:** pino JSON; `requestId`, `actorId`, `role`, `bookingId`; redact phone, address, OTP, PIN, tokens, API keys.
- **Metrics:** HTTP latency/error rate, DB pool, Redis latency, queue depth, socket connections, dispatch latency, payment success rate, webhook failures.
- **Traces:** OpenTelemetry (optional in MVP; enable by Phase 6).
- **Errors:** Sentry (or equivalent) with PII scrubbing.
- **Health:** `/health` (process), `/ready` (DB + Redis), `/metrics` (internal only).
- **Alerts:** 5xx > 1%, p95 > 1 s, queue backlog > 100, webhook failures > 5 in 10 min, DB connections > 80%.

### 11.3 Environments and deployment

| Environment | Purpose | Data | Integrations |
|---|---|---|---|
| Local | Development | Seeded | Stubs, MailHog |
| Staging | Demo/UAT | Anonymized seed | Sandbox providers |
| Production | Live | Real | Live providers |

- API on `:4000` locally; `dev.mjs` starts it alongside Vite (or a `pnpm dev` root script).
- `docker-compose.yml`: `postgis/postgis:16-3.4`, `redis:7-alpine`, optional `minio`, `mailhog`.
- Deploy as a container behind a reverse proxy (Caddy/Nginx) with TLS.
- Run migrations as a release step; never auto-migrate on every instance.
- Backups: managed Postgres PITR + daily logical dump; monthly restore drill.
- Secrets: environment/secret manager; `.env.example` committed, `.env` ignored.

### 11.4 Environment variables

| Variable | Example | Notes |
|---|---|---|
| `NODE_ENV` | `development` | |
| `API_PORT` | `4000` | |
| `API_BASE_URL` | `http://localhost:4000` | |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated |
| `DATABASE_URL` | `postgres://...` | |
| `REDIS_URL` | `redis://localhost:6379` | |
| `JWT_ACCESS_SECRET` | 32+ bytes | Per-role audiences derived |
| `JWT_REFRESH_SECRET` | 32+ bytes | |
| `COOKIE_DOMAIN` | `localhost` | |
| `PII_KEK` | base64 32 bytes | Local/dev only; KMS in prod |
| `PII_KEY_VERSION` | `1` | |
| `INTEGRATION_MODE` | `stub` | `stub` \| `live` |
| `PAYMENT_PROVIDER` | `razorpay` | |
| `PAYMENT_KEY_ID` / `PAYMENT_KEY_SECRET` | | |
| `PAYMENT_WEBHOOK_SECRET` | | |
| `KYC_PROVIDER` | `stub` | |
| `KYC_API_KEY` | | |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_ID` | | |
| `SMS_API_KEY` / `SMS_SENDER_ID` | | |
| `EMAIL_API_KEY` / `EMAIL_FROM` | | |
| `S3_ENDPOINT` / `S3_BUCKET` / `S3_KEY` / `S3_SECRET` | | |
| `ADMIN_IP_ALLOWLIST` | `10.0.0.0/8` | |
| `DEMO_MODE` | `false` | Enables dev-only simulation routes |
| `LOG_LEVEL` | `info` | |
| `OTP_TTL_SECONDS` | `300` | |
| `GEO_FENCE_RADIUS_M` | `500` | |
| `OWNER_APPROVAL_TIMEOUT_MIN` | `15` | |

### 11.5 Local setup (target)

```bash
# 1. Infrastructure
docker compose up -d postgres redis

# 2. Install
corepack pnpm install

# 3. Migrate + seed
corepack pnpm --filter @pest-free/db migrate
corepack pnpm --filter @pest-free/db seed

# 4. Run API + portals
node dev.mjs all        # Vite :3000 + API :4000
```

> Environment note: in this Windows shell, `npm.ps1` and `pnpm.ps1` are blocked by execution policy. Use `npm.cmd` / `corepack pnpm.cmd`, or adjust the policy.

---

## 12. Implementation Phases

### 12.1 Summary

| Phase | Theme | Engineer-days | Depends on | Exit gate |
|---|---|---|---|---|
| 0 | Contracts, foundation, CI | 3 | — | API boots, DB migrates, contracts agreed |
| 1 | Identity, KYC, profiles | 5 | 0 | Four logins, KYC transitions, audit |
| 2 | Catalog, pricing, bookings | 6 | 1 | Book → approve → cancel/history, server pricing |
| 3 | Dispatch, privacy, field ops | 6 | 2 | Full job lifecycle + privacy negative tests |
| 4 | Payments, earnings, settlements | 5 | 3 | Paid end-to-end, ledger balances |
| 5 | Realtime, notifications, jobs | 5 | 3/4 | <1 s propagation, retries, cron jobs |
| 6 | Admin kernel, compliance, hardening | 6 | 4/5 | Security checklist, load test, restore drill |
| 7 | Frontend cutover, decommission mock | 5 | 6 | No `/api/state`, all portals on API |
| | **Base total** | **41** | | |
| | **With 20% buffer** | **~49** | | |

**MVP cut:** Phases 0-3 (~20 ED). Demoable, secure, no real money.
**Production cut:** Phases 0-7 (~49 ED). ~8-10 weeks for one engineer; ~6 weeks with two backend engineers working in parallel from Phase 4.

### 12.2 Phase 0 — Contracts and foundation (3 ED)

**Tasks**

1. Freeze the canonical contracts in `packages/shared-types/contracts.js` (JS):
   - `USER_ROLES`, `BOOKING_STATUS`, `PAYMENT_STATUS`, `KYC_STATUS`, `SOCKET_EVENTS`.
   - Zod schemas for auth, booking create, approve, release, arrive, start, checklist, review, complete, payment.
   - Delete or deprecate the orphaned `.ts` files (C-owned).
2. Refactor `packages/shared-utils/booking.js` to accept injected workers/guards while preserving current exports and the 28 tests.
3. Scaffold `apps/api`:
   - `package.json`, Babel decorators, `nest-cli.json`, `.env.example`, ESLint.
   - `main.js`, `app.module.js`, config validation (Zod), request ID, error filter, logging redaction.
   - `/health`, `/ready`, `/openapi.json`.
   - Zod validation pipe + shared error envelope.
4. Scaffold `packages/db`:
   - Migration runner (`scripts/migrate.js`), `schema_migrations`.
   - `0001_extensions.sql` (`postgis`, `pgcrypto`, `citext`), `0002_enums.sql`.
   - `docker-compose.yml` with PostGIS + Redis.
5. Add `packages/api-client/http.js` skeleton (auth, refresh, idempotency, error normalization) and fix the 204 bug.
6. CI: install, lint, unit tests, migrate-from-scratch on a PostGIS service, build, OpenAPI snapshot.
7. Add `"test": "vitest run"` to `apps/customer-app/package.json`.
8. Correct `apps/api/AGENTS.md` (TypeScript → JavaScript) and document the status enum decision.

**Exit criteria**

- `GET /health` → 200; `GET /ready` → 200 with DB/Redis.
- `pnpm --filter @pest-free/db migrate` works on an empty database.
- Contract test proves JS enum == PG enum == API accepted strings.
- Existing 28 frontend tests still pass.

### 12.3 Phase 1 — Identity, profiles, KYC (5 ED)

**Tasks**

1. Tables: `users`, `auth_sessions`, `otp_challenges`, `customer_profiles`, `customer_addresses`, `agency_profiles`, `technician_profiles`, `kyc_records`.
2. Auth module:
   - Customer OTP request/verify, worker password login, agency login (+ optional MFA), admin login + TOTP.
   - Refresh rotation, reuse detection, logout, `/auth/me`.
   - Argon2id, rate limits, lockout.
3. RBAC:
   - `JwtAuthGuard`, `RolesGuard`, `AudienceGuard`, `ScopeGuard`.
   - Decorators: `@Public()`, `@Roles()`, `@CurrentUser()`.
4. Profile modules:
   - Customer profile + addresses.
   - Agency profile/settings.
   - Technician profile + duty state.
5. KYC:
   - Provider adapter (stub/live), hosted-session creation, webhook with signature.
   - `kyc_records` status transitions; no document storage.
   - Agency worker KYC queue + approve/reject (provider verified → owner approved).
6. Audit interceptor for auth and KYC events.
7. Seed: agency, owner, technicians, customers, pending KYC applications.

**Exit criteria**

- All four logins work; a customer token gets 403 on worker routes and vice versa.
- OTP expiry/attempt/lockout tests pass.
- KYC goes `not_submitted → pending → verified → approved/rejected` with audit rows.
- No document number is stored anywhere (schema review + test).

### 12.4 Phase 2 — Catalog, pricing, bookings (6 ED)

**Tasks**

1. Tables: `service_catalog`, `bookings`, `booking_items`, `booking_events`, `idempotency_keys`.
2. Catalog:
   - `GET /catalog/services`, `/catalog/plans`, `/catalog/availability`.
   - Agency service CRUD (price, warranty, offer, active) with audit.
   - Seed from `PEST_TYPES`; add `ants` and one custom service.
3. Pricing service:
   - Load catalog, call `calculateMultiServicePrice` with DB services.
   - Validate plan/property size/dispatch mode.
   - Persist snapshot; reject client-price mismatch.
4. Booking commands:
   - Create (idempotent, maintenance guard, capacity check).
   - Get/list/timeline/cancel.
   - Agency queue (`GET /agency/bookings`).
   - Manual approve with `technicianId` (auto-dispatch is Phase 3).
5. Booking reference generator (`EHC-YYYY-NNNNN`) with a safe sequence.
6. Events: append on every transition; expose timeline.
7. Warranty fields and certificate stub.
8. Negative tests: tampered price, overlapping slot, inactive service, cancel after departure, replay create.

**Exit criteria**

- Customer books; agency sees it; approves with a technician; customer sees `AGENCY_APPROVED`.
- Booking totals match the shared pricing function for single/multi-service, offers, GST.
- Idempotent replay returns the same booking.
- `GET /customers/me/bookings` returns history.

### 12.5 Phase 3 — Dispatch, privacy, field execution (6 ED)

**Tasks**

1. Dispatch:
   - PostGIS candidate query (`ST_DWithin`, `ST_Distance`).
   - Ranking via `scoreAndRankWorkers` (50/35/15) with DB data.
   - Auto-dispatch on approve when `auto_dispatch=true`; manual override.
   - Reassignment and decline.
2. Privacy:
   - `booking_contact_releases` (unique per booking), encrypted snapshot, actor/IP/UA.
   - Projection module for all four views.
   - Worker pre-release view: masked name, proxy phone, locality only, no coords/OTP/PIN.
   - Post-release view: real name/phone/address/coords.
3. Field commands:
   - Accept/decline/ping-owner.
   - Arrive (geofence `ST_DWithin`; configurable).
   - Start OTP (hash, attempts, expiry).
   - Checklist (6 steps) + chemical batch + dosage.
   - Photo presign + attach.
   - Complete work.
4. Review gate:
   - `POST /bookings/:id/reviews` only when `work_completed_at` exists.
   - Completion PIN reveal only when review exists.
   - Complete only with valid PIN.
5. Warranty generation (`warranty_expires_at`, certificate number).
6. Negative tests:
   - Worker cannot read address/phone pre-release.
   - Worker cannot arrive outside geofence.
   - Worker cannot complete without review.
   - Wrong OTP/PIN 5× locks.
   - Replay of start/complete is idempotent.

**Exit criteria**

- Full lifecycle works via API: create → approve → accept → release → arrive → start → checklist/photo → complete work → review → PIN → complete.
- Privacy matrix tests pass for every status.
- No worker response ever contains pre-release PII.

### 12.6 Phase 4 — Payments, earnings, settlements (5 ED)

**Tasks**

1. Tables: `payments`, `worker_earnings`, `worker_payouts`, `agency_settlements`.
2. Payment intent:
   - Create from booking total; stub adapter returns a UPI URI + QR data.
   - Expiry, amount check, idempotency.
3. Webhook:
   - Signature verification, replay rejection, idempotent capture.
   - Update payment + booking `payment_status` + ledger.
4. Cash confirmation by the assigned worker (audited; no client-only `paid=true`).
5. Receipts/invoices:
   - GST breakdown, invoice number, warranty certificate.
   - PDF or signed HTML; stored in object storage.
6. Earnings:
   - `worker_earnings` accrued on completion, available on capture.
   - `GET /worker/earnings` totals (today/week/month).
   - Instant payout request → provider transfer → UTR → settled.
7. Settlements:
   - Weekly batch: gross, 15% platform fee, net.
   - Admin disburse + receipt.
8. Refunds:
   - Admin-only, partial/full, idempotent, ledger reversal.
9. Tests: duplicate webhook, amount mismatch, refund after payout, payout concurrency.

**Exit criteria**

- Paid end-to-end with stub; then sandbox provider.
- Ledger sum equals booking total minus fee.
- Duplicate webhooks do not double-credit.
- Worker payout and agency settlement produce auditable records.

### 12.7 Phase 5 — Realtime, notifications, jobs (5 ED)

**Tasks**

1. Socket.IO gateways with JWT handshake and room authorization.
2. Telemetry ingest, throttle, broadcast, persistence, ETA.
3. BullMQ setup, queues, workers, DLQ, job dashboard (internal).
4. Notification adapters (stub/live) + outbox.
5. Jobs: approval timeout, arrival notice, payment reconcile, warranty expiry, weekly settlement, retention.
6. Admin stream inspector backing API (recent events, throttle, ping).
7. Tests: socket auth, room isolation, reconnect, job retry, dedupe.

**Exit criteria**

- Status change reaches the customer in <1 s in staging.
- A worker cannot subscribe to another booking's room.
- Notifications retry and dedupe; DLQ visible.
- Cron jobs run in staging with dry-run mode.

### 12.8 Phase 6 — Admin kernel, compliance, hardening (6 ED)

**Tasks**

1. `system_config` + Redis cache + `config:changed` broadcast.
2. Enforce kill switches:
   - `maintenance_mode` blocks booking creation.
   - `auto_dispatch` changes approval behavior.
   - `geo_lock_enabled` enforces/skips geofence (audited).
   - `fraud_detection` velocity rules.
   - `webhooks_enabled`, `beta_features`.
3. Admin telemetry/analytics endpoints and CSV exports.
4. Agency KYC approvals, hubs, agency detail.
5. Disputes: create, list, resolve (retreat/refund/reject), SLA metrics.
6. PII vault: masked index, step-up reveal, remask, rotate key, audit export.
7. PostGIS tool: parameterized nearest query, background reindex.
8. Security hardening: dependency audit, secret scan, ZAP baseline, pen-test checklist.
9. Load test (k6): dispatch, telemetry, booking create.
10. Backup/restore drill, runbooks, incident contacts.
11. Retention/deletion jobs; account deletion workflow.

**Exit criteria**

- Every admin toggle has a visible effect on a public route.
- PII reveal requires step-up + reason + audit; default views are masked.
- Security checklist signed off.
- Load targets met in staging.
- Restore drill successful.

### 12.9 Phase 7 — Frontend cutover and mock decommission (5 ED)

**Tasks**

1. `packages/api-client` v2:
   - `http.js`: base URL, auth header, refresh-on-401, error normalization, idempotency key generation.
   - Resource modules: `auth`, `customers`, `bookings`, `agency`, `worker`, `payments`, `admin`.
   - `realtime.js`: Socket.IO client with reconnect.
   - Fix `pushLiveState` or remove it after cutover.
2. Vite proxy: `/api/v1` → `http://localhost:4000` in customer, worker, agency, admin configs; update `dev.mjs` to start the API.
3. Store migration (coordinate with A/B, in this order):
   - Catalog/services (customer + agency + admin).
   - Booking create/track (customer).
   - Worker job lifecycle.
   - Agency approvals/release/KYC/fleet.
   - Admin telemetry/config/PII.
4. Auth UI wiring (currently fake):
   - Customer OTP login.
   - Worker login.
   - Agency login.
   - Admin TOTP login.
5. Feature flag `VITE_DATA_SOURCE=api|mock` so each portal can cut over independently and roll back.
6. Remove the Vite `/api/state` middleware and `.pest-free-live-state.json`; keep a one-release read-only shim if needed.
7. Remove demo shortcuts from production builds; expose them only when `DEMO_MODE=true` via `/config/public`.
8. Playwright E2E across four portals.
9. Update `.ai/`, `docs/TRD.md`, `docs/backend-schema.md`, `docs/Implementation.md`, and `README.md`.

**Exit criteria**

- No runtime read/write of `.pest-free-live-state.json`.
- All four portals operate against the API.
- `npm --prefix apps/customer-app test` passes; API tests pass; `npm run build` passes.
- E2E happy path + privacy negatives pass.

### 12.10 Dependency graph

```mermaid
flowchart LR
  P0[Phase 0<br/>Contracts & foundation] --> P1[Phase 1<br/>Identity & KYC]
  P1 --> P2[Phase 2<br/>Catalog & bookings]
  P2 --> P3[Phase 3<br/>Dispatch & privacy]
  P3 --> P4[Phase 4<br/>Money]
  P3 --> P5[Phase 5<br/>Realtime & jobs]
  P4 --> P6[Phase 6<br/>Admin & hardening]
  P5 --> P6
  P6 --> P7[Phase 7<br/>Cutover]
```

Phase 5 can start in parallel with Phase 4 once Phase 3's status events exist. Phase 6 admin UI endpoints can start in parallel with Phase 5 if staffing allows.

---

## 13. Frontend Cutover Plan (Required, Not Optional)

The backend can be complete and still not visible in the product unless the portals consume it. This section defines the coordination contract.

### 13.1 UI affordances that currently bypass the server

| Portal | Affordance | Current behavior | Required change |
|---|---|---|---|
| Customer | Booking submit | Writes to JSON file | `POST /bookings`; remove client price authority |
| Customer | Start OTP reveal | Local `startOtp` | `GET /bookings/:id/otp` |
| Customer | Review submit | Local flag | `POST /bookings/:id/reviews` |
| Customer | Completion PIN reveal | Local `completionPin` | `GET /bookings/:id/completion-pin` |
| Customer | Confirm payment | Local `customerPaid=true` | `POST /payments/:id/confirm` + webhook |
| Customer | Cancel | Local status | `POST /bookings/:id/cancel` |
| Worker | Accept/navigate | Local status | `POST /worker/jobs/:id/accept` |
| Worker | "Grant Agency Clearance (Simulate Step 1)" | Worker unlocks own PII | **Remove from production UI**; agency-only endpoint |
| Worker | Arrive | Button only | `POST /worker/jobs/:id/arrive` with GPS |
| Worker | Start OTP | Local compare | `POST /worker/jobs/:id/start` |
| Worker | Checklist/photo | Local flags | `POST …/checklist`, `POST …/photo`, `POST …/complete-work` |
| Worker | Complete PIN | Local compare | `POST …/complete` |
| Worker | Earnings/payout | Local arithmetic | `GET /worker/earnings`, `POST /worker/payouts/instant` |
| Agency | Assign Tech | Toast only | `POST /agency/bookings/:id/approve` |
| Agency | Release Contact | Missing | New button + `POST /agency/bookings/:id/release-contact` |
| Agency | KYC approve/reject | Local arrays | `POST /agency/kyc/applications/:id/approve|reject` |
| Agency | Client directory | Static array | `GET /agency/clients` |
| Agency | Chemical stock | Static bars | `GET/PATCH /agency/inventory` |
| Agency | Settings | Local toggles | `PATCH /agency/settings` |
| Agency | Analytics | Static | `GET /agency/analytics/*` |
| Admin | Telemetry/fleet | Static | `GET /admin/telemetry/*` |
| Admin | Agency KYC | Local arrays | `GET/POST /admin/agencies/*` |
| Admin | Disputes | Local arrays | `GET/POST /admin/disputes/*` |
| Admin | Financials | Local arrays | `GET /admin/financials/summary`, settlements |
| Admin | System config | Local toggles | `GET/PUT /admin/system/config` |
| Admin | PII vault | Plaintext Aadhaar | Masked index + step-up reveal; remove plaintext |
| Admin | PostGIS tool | Renders SQL text | Parameterized API call |
| Admin | Socket inspector | Local log | `GET /admin/telemetry/streams` + WS |
| Auth | All logins | Hardcoded `isAuthenticated=true` | Real login screens + token storage |

**Ownership:** C owns the API; A owns agency/admin wiring; B owns customer/worker wiring. No owner crosses boundaries.

### 13.2 Cutover rules

1. **Contract first:** A/B build against Zod schemas in `packages/shared-types`; no local shapes.
2. **Per-portal flag:** `VITE_DATA_SOURCE=api` switches one portal at a time.
3. **No UI redesign:** Wire handlers and data sources only. Preserve colors, layout, copy, and routes.
4. **Optimistic UI is allowed** for status changes, but the server response is authoritative; on 409, refetch and show the server status.
5. **Remove demo shortcuts from production** (`import.meta.env.PROD` or a public config flag). Keep them for sales demos under `DEMO_MODE`.
6. **Dual-run window:** For one release, both `/api/state` and `/api/v1` exist. The mock is read-only for the API; the API never writes the JSON file.
7. **Rollback:** Flipping `VITE_DATA_SOURCE=mock` restores the old behavior until the mock is deleted.

---

## 14. Test Strategy & Quality Gates

### 14.1 Test pyramid

| Layer | Tool | What it proves |
|---|---|---|
| Unit | Vitest | Pricing parity, state guards, projections, OTP/PIN hashing, payout math, config validation |
| Integration | Vitest + Testcontainers/PostGIS + Redis | SQL, PostGIS dispatch, transactions, idempotency, tenant scoping, webhook signatures |
| Contract | Vitest + Zod + OpenAPI snapshot | JS enums == PG enums == API; no breaking response changes |
| E2E API | Supertest | Full lifecycle and negative privacy paths |
| E2E UI | Playwright | Four portals against the API; existing visual flows unchanged |
| Security | ZAP baseline, `npm audit`, secret scan | OWASP basics, dependency risk, leaked secrets |
| Load | k6 | Dispatch, telemetry, booking creation at target rates |

### 14.2 Mandatory negative tests

1. Worker requests `GET /worker/jobs/:id` before release → no address/phone/coords in the JSON.
2. Worker calls `POST /worker/jobs/:id/arrive` 2 km away → `422 GEOFENCE_FAILED`.
3. Worker calls `POST /worker/jobs/:id/complete` with a valid PIN but no review → `409 REVIEW_REQUIRED`.
4. Customer requests completion PIN before review → `409 REVIEW_REQUIRED`.
5. Wrong OTP 5 times → `423/422 OTP_LOCKED`; correct OTP then fails.
6. Replay `POST /bookings` with the same key → same booking, no duplicate.
7. Replay `POST /payments/webhooks/razorpay` → one capture, one ledger row.
8. Agency A requests Agency B's booking → `404`/`403`.
9. Customer A requests Customer B's booking → `404`.
10. Admin requests PII without step-up → `403`.
11. Maintenance mode → booking create `503`, tracking still works.
12. Client sends a forged total → server total stored; tamper audit entry.

### 14.3 CI gates

```text
install → lint → unit → migrate-from-scratch → integration → contract
→ build API → build 4 portals → OpenAPI diff → security audit → E2E (staging)
```

- No merge without green CI.
- Migration files require C review.
- Contract changes require a version bump and a frontend PR reference.
- Coverage targets: domain/services ≥ 85%, overall ≥ 75%.

### 14.4 Definition of Done (per phase)

- Code + tests + migration + seed.
- OpenAPI updated.
- Audit events emitted.
- `.ai/progress.md` updated.
- No PII in logs (spot-check).
- Rollback path documented.
- Frontend owner notified of contract changes.

---

## 15. Risks, Assumptions & Decisions Required

### 15.1 Decisions required before Phase 0/1

| ID | Decision | Options | Recommendation | Blocks |
|---|---|---|---|---|
| D1 | Framework flavour | NestJS in JS (Babel) vs Fastify JS | **NestJS JS** to match docs; fallback Fastify | Phase 0 |
| D2 | Payment + payout provider | Razorpay/RazorpayX vs Cashfree | **Razorpay** (UPI + payouts in one vendor) | Phase 4 |
| D3 | KYC provider | DigiLocker vs Signzy vs Karza | **Signzy/Karza** for hosted flow + webhook; DigiLocker only for Aadhaar | Phase 1 live |
| D4 | Messaging provider | Gupshup/Twilio/Interakt + MSG91/SES | Pick one BSP + one SMS + one email | Phase 5 live |
| D5 | Multi-agency/zones | Single-agency vs Hyderabad zones | **Single-agency now**; schema ready | Phase 2 schema |
| D6 | Frontend wiring permission | Who edits mock buttons | A for agency/admin, B for customer/worker; C provides contracts | Phase 7 |
| D7 | Deployment target | Single VPS vs managed (Railway/Render/AWS) | Managed Postgres + container host | Phase 6 |
| D8 | Demo mode | Keep sales demo shortcuts? | Yes, **server-gated** `DEMO_MODE`, never in production | Phase 7 |
| D9 | Payout split | 15% platform + 55% worker + 30% agency (current UI) | Config-driven, default 15/55/30 | Phase 4 |
| D10 | GST/invoice entity | Legal name, GSTIN, invoice series, place of supply | Finance input needed | Phase 4 |
| D11 | Worker sees real customer phone after release? | Real vs proxy only | Real after release (matches UI); customer always sees proxy | Phase 3 |

### 15.2 Assumptions

1. Single-agency scope remains; `agency_id` is still modeled.
2. The canonical status enum is the running code enum.
3. Pure JavaScript is non-negotiable.
4. Bengaluru is the launch city; currency is INR; GST is 18%.
5. The existing 28 frontend tests must keep passing.
6. UI colors, copy, routes, and layout must not change during wiring.
7. KYC documents are handled entirely by the provider.
8. A single backend engineer owns C's scope; A/B handle their portals.

### 15.3 Risk register

| Risk | Sev | Likelihood | Mitigation |
|---|---|---|---|
| Client-side PII leak persists if frontend keeps using the JSON file | Critical | High | Phase 3 projection + Phase 7 mock deletion; gating flag |
| Status enum mismatch | Critical | High | Phase 0 contract freeze + contract test |
| Agency/admin buttons remain mock after backend ships | High | High | Explicit frontend workstream + acceptance criteria per portal |
| Demo shortcuts break when real rules land | High | Medium | `DEMO_MODE` simulation endpoints + UI flag |
| Payment/KYC vendor lead time | High | Medium | Adapter pattern + stubs; start vendor onboarding in Phase 0 |
| WhatsApp template approval delay | Medium | High | Start BSP onboarding early; SMS/email fallback |
| PostGIS availability on managed DB | Medium | Low | Verify provider before Phase 2; fallback to `cube`/haversine with a documented limitation |
| Single-booking UI assumptions | Medium | Medium | API is multi-booking; UI list views must be updated in Phase 7 |
| Admin isolation regressions in single-port dev | High | Medium | Production separate origin; CI check that admin is not linked |
| Migration/backfill errors | Medium | Medium | Expand/contract, staging rehearsal, backups |
| Scope creep from multi-agency plan | High | Medium | Written decision D5; defer to a separate phase |
| No backend engineer availability | High | Medium | Phase 0-3 can be contracted; contracts/tests make handoff safe |

### 15.4 Out of scope

- Multi-agency marketplace, bidding, zone capacity overflow.
- Cryptocurrency or non-INR rails.
- Paid SMS/IVR beyond WhatsApp/SMS/email.
- Native mobile packaging (Capacitor/React Native).
- Route optimization with paid map providers (optional later).
- LLM training or autonomous decision-making for pricing/safety.
- Rebuilding the agency/admin UI.

---

## 16. Definition of Done (Project)

A release is "backend complete" when:

1. All four portals authenticate against their own role space and cannot use another role's token.
2. A customer can book, pay, track, review, and retrieve a warranty entirely through the API.
3. A worker never receives real customer contact before the agency's second release, verified by a negative API test.
4. A worker cannot start without a valid OTP, complete without a review, or complete with an invalid PIN.
5. Prices, GST, discounts, and payouts are computed server-side from the database.
6. Agency and admin mutations persist, are scoped, and are audited.
7. Kill switches have real effects; maintenance mode blocks bookings but not tracking.
8. Payments and payouts are idempotent and reconciled.
9. Socket.IO propagation is under one second; telemetry is throttled and retained for 30 days.
10. The mock file and Vite middleware are gone.
11. `npm --prefix apps/customer-app test` and `npm run build` pass; API unit/integration/E2E suites pass.
12. Security checklist and backup restore drill are signed off.
13. `.ai/progress.md`, `.ai/activeContext.md`, `docs/TRD.md`, `docs/backend-schema.md`, and `README.md` reflect reality.

---

## Appendix A — UI Trigger → Endpoint Traceability

### Customer portal

| UI action | Endpoint |
|---|---|
| Profile verification / login | `POST /auth/customer/otp`, `POST /auth/customer/verify` |
| Capture GPS pin | Client-only; coords sent in `POST /bookings` |
| Smart quote recommendation | `POST /ai/quote` (or local deterministic) |
| Confirm & Book Treatment | `POST /bookings` |
| Track screen load | `GET /bookings/:id` + `/tracking` socket |
| Cancel booking | `POST /bookings/:id/cancel` |
| Reveal start OTP | `GET /bookings/:id/otp` |
| Submit review | `POST /bookings/:id/reviews` |
| Reveal completion PIN | `GET /bookings/:id/completion-pin` |
| Open UPI QR | `POST /payments/intents`, `GET /payments/intents/:id` |
| Confirm payment | `POST /payments/:id/confirm` |
| History | `GET /customers/me/bookings` |
| Warranty certificate | `GET /bookings/:id/warranty` |
| Rebook | Client prefill + `POST /bookings` |

### Worker portal

| UI action | Endpoint |
|---|---|
| Duty toggle | `PATCH /worker/me/duty` |
| Job list | `GET /worker/jobs` |
| Continue & Navigate | `POST /worker/jobs/:id/accept` |
| Decline & Release | `POST /worker/jobs/:id/decline` |
| Ping agency for release | `POST /worker/jobs/:id/ping-owner` |
| I Have Arrived | `POST /worker/jobs/:id/arrive` |
| Verify Start OTP | `POST /worker/jobs/:id/start` |
| Safety checklist | `POST /worker/jobs/:id/checklist` |
| After-treatment photo | `POST /uploads/presign` + `POST /worker/jobs/:id/photo` |
| Complete My Work | `POST /worker/jobs/:id/complete-work` |
| Verify Completion PIN | `POST /worker/jobs/:id/complete` |
| Payment QR / confirm cash | `GET /payments/intents/:id`, `POST /payments/:id/confirm` |
| Earnings | `GET /worker/earnings` |
| Instant payout | `POST /worker/payouts/instant` |
| Route history | `GET /worker/jobs?status=completed` |
| Safety assistant | `POST /ai/safety` |

### Agency portal

| UI action | Endpoint |
|---|---|
| Sign in | `POST /auth/agency/login` |
| Assign Tech | `POST /agency/bookings/:id/approve` |
| Release Contact | `POST /agency/bookings/:id/release-contact` |
| Approve/reject worker KYC | `POST /agency/kyc/applications/:id/approve|reject` |
| Add technician | `POST /agency/technicians` |
| Fleet filters/search | `GET /agency/technicians` |
| Technician detail | `GET /agency/technicians/:id` |
| Client directory | `GET /agency/clients` |
| Warranty register | `GET /agency/warranties` |
| Chemical stock | `GET/PATCH /agency/inventory` |
| Services editor | `GET/PATCH/POST/DELETE /agency/services` |
| Settings | `PATCH /agency/settings` |
| Analytics | `GET /agency/analytics/*` |
| Route ping | `POST /agency/technicians/:id/ping` |

### Admin portal

| UI action | Endpoint |
|---|---|
| Root login | `POST /auth/admin/login` |
| Telemetry overview | `GET /admin/telemetry/overview` |
| Fleet table | `GET /admin/telemetry/fleet` |
| CSV export | `GET /admin/exports/:entity.csv` |
| Agency KYC approve/reject | `GET /admin/agencies`, `POST /admin/agencies/:id/approve|reject` |
| Disputes | `GET/POST /admin/disputes/*` |
| Financials | `GET /admin/financials/summary`, `GET/POST /admin/settlements/*` |
| Services audit | `GET /admin/services` |
| System config | `GET/PUT /admin/system/config` |
| Flush cache | `POST /admin/system/flush-cache` |
| PII vault | `GET /admin/pii/records`, `POST /admin/pii/:entity/:id/reveal`, `POST .../remask`, `POST /admin/pii/rotate-key` |
| Audit dossier | `GET /admin/audit-logs/export` |
| Socket inspector | `GET /admin/telemetry/streams`, `POST /admin/streams/*`, `/admin` socket |
| PostGIS tool | `GET /admin/postgis/nearest`, `POST /admin/postgis/reindex` |

---

## Appendix B — Target File Tree

```text
apps/api/
├── package.json
├── babel.config.cjs
├── nest-cli.json
├── .env.example
├── src/
│   ├── main.js
│   ├── app.module.js
│   ├── config/            env.js, config.module.js, constants.js
│   ├── common/            guards/, decorators/, filters/, interceptors/, pipes/, errors.js
│   ├── database/          pool.js, transaction.js, repositories/
│   ├── modules/
│   │   ├── auth/          controller, service, otp, sessions, totp
│   │   ├── customers/     controller, service, addresses
│   │   ├── agencies/      controller, service, settings, kyc
│   │   ├── technicians/   controller, service, onboarding, duty
│   │   ├── catalog/       controller, service, pricing
│   │   ├── bookings/      controller, service, state-machine, projections, events
│   │   ├── dispatch/      controller, service, postgis
│   │   ├── privacy/       release.service, projections
│   │   ├── payments/      controller, service, providers/
│   │   ├── payouts/       controller, service, settlements
│   │   ├── reviews/       controller, service
│   │   ├── notifications/ service, providers/, templates/
│   │   ├── telemetry/     service, eta
│   │   ├── admin/         controller, service, pii, config, disputes
│   │   ├── ai/            quote, safety
│   │   ├── uploads/       presign
│   │   └── health/        health, ready, metrics
│   ├── realtime/          tracking.gateway.js, dispatch.gateway.js, admin.gateway.js
│   ├── jobs/              processors/, queues.js, scheduler.js
│   └── seed/              dev-seed.js
└── test/                  unit/, integration/, e2e/, contract/

packages/db/
├── package.json
├── migrations/
│   ├── 0001_extensions.sql
│   ├── 0002_enums.sql
│   ├── 0003_users.sql
│   ├── ...
│   └── 0027_indexes.sql
├── seeds/                 001_dev_seed.js
├── scripts/               migrate.js, seed.js, reset.js
└── README.md

packages/shared-types/
├── package.json
├── contracts.js           enums, roles, socket events
├── schemas.js             Zod request/response schemas
└── index.js

packages/api-client/
├── package.json
├── index.js
├── http.js
├── realtime.js
└── resources/             auth.js, bookings.js, agency.js, worker.js, payments.js, admin.js
```

---

## Appendix C — Seed Data for Local Development and Demos

| Entity | Seed |
|---|---|
| Agency | EcoPest Solutions, Bengaluru hub (`12.9716, 77.5946`), 15 km radius |
| Owner | `agency@ecopest.com` / dev password |
| Technicians | Arjun Sharma (verified, on duty), Deepak Yadav (verified, on duty), Suresh Patil (pending KYC), Fatima Shaikh (suspended) |
| Customers | Aarav Sharma (Jayanagar), Meera Venkatesh (Indiranagar), Rohan Kulkarni (Koramangala) |
| Services | All 7 from `PEST_TYPES` + "Ant Eradication" custom; 3 with active offers |
| Chemicals | 6 batches across Deltamethrin, Imidacloprid, Fipronil, Bromadiolone |
| Bookings | 1 per status, plus 2 completed for history/warranty |
| Payments | 1 captured UPI, 1 pending, 1 cash |
| Payouts | 2 settled, 1 requested |
| Settlements | 1 current batch, 1 disbursed |
| Disputes | 2 open (old customer + new customer) |
| Config | `maintenance_mode=false`, `auto_dispatch=true`, `geo_lock_enabled=true`, `geo_fence_radius_m=500`, `owner_approval_timeout_min=15`, `payout_split={platform:15,worker:55,agency:30}` |
| Demo accounts | Password `demo1234`; fixed demo OTP/PIN only when `DEMO_MODE=true` |

---

## Appendix D — Suggested Calendar (One Backend Engineer)

| Week | Focus | Milestone |
|---|---|---|
| 1 | Phase 0 + start Phase 1 | API boots, schema migrates, contracts frozen |
| 2 | Phase 1 + start Phase 2 | Four logins, KYC, catalog |
| 3 | Phase 2 + start Phase 3 | Booking + pricing complete |
| 4 | Phase 3 | **MVP demo: secure end-to-end without money** |
| 5 | Phase 4 | Payments, ledger, payouts |
| 6 | Phase 5 + start Phase 6 | Realtime, notifications, jobs |
| 7 | Phase 6 | Admin kernel, security, load test |
| 8 | Phase 7 + buffer | Cutover, mock removed, docs |
| 9-10 | Buffer / hardening / vendor sandbox | Production readiness |

---

## Appendix E — Immediate Next Actions (First 10 Working Days)

1. **Decide D1** (NestJS JS vs Fastify) and record it in `docs/adr/0001-backend-framework.md`.
2. Freeze `packages/shared-types/contracts.js` + `schemas.js`; delete orphaned `.ts` files.
3. Correct `apps/api/AGENTS.md` (TypeScript → JavaScript) and `docs/TRD.md`.
4. Add `"test": "vitest run"` to `apps/customer-app/package.json`; run the 28 tests.
5. Scaffold `apps/api` + `/health` + `/ready` + error envelope + request ID.
6. Add `packages/db` migration runner + `0001`/`0002`; verify `postgis` and `pgcrypto`.
7. Add `docker-compose.yml` (PostGIS + Redis) and `.env.example`.
8. Implement `users`, `auth_sessions`, `otp_challenges`, and customer OTP auth.
9. Implement agency/worker/admin login and the audience guard.
10. Write the first negative test: a customer token cannot call a worker route, and a worker token receives no customer address before release.

---

*End of plan. This document is intentionally implementation-oriented: every phase has an exit gate, every UI action has an endpoint, and every security invariant has a negative test.*
