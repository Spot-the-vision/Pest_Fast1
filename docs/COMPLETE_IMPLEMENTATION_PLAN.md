# Easy HiCare — Complete Implementation Plan

**Version:** 1.0 — Proposed  
**Date:** 1 November 2026  
**Status:** Planning only. No application code has been changed by this document.  
**Sources of record:**

- [`docs/BACKEND_IMPLEMENTATION_PLAN.md`](./BACKEND_IMPLEMENTATION_PLAN.md) — referenced as **BIP**.
- [`docs/FRONTEND_AUDIT_REPORT.md`](./FRONTEND_AUDIT_REPORT.md) — referenced as **FAR**.

**Supporting constraints:** `AGENTS.md`, `rules.md`, `.ai/projectbrief.md`, `.ai/systemPatterns.md`, `.ai/techContext.md`.  
**Scope:** four portals, `apps/api`, `packages/db`, `packages/shared-types`, `packages/api-client`, and the cutover from the JSON-file mock to the API.  
**Out of scope:** UI redesign, brand changes, TypeScript migration, multi-agency marketplace, native mobile packaging, new vendors beyond the decisions listed in §3.

---

## 0. How to Use This Plan

This is a synthesis, not a third opinion. It does not add product scope.

1. Every work item is traceable to a **FAR finding ID** (P0-1…P0-8, H1…H19, R1…R7, A1…A8) or a **BIP section** (phase, endpoint, table, invariant).
2. Every endpoint, table, status, socket event, and job named here already exists in BIP. No new API surface is invented.
3. Where BIP and FAR disagree, the disagreement is listed in §3 and resolved by an explicit decision. It is not silently averaged.
4. Anything not specified in either document is marked **Decision required** or **TBD**, not assumed.
5. The UI is frozen: layout, brand colors (`#003527`, `#F8E7C9`), font sizes, line heights, button copy, route URLs, and existing feature behavior MUST NOT change during remediation or wiring. This is the root `AGENTS.md` golden rule and BIP §13.2 rule 3.

### 0.1 “Contained” versus “closed”

This distinction is essential because the frontend P0 findings cannot all be fixed before the backend exists.

| Term | Meaning | Example |
|---|---|---|
| **Contained** | The production build no longer exposes the vulnerability or performs the fake action. The flow may intentionally stop until the server exists. | Remove the worker “Grant Agency Clearance” button and all worker-side `contactUnlocked` writes. |
| **Closed** | A server-owned rule, projection, or signed event enforces the invariant, with a negative test. | `POST /agency/bookings/:id/release-contact` is the only transition to `ON_THE_WAY`; a worker request without a release row gets `403 CONTACT_NOT_RELEASED`. |

A P0 is not “done” after containment. It is done only when the closure phase lands and its acceptance test passes. §7 and Appendix A track both states.

---

## 1. Executive Summary

### 1.1 Current state

The four portals are functional **demo frontends**. The production build succeeds and the 28 pure-JavaScript tests pass, but the product is not safe to expose:

- `apps/api` contains only `AGENTS.md`; `packages/db` contains only `README.md`. No backend, database schema, Redis, or Socket.IO dependency exists. `[BIP §0, §2.1; verified 2026-11-01]`
- The only “backend” is a Vite middleware that reads and writes one JSON file, `.pest-free-live-state.json`, with wildcard CORS and an unauthenticated reset endpoint. `[BIP §2.2; FAR P0-3]`
- All four portals are effectively unauthenticated, and `/admin` is reachable from the customer host. `[FAR P0-1]`
- The customer bundle contains the admin, agency, and worker portal code. `[FAR P0-2]`
- OTPs, completion PINs, addresses, and phone numbers are hardcoded or stored in plaintext. `[FAR P0-3]`
- A worker can self-grant the owner’s second permission and can auto-fill the customer’s OTP/PIN. `[FAR P0-4, P0-5]`
- Review, completion, and payment gates are client-side and can be reordered or bypassed. `[FAR P0-6]`
- KYC PII is hardcoded in client source, and the claimed PII audit trail does not exist. `[FAR P0-7]`
- Payments and payouts are simulated, and customer/worker screens use different hardcoded UPI VPAs. `[FAR P0-8]`
- Styling for customer, agency, and admin depends on the runtime Tailwind CDN; “live” tracking and ETA are simulations. `[FAR H15, H19]`

### 1.2 Target state

The target is defined by BIP, not by this document:

- Four isolated portals talking only to `apps/api` at `/api/v1`. `[BIP §4.1, §6.1]`
- NestJS in pure JavaScript (or the approved Fastify fallback), PostgreSQL 16 + PostGIS 3.4, Redis 7, BullMQ, Socket.IO, S3-compatible storage, KMS/envelope encryption. `[BIP §4.1, §4.6, §4.7]`
- Server-authoritative pricing, status, OTP/PIN, privacy release, payments, and payouts. `[BIP §4.3–§4.5, §7]`
- 27 domain tables, approximately 110 route handlers (about 55 in the MVP cut), 11 Socket.IO events, and the jobs listed in BIP §9.3. `[BIP §5.1, §6.3, §9.2, §9.3]`
- One canonical booking status enum: `BOOKING_PLACED → AGENCY_APPROVED → TECHNICIAN_ACCEPTED → ON_THE_WAY → ARRIVED → IN_PROGRESS → COMPLETED`, with `CANCELLED` from the first three. `[BIP ADR-01; FAR H1]`
- A phased cutover with `VITE_DATA_SOURCE=api|mock`, so no portal has to switch in one release. `[BIP §13.2]`

### 1.3 Delivery strategy

Two tracks run in parallel:

1. **Frontend containment** starts immediately. It removes the exploitable surfaces, fake money, and demo bypasses without waiting for the backend. It intentionally makes some demo paths incomplete; that is the correct failure mode. `[FAR §8 Phase 0]`
2. **Backend critical path** starts once D1 and CR-2 are decided: contracts/foundation → identity/KYC → catalog/bookings → dispatch/privacy/field → money → realtime → admin/hardening → cutover. `[BIP §12]`

The frontend then closes each P0 against the server phase that owns it. No big-bang cutover. No portal is “finished” until its API wiring and negative tests pass.

### 1.4 Effort and timing (copied, not re-estimated)

| Track | Documented effort | Source |
|---|---|---|
| Backend, Phases 0–7 | **41 engineer-days base**, about **49 with a 20% buffer**; about 8–10 weeks for one engineer, about 6 weeks with two backend engineers from Phase 4 | BIP §12.1, Appendix D |
| Frontend remediation, Phases 0–3 | **8.5–15 engineer-days** (0.5–1 + 3–5 + 2–4 + 3–5) | FAR §8 |
| MVP cut | Backend Phases 0–3, about **20 engineer-days** | BIP §12.1 |

These are not additive: frontend containment overlaps backend Phases 0–1, and frontend consolidation can run in parallel with backend Phases 2–6. The reference calendar in §9 is derived from BIP Appendix D and is not a commitment.

---

## 2. Baseline

### 2.1 Verified facts

| Fact | Evidence | Consequence |
|---|---|---|
| All four Vite builds succeed | FAR §2; BIP §2.1 | Keep `npm run build` green at every phase |
| 28/28 Vitest tests pass with `npx vitest run` | FAR §2; BIP §2.1 | These tests are a regression gate for every contract/pricing change |
| `npm --prefix apps/customer-app test` fails with `Missing script: "test"` | FAR §2 | Add the script in Phase A/B before claiming CI coverage |
| Root `npm test`, `npm run lint`, and `npm run typecheck` execute zero real tasks | FAR §2, §7 | Replace the no-op scripts before Phase B’s CI gate |
| `apps/api` has no source; `packages/db` has no schema/migrations | BIP §0, §2.1; verified 2026-11-01 | Backend is greenfield, not a refactor |
| The mock backend is one JSON file with wildcard CORS and unauthenticated reset | BIP §2.2; FAR P0-3 | Replace it; do not extend it |
| Customer, agency, and admin build with runtime Tailwind CDN; worker uses precompiled CSS | FAR H15 | Styling is a release risk and a pipeline inconsistency |
| The customer build emits admin/agency/worker chunks | FAR P0-2 | Portal isolation is a build concern, not only a routing concern |
| `packages/shared-types` contains both `index.js` mocks and orphaned `.ts` files | BIP §2.1; verified 2026-11-01 | BIP is correct; FAR R2 is incomplete. C removes the `.ts` files in Phase B |
| `docs/Implementation.md` is a 2-week prototype plan | Read 2026-11-01 | It is stale relative to BIP’s 41-ED plan; mark it superseded |

### 2.2 What is healthy and must be preserved

- The production build and the 28 pure-function tests pass. `[FAR §1.2]`
- Pricing, booking transitions, dispatch scoring, recommendations, and safety answers are separated from UI and are testable. `[FAR §1.2; BIP §2.1]`
- The brand token set is consistent across portals; no brand change is required. `[FAR §1.2]`
- `RadarMap`/Leaflet and the OTP/PIN screens express the intended flow; the problem is that the flow is not authoritative. `[FAR §1.2]`
- The canonical status enum already matches the running UI and tests, so the backend should adopt it rather than invent a new one. `[BIP ADR-01]`

### 2.3 What does not exist

- No API process, no database, no migrations, no seed, no Redis, no Socket.IO, no BullMQ, no object storage, no payment/KYC/messaging adapter. `[BIP §0, §2.1]`
- No server-issued session, role claim, refresh rotation, or RBAC guard. `[BIP §8.1; FAR P0-1]`
- No server-side pricing, OTP/PIN verification, privacy release, review gate, payment ledger, or payout. `[BIP §7; FAR P0-3–P0-8]`
- No real worker GPS stream; tracking is interpolated client-side. `[FAR H19]`
- No E2E suite, no working lint, no CI that executes the existing tests. `[FAR §7]`

---

## 3. Decisions and Document Corrections

Nothing in §6 may start until the blocking decisions below are recorded. Each decision gets an ADR or a dated note in `docs/adr/` or `.ai/activeContext.md`.

### 3.1 Decisions already listed in BIP

| ID | Decision | Options | BIP recommendation | Blocks |
|---|---|---|---|---|
| D1 | Framework flavour | NestJS in JavaScript (Babel decorators) vs Fastify JS | **NestJS JS**; Fastify fallback | Phase B (BIP Phase 0) |
| D2 | Payment + payout provider | Razorpay/RazorpayX vs Cashfree | **Razorpay** (UPI + payouts) | Phase F (BIP Phase 4); vendor onboarding can start earlier |
| D3 | KYC provider | DigiLocker vs Signzy vs Karza | **Signzy/Karza** hosted flow + webhook | Phase C live (BIP Phase 1) |
| D4 | Messaging providers | One BSP + one SMS + one email | Gupshup/Twilio/Interakt + MSG91/Kaleyra + SES/Postmark/Resend | Phase G live (BIP Phase 5) |
| D5 | Multi-agency/zones | Single-agency vs Hyderabad zones | **Single-agency now**; schema keeps `agency_id` | Phase D schema (BIP Phase 2) |
| D6 | Frontend wiring ownership | Who edits mock buttons | **A** agency/admin, **B** customer/worker, **C** contracts | Phase B onward |
| D7 | Deployment target | Single VPS vs managed | Managed Postgres + container host | Phase H (BIP Phase 6) |
| D8 | Demo mode | Keep sales-demo shortcuts? | **Yes, server-gated `DEMO_MODE`**, never in production | Phase A |
| D9 | Payout split | 15% platform + 55% worker + 30% agency | Config-driven, default 15/55/30 | Phase F |
| D10 | GST/invoice entity | Legal name, GSTIN, invoice series, place of supply | Finance input required | Phase F |
| D11 | Worker sees real customer phone after release? | Real vs proxy only | **Real after release**; customer always sees proxy | Phase E (BIP Phase 3) |

### 3.2 Decisions surfaced by cross-reading the two documents

These are not in BIP’s D1–D11 list. They are real conflicts or gaps that must be resolved before the affected phase.

| ID | Conflict / gap | Why it matters | Recommendation | Blocks |
|---|---|---|---|---|
| **CR-1** | **Completion/payment ordering.** FAR P0-6 recommends `work_completed → review_submitted → pin_verified → payment_captured → completed`. BIP ADR-02 and §7.1 define `COMPLETED` immediately after PIN verification, with `CONFIRM_PAYMENT` allowed from `COMPLETED`. | Implementing both would create two incompatible state machines and break cash jobs, which BIP explicitly supports. | **Adopt BIP’s 8-status model**: `COMPLETED` requires `work_completed_at`, `review_submitted_at`, and PIN verification. Keep `payment_status` separate. Make earnings **available** only after capture; prepaid jobs may capture before completion, cash jobs may complete with `payment_status=PENDING` and settle after. If the business requires prepaid-only completion, change BIP §7.1 and add an explicit guard; do not add a ninth status silently. | Phase E/F |
| **CR-2** | **Package manager.** Root `packageManager` says `pnpm@9.0.0`; both `package-lock.json` and `pnpm-lock.yaml` exist; `AGENTS.md` commands use `npm`; the Windows shell blocks `npm.ps1`/`pnpm.ps1`. BIP commands use pnpm. | Two lockfiles and two command surfaces will make CI and onboarding nondeterministic. | **Choose one before Phase B.** Recommended: **npm** to match `AGENTS.md` and the existing Windows workflow, then delete `pnpm-lock.yaml`; or choose pnpm and rewrite every documented command and CI step. Do not keep both. | Phase B |
| **CR-3** | **Pre-backend auth gate.** FAR P0-1 requires auth, but real sessions arrive in Phase C. | Phase A must not leave “any credentials accepted” in place while waiting for the API. | **Production builds fail closed**: no portal renders, and no credential is accepted, until `/auth/me` exists. Allow a dev-only `VITE_DEMO_MODE` credential that is stripped from production builds. Never ship prefilled credentials. | Phase A |
| **CR-4** | **`typecheck` vs zero-TypeScript.** FAR §10 says `npm run typecheck` must execute real tasks; root `AGENTS.md` and BIP §4.6 forbid TypeScript and `tsconfig.json`. | A JS-only repo cannot run a meaningful `tsc` typecheck without a config, and BIP explicitly forbids one. | **Remove `typecheck` from the root scripts and from the frontend DoD**; remove the root `typescript` dependency if confirmed unused. Rely on lint, Vitest, Zod runtime validation, and contract tests. If JSDoc + `tsc --checkJs` is wanted later, it needs a separate approved decision and a config, which contradicts BIP §4.6 today. | Phase B |
| **CR-5** | **Agency approve phase mismatch.** BIP §6.3 marks `POST /agency/bookings/:id/approve` as Phase 3, but BIP §12.4 Phase 2 requires “manual approve with a technician” and the Phase 2 exit gate includes agency approval. | Building Phase 2 without approval leaves the core booking flow untestable. | **Implement manual approve/assign in Phase D (BIP Phase 2).** Move only auto-dispatch, contact release, and reassignment to Phase E (BIP Phase 3). Update the BIP endpoint matrix. | Phase D |
| **CR-6** | **Job count mismatch.** BIP TL;DR says 8 background jobs; BIP §9.3 lists 9 rows. | Capacity planning and the admin queue-depth view would be wrong. | **Use the §9.3 list (9 jobs)** and correct the TL;DR. | Phase G |
| **CR-7** | **Stale prototype plan.** `docs/Implementation.md` describes a 1–2 week build and “already scaffolded” shared types. | It conflicts with the 41-ED plan and could be mistaken for current guidance. | Mark it **superseded** and link to this plan and BIP. Do not execute it. | Immediate |

### 3.3 Documentation corrections (no decision needed)

| # | Correction | Evidence | Action |
|---|---|---|---|
| C-1 | FAR R2 says `packages/shared-types` contains only mock arrays. It also contains `agency.ts`, `booking.ts`, `customer.ts`, `worker.ts`, `mock.ts`, and `index.ts`. | Verified 2026-11-01; BIP §2.1 | BIP is correct. C deletes the `.ts` files in Phase B. |
| C-2 | BIP TL;DR says 8 jobs; §9.3 lists 9. | BIP §0 vs §9.3 | Use 9; see CR-6. |
| C-3 | BIP endpoint matrix marks agency approve Phase 3, while Phase 2 exit requires it. | BIP §6.3 vs §12.4 | See CR-5. |
| C-4 | `docs/Implementation.md` is a stale 2-week plan. | Read 2026-11-01 | See CR-7. |
| C-5 | `AGENTS.md` documents `node dev.mjs customer|admin|agency|worker`, but `dev.mjs` starts the unified customer host unless the argument is a port. | FAR §7.7 | Fix the documentation or the CLI in Phase A/I; do not rely on the multi-port commands today. |

---

## 4. Target Architecture and Non-Negotiable Invariants

### 4.1 Runtime topology

The architecture is copied from BIP §4.1. No new component is introduced.

```text
Customer :3000 ─┐
Worker   :5176 ─┼── HTTPS /api/v1 ──► API :4000 (D1) ──► PostgreSQL 16 + PostGIS 3.4
Agency   :5175 ─┤                         │                  Redis 7
Admin    :5174 ─┘                         ├── BullMQ workers ──► payment / KYC / WhatsApp / SMS / email
   (separate production origin)           ├── Socket.IO (/tracking, /dispatch, /admin)
                                           ├── S3-compatible object storage
                                           └── KMS / AES-256-GCM envelope keys
```

Rules:

1. Portals never access the database directly. `[BIP §4.1 rule 1]`
2. `packages/shared-types` is the only source of request/response shapes and enums. `[BIP §4.1 rule 2]`
3. The API is authoritative for pricing, status, OTP/PIN, privacy, payments, and payouts. `[BIP §4.1 rule 3]`
4. During migration, the mock `/api/state` remains behind a feature flag so a portal can roll back; the API never writes the JSON file. `[BIP §4.1 rule 4, §13.2]`
5. Production admin is a separate origin with a separate token audience. `[BIP §4.1 rule 5, §8.5]`

### 4.2 Development versus production topology

| Concern | Development | Production |
|---|---|---|
| Portal host | Unified Vite host on `:3000` via `dev.mjs` is acceptable for development only | Each portal on its own origin/subdomain; admin is not linked from public portals |
| API | `:4000`, proxied as `/api/v1` from each Vite config | Container behind TLS reverse proxy |
| Admin | May be reachable at `/admin` on the dev host | Separate origin, `X-Robots-Tag: noindex`, CORS allowlist, IP allowlist/VPN where possible |
| Mock | `/api/state` available behind a flag | Absent; no JSON file, no Vite middleware |
| Cookies | `localhost` | `HttpOnly`, `Secure`, `SameSite=Lax`, per-role names |

The unified dev host is explicitly **development-only**; it is not a production isolation strategy. `[BIP §8.5]`

### 4.3 Contract ownership

| Artifact | Owner | Contents | Phase |
|---|---|---|---|
| `packages/shared-types/contracts.js` | C | `USER_ROLES`, `BOOKING_STATUS`, `PAYMENT_STATUS`, `KYC_STATUS`, `SOCKET_EVENTS` | B |
| `packages/shared-types/schemas.js` | C | Zod schemas for auth, booking create/approve/release/arrive/start/checklist/review/complete, payment | B |
| `packages/shared-types/index.js` | C | Re-exports; no mock business data | B |
| `packages/db/migrations/*.sql` | C | Forward-only SQL, `schema_migrations` | B onward |
| `apps/api/src/**` | C | Controllers, services, guards, projections, gateways, jobs | B–H |
| `packages/api-client/http.js` | C | Base URL, auth, refresh, idempotency, error normalization, 204 handling | B |
| `packages/api-client/resources/*` | C | `auth`, `customers`, `bookings`, `agency`, `worker`, `payments`, `admin` | J |
| Portal stores/screens | A (agency/admin), B (customer/worker) | Wiring only; no local domain authority | C–J |

### 4.4 Canonical booking status enum

Exactly one enum is allowed. It is the running code enum, adopted by BIP ADR-01 and FAR H1:

```text
BOOKING_PLACED
  → AGENCY_APPROVED
  → TECHNICIAN_ACCEPTED
  → ON_THE_WAY
  → ARRIVED
  → IN_PROGRESS
  → COMPLETED

CANCELLED is allowed from BOOKING_PLACED, AGENCY_APPROVED, or TECHNICIAN_ACCEPTED.
```

The review gate does not add a status. It uses timestamps on the booking: `work_completed_at`, `review_submitted_at`, `completion_pin_verified_at`. `[BIP ADR-02]`

### 4.5 Non-negotiable invariants

| # | Invariant | Enforcement | Proving test |
|---|---|---|---|
| I-1 | Pricing is server-authoritative | `POST /bookings` ignores client totals; server reloads catalog and calls `calculateMultiServicePrice()`; mismatch is audit-logged | Forged total does not change stored total; `PRICE_TAMPER_ATTEMPT` row exists |
| I-2 | OTP/PIN are server-issued and never broadcast | CSPRNG; hash + AES-256-GCM ciphertext; expiry; attempt counter; customer-only reveal | Worker/agency/admin responses never contain OTP/PIN; 5 failures lock |
| I-3 | Contact release is a two-step owner action | Unique `booking_contact_releases` row; `TECHNICIAN_ACCEPTED → ON_THE_WAY` only via `OWNER_RELEASE_CONTACT` | Worker pre-release response has no real name/phone/address/coords; direct release call by worker gets 403 |
| I-4 | Review precedes completion PIN | `review_submitted_at` required before PIN reveal/verify | PIN request before review → `409 REVIEW_REQUIRED` |
| I-5 | Payment cannot be faked | Gateway intent + signed webhook or audited cash confirmation; immutable ledger | Duplicate webhook does not double-credit; client `paid=true` is ignored |
| I-6 | PII is projected by role | One serializer module; four projections; raw PII never leaves PostgreSQL for an unauthorized role | Negative tests for every status × role |
| I-7 | Admin PII reveal is audited | Step-up TOTP + reason + 5-minute token + `PII_REVEALED` audit | Reveal without step-up → 403; audit row exists |
| I-8 | KYC documents never reach the browser or database | Provider-hosted flow; store provider token/status only | Schema review + test: no Aadhaar/PAN columns |
| I-9 | One status vocabulary | JS enum == PostgreSQL enum == API accepted strings | Contract test in Phase B |
| I-10 | No client status strings | Stores call commands/events; `safeTransition` string overload deleted | `InvalidTransitionError` surfaces to UI; no silent success |
| I-11 | CORS is an allowlist | `CORS_ORIGINS`; no `*` | Cross-origin state read/write rejected |
| I-12 | Admin is isolated | Separate origin/audience, no public link, no shared nav | Customer build contains no admin/agency/worker code; admin token rejected on public routes |

---

## 5. Work Breakdown and Ownership

### 5.1 Work packages

| WP | Work package | Primary owner | Depends on | Source |
|---|---|---|---|---|
| WP-01 | Frontend containment | B (customer/worker), A (agency/admin) | CR-3, D8 | FAR §8 Phase 0; P0-1–P0-8 |
| WP-02 | Contracts and foundation | C | D1, CR-2, D6 | BIP Phase 0 |
| WP-03 | Identity, profiles, KYC | C + A/B auth screens | WP-02, D3 | BIP Phase 1 |
| WP-04 | Catalog, pricing, bookings | C + B/A | WP-03, D5 | BIP Phase 2 |
| WP-05 | Dispatch, privacy, field execution | C + B/A | WP-04, D11, CR-1 | BIP Phase 3 |
| WP-06 | Payments, earnings, settlements | C + B/A | WP-05, D2, D9, D10 | BIP Phase 4 |
| WP-07 | Realtime, notifications, jobs | C + B/A | WP-05 (and WP-06 for payment events), D4 | BIP Phase 5 |
| WP-08 | Admin kernel, compliance, hardening | C + A | WP-06, WP-07, D7 | BIP Phase 6 |
| WP-09 | Frontend consolidation and quality | A/B | WP-01; can run parallel | FAR §8 Phases 2–3 |
| WP-10 | Cutover and mock decommission | C + A/B | WP-08 | BIP Phase 7 |

### 5.2 Ownership boundaries (from D6)

- **C** edits `packages/shared-types`, `packages/db`, `apps/api`, and the core of `packages/api-client`. C provides contracts and reviews migrations.
- **A** edits `apps/agency-dashboard` and `apps/admin-dashboard`.
- **B** edits `apps/customer-app` and `apps/worker-app`.
- Shared `packages/ui-kit`, `shared-hooks`, `shared-config`, and `shared-utils` changes require A+B agreement; pricing/booking changes require C review because the API reuses them.
- No owner crosses a boundary. Contract gaps are requested through `packages/shared-types`, not patched locally. `[BIP §13.1 ownership; AGENTS.md hard rule 5]`

### 5.3 Release gates

| Gate | Name | Required work | Evidence |
|---|---|---|---|
| **RG-0** | Safe to show internally | WP-01 + WP-02 start | No admin/PII/fake-money surface in production build; build + 28 tests green |
| **RG-1** | MVP: secure end-to-end, no real money | WP-02, WP-03, WP-04, WP-05 + portal wiring | Full lifecycle through API; privacy negative tests; no client OTP/PIN |
| **RG-2** | Money | WP-06 | Paid end-to-end with stub/sandbox; ledger balances; duplicate webhook test |
| **RG-3** | Realtime | WP-07 | Status propagation <1 s; room isolation; GPS stream replaces simulation |
| **RG-4** | Admin and compliance | WP-08 | Every kill switch has an effect; PII reveal audited; security checklist |
| **RG-5** | Production | WP-10 + WP-09 | No `/api/state`; all portals on API; E2E + restore drill + load test |

RG-1 is the earliest point at which an external demo is defensible. Before RG-1, the product may look complete but is not safe to expose. `[BIP §12.1; FAR §8]`

---

## 6. Phase Plan

The phase letters below are execution phases in this plan. Each maps to a BIP phase and/or FAR phase; the mapping is explicit so no one has to guess.

### Phase A — Frontend containment (FAR Phase 0)

**Goal:** Remove the exploitable surfaces and fake success paths from production builds without waiting for the backend.  
**Maps to:** FAR §8 Phase 0; P0-1–P0-8 (containment only).  
**Effort:** 0.5–1 engineer-day.  
**Depends on:** CR-3, D8.  
**Owners:** B (customer/worker), A (agency/admin).

#### A-1. Portal isolation and fail-closed auth

- Remove `WorkerApp`, `AgencyApp`, and `AdminApp` lazy imports and the global sibling stylesheet imports from `apps/customer-app/src/App.jsx`. Remove `/admin`, `/agency`, `/technician`, and `/worker` route resolution from the customer host. `[FAR P0-2]`
- If a unified dev host is still required, route those paths with an external reverse proxy to separate builds/servers. Do not import sibling source into the customer build. `[FAR P0-2 recommended fix]`
- Set `isAuthenticated` to `false` by default in `apps/agency-dashboard/src/App.jsx` and `apps/admin-dashboard/src/App.jsx`; remove prefilled credentials and the “any submit succeeds” handler. `[FAR P0-1]`
- Add a fail-closed gate to `apps/worker-app/src/App.jsx`, which currently starts directly in the console. `[FAR P0-1]`
- Until Phase C provides `/auth/me`, production builds must not accept any credential. A `VITE_DEMO_MODE` dev-only credential is acceptable only when it is stripped from production. `[CR-3]`
- Add a CI check that fails if the customer `dist` contains admin/agency/worker markers such as `Super-Admin Console`, `PII Vault`, or the sibling portal routes. `[FAR P0-2; §8 Phase 3]`

#### A-2. Secret and PII containment

- Delete the hardcoded `startOtp` (`4058`) and `completionPin` (`1666`) from both stores; remove them from initial state and from every `/api/state` payload. `[FAR P0-3; customer store:205-206; worker store:170-172]`
- Replace OTP/PIN error messages that disclose the expected value with a generic `Invalid code`; log details server-side only. `[FAR P0-5; worker store:380,434]`
- Remove the worker-side “Grant Agency 1-Time Approval” and “Grant Agency Clearance” buttons. Delete `agencyApproveBooking`, the five-second `forceAgencyUnlock`, and the `workerAcceptJob` unlock path; remove the `contactUnlocked: true` write from `workerAcceptAndNavigate` while keeping its navigation behavior. `[FAR P0-4; store:292-342; WorkerOverviewSection:250-259; ActiveJobWorkspaceSection:710-718]`
- Replace hardcoded Aadhaar/PAN/phone values in `apps/agency-dashboard/src/pages/Dashboard.jsx`, `apps/admin-dashboard/src/components/modals/AdminModals.jsx`, and `apps/admin-dashboard/src/pages/PlatformOverview.jsx` with clearly invalid placeholders (`XXXX XXXX XXXX`). Remove the “All access logged to audit trail” claim until the Phase H reveal endpoint exists. `[FAR P0-7]`
- Remove real-looking name/phone defaults from `packages/shared-utils/booking.js`’s factory. `[FAR P0-7]`
- Delete/reset `.pest-free-live-state.json`; confirm it contains no OTP/PIN/address/phone; keep it gitignored. `[FAR P0-3; BIP §2.2]`
- In the Vite `/api/state` middleware, remove `Access-Control-Allow-Origin: *` and the unauthenticated `/api/state/reset` route, or restrict both to localhost/development. This is containment; the middleware is deleted in Phase J. `[FAR P0-3; BIP §2.2]`

#### A-3. Demo bypass and fake-money containment

- Gate `fillDemoOtp()`, `fillDemoCompPin()`, “Simulate Customer Review”, “Auto-Fill PIN”, and the skip-ETA control behind `import.meta.env.DEV && VITE_DEMO_MODE`. Production builds must not contain the controls or the PIN in their labels. `[FAR P0-5; ActiveJobWorkspaceSection:91-95,120-124,510-523,272-279]`
- Remove the customer store’s five-second auto-approval timer. A booking stays `BOOKING_PLACED` until the agency acts. `[FAR H4; customer store:273-277]`
- Remove the default `rating: customerReview?.rating || 5` and the default review comment. Keep `rating` null until an explicit review. `[FAR H11; customer store:401-402]`
- Disable fake “Mark paid”, “Request payout”, and admin “Pay Now” actions in production builds; label them “Demo only” in demo mode. Do not generate `UPI-######` or `UTR...` values in the browser. `[FAR P0-8; worker store:459-475; FinancialsTab:12-14]`
- Remove the hardcoded customer VPA (`pestfree@okaxis`), worker VPA (`easyhicare.ops@icici`), `upi://pay` construction, and `api.qrserver.com` QR generation from production paths. Until Phase F, payment is unavailable rather than fake. `[FAR P0-8; TrackSection:647,674-740,778; ActiveJobWorkspaceSection:603-613]`

#### A-4. Low-risk correctness and tooling

- Fix `packages/api-client/index.js` to return `true` on HTTP 204 instead of calling `res.json()` on an empty body, and make callers inspect the result. `[FAR H6; BIP F13]`
- Fix the `TrackSection` effect to include `booking?.status` (or use a single `canPay` selector). `[FAR H5]`
- Fix agency links to `/agency/worker-fleet` and `/agency` (or add `basename="/agency"`). `[FAR H17]`
- Replace the stale `STATUS_RANK` keys with the canonical enum or delete the rank guard; unknown statuses must not rank as `0`. `[FAR H1, H7]`
- Add `"test": "vitest run"` to `apps/customer-app/package.json`; add a real root `test` task and a real `lint` task (or remove the inert `.oxlintrc.json` files). Define `npm test` to execute the 28 tests. `[FAR §7; BIP §12.2 task 7]`
- Add `/api/state` proxy (or `VITE_API_URL`) to the agency and admin Vite configs so standalone ports 5175/5174 do not silently parse `index.html`. `[FAR H10]`
- Replace demo-name fallbacks (`Arjun Sharma`, `Aarav Sharma`) with `—`/`Unknown` in touched screens. `[FAR A6]`
- Add `map.remove()` cleanup in `CustomerRadarMap.jsx` and `WorkerMiniMap.jsx`, and clear store timers on unmount/teardown. `[FAR H12]`

#### A-5. Phase A verification

```bash
npm.cmd run build
npx.cmd vitest run                 # from apps/customer-app; 28/28
npm.cmd --prefix apps/customer-app test   # must now execute 28 tests
npm.cmd run lint                   # must execute at least one real task
```

Manual checks:

- `/admin` is not served by the customer build.
- Worker UI has no self-approval, auto-fill, simulate-review, or skip-ETA control in a production build.
- No OTP/PIN appears in UI labels, error strings, the JSON state file, or the bundle.
- No payment/payout action can report success without a server response.
- A new booking does not auto-advance.

**Exit gate RG-0:** the production build has no admin/PII/fake-money surface, and the build/tests are green. Full P0 closure is deferred to Phases C–F.

**Rollback:** keep a tagged `demo` build with `VITE_DEMO_MODE=true` for sales demos. Do not merge demo bypasses into the production path.

---

### Phase B — Contracts and foundation (BIP Phase 0)

**Goal:** Freeze one contract and one runnable API/DB skeleton before any domain module is written.  
**Maps to:** BIP §12.2.  
**Effort:** 3 engineer-days.  
**Depends on:** D1, CR-2, D6.  
**Owner:** C, with A/B for enum adoption.

#### B-1. Contract freeze

- Create `packages/shared-types/contracts.js` with `USER_ROLES`, `BOOKING_STATUS`, `PAYMENT_STATUS`, `KYC_STATUS`, and `SOCKET_EVENTS`. `[BIP §12.2 task 1]`
- Create `packages/shared-types/schemas.js` with Zod schemas for auth, booking create, approve, release, arrive, start, checklist, review, complete, and payment. `[BIP §12.2 task 1]`
- Delete or deprecate `agency.ts`, `booking.ts`, `customer.ts`, `worker.ts`, `mock.ts`, and `index.ts`; the repo is JavaScript-only. `[BIP §2.1, §4.6; verified 2026-11-01]`
- Make `packages/shared-types/index.js` re-export contracts/schemas; do not keep `mockServices`/`mockAgencies` as business contracts. `[FAR R4]`
- Add a contract test proving JS enum == PostgreSQL enum == API accepted strings. `[BIP §12.2 exit criteria]`

#### B-2. State-machine refactor

- Refactor `packages/shared-utils/booking.js` into a parameterized pure function accepting injected workers, target coordinates, geofence, release existence, review existence, `verifyOtp`, and `verifyPin`. Preserve existing exports and the 28 tests by keeping current defaults. `[BIP §7.3]`
- Remove the Delhi hardcoded target from the default path; tests that depended on it must pass explicit Bengaluru coordinates. `[FAR H9; BIP §7.3]`

#### B-3. API skeleton

- Scaffold `apps/api`: `package.json`, Babel decorators, `nest-cli.json`, `.env.example`, lint config. `[BIP §12.2 task 3]`
- Implement `main.js`, `app.module.js`, config validation (Zod), request ID, error filter/envelope, and pino logging with redaction of phone, address, OTP, PIN, tokens, and API keys. `[BIP §6.1, §11.2]`
- Implement `GET /health`, `GET /ready`, `GET /openapi.json`. `[BIP §6.3, §12.2]`
- Add the shared error envelope: `{ error: { code, message, details, requestId } }`. `[BIP §6.1–§6.2]`

#### B-4. Database foundation

- Add `packages/db/scripts/migrate.js`, `schema_migrations`, and forward-only SQL migrations. `[BIP §5.5, §12.2]`
- Add `0001_extensions.sql` (`postgis`, `pgcrypto`, `citext`) and `0002_enums.sql` (canonical booking/payment/KYC statuses). `[BIP §12.2]`
- Add `docker-compose.yml` with PostGIS and Redis; add `.env.example`; do not commit `.env`. `[BIP §11.3–§11.4]`
- The 27 domain tables remain as specified in BIP §5.1; `schema_migrations` is infrastructure, not a 28th domain table. Do not add tables outside that inventory without a plan update.

#### B-5. API client foundation

- Add `packages/api-client/http.js` skeleton: base URL, auth header, refresh-on-401, idempotency-key generation, error normalization, and the 204 fix. `[BIP §12.2 task 5; FAR H6]`
- Keep `index.js` compatible until Phase J removes `fetchLiveState`/`pushLiveState`/`resetLiveState`. `[BIP §12.2, §13.2]`

#### B-6. CI and documentation

- CI sequence: install → lint → unit → migrate-from-scratch on PostGIS → integration → contract → build API → build four portals → OpenAPI diff. `[BIP §14.3]`
- Add the missing customer test script and root test/lint tasks; remove `typecheck` or record CR-4. `[FAR §7; BIP §12.2 task 7]`
- Correct `apps/api/AGENTS.md` from NestJS/TypeScript to NestJS/JavaScript; correct `docs/TRD.md`, `docs/backend-schema.md`, and `docs/workflow.md` to the canonical enum. `[BIP §4.6, §12.2 task 8]`
- Mark `docs/Implementation.md` superseded. `[CR-7]`

#### B-7. Frontend contract adoption (A/B)

- Replace the `STATUS_RANK` map and raw status strings in both stores, `vite.config.js`, and UI branches with imports from `packages/shared-types/contracts.js`. `[FAR H1; BIP ADR-01]`
- Add a frontend contract test that fails on an unknown status. `[FAR H1]`
- Do not change UI copy or route URLs to accommodate the enum. `[AGENTS.md golden rule]`

#### B-8. Phase B exit criteria

- `GET /health` → 200; `GET /ready` → 200 with DB and Redis. `[BIP §12.2]`
- `migrate` works on an empty database; `0001`/`0002` apply cleanly. `[BIP §12.2]`
- Contract test proves enum parity. `[BIP §12.2]`
- The existing 28 frontend tests still pass; the customer `test` script executes them. `[BIP §12.2]`
- No `.ts`, `.tsx`, or `tsconfig.json` remains in `packages/shared-types`. `[AGENTS.md hard rule 2; BIP §4.6]`

**Rollback:** the API is not yet wired to any portal; the mock remains the default data source. Revert the scaffold without user-visible impact.

---

### Phase C — Identity, profiles, and KYC (BIP Phase 1)

**Goal:** Replace fake authentication with four real role spaces, server sessions, and provider-token-only KYC.  
**Maps to:** BIP §12.3.  
**Effort:** 5 engineer-days.  
**Depends on:** Phase B, D3.  
**Owners:** C backend; A/B auth screens.

#### C-1. Backend tables and auth

- Create `users`, `auth_sessions`, `otp_challenges`, `customer_profiles`, `customer_addresses`, `agency_profiles`, `technician_profiles`, and `kyc_records`. `[BIP §12.3 task 1; §5.1]`
- Implement customer phone+OTP login, worker phone+password login, agency email+password (optional MFA), and admin email+password+TOTP. `[BIP §6.3, §8.1]`
- Implement refresh rotation, reuse detection, logout, and `GET /auth/me`. `[BIP §6.3, §8.1]`
- Use argon2id for passwords; access JWT 15 minutes with `aud` + `sub` + `role` + scope IDs; refresh token 256-bit random, hashed, rotated. Separate cookie names per role. `[BIP §8.1]`
- Implement `JwtAuthGuard`, `RolesGuard`, `AudienceGuard`, `ScopeGuard`, `@Public()`, `@Roles()`, `@CurrentUser()`. `[BIP §12.3 task 3]`
- Rate limit and lockout: 5 failed attempts → 15-minute lock; OTP resend cooldown 60 s; max 3 OTPs/hour/phone. `[BIP §8.1]`

#### C-2. Profiles, addresses, duty, KYC

- Customer profile and saved addresses; agency profile/settings; technician profile and duty state. `[BIP §12.3 task 4]`
- KYC provider adapter (`stub`/`live`), hosted session, signed webhook, `kyc_records` status transitions. Store provider token/status only; never document numbers. `[BIP §8.3, §12.3 task 5]`
- Agency worker KYC queue: masked dossier, approve/reject, provider-verified → owner-approved. `[BIP §6.3, §12.3 task 5]`
- Audit interceptor for auth and KYC events. `[BIP §8.4, §12.3 task 6]`
- Seed agency, owner, technicians, customers, and pending KYC applications. `[BIP Appendix C]`

#### C-3. Frontend auth wiring

- Replace the customer’s fake profile verification with `POST /auth/customer/otp` + `POST /auth/customer/verify`; store the session as BIP specifies (httpOnly refresh cookie). `[BIP §6.3, §8.1]`
- Replace agency/admin prefilled credentials and any-credential login with real login calls; add admin TOTP. `[FAR P0-1]`
- Add worker login; the worker console must not render before `/auth/me` succeeds. `[FAR P0-1]`
- Add a shared 401/403 screen and role-aware redirect. Do not invent new copy beyond the existing login surface; reuse the current screens. `[FAR P0-1 recommended fix]`
- Gate `/admin`, `/agency`, and `/technician` at the server/reverse-proxy layer as well as in React. `[FAR P0-1]`
- Wire the agency KYC queue to the API and keep the dossier masked; do not display raw Aadhaar/PAN. `[FAR P0-7; BIP §6.5]`
- Remove all prefilled credentials from source. `[FAR P0-1]`

#### C-4. Phase C exit criteria

- All four logins work; a customer token gets 403 on worker routes and vice versa. `[BIP §12.3]`
- OTP expiry, attempt, and lockout tests pass. `[BIP §12.3]`
- KYC goes `not_submitted → pending → verified → approved/rejected` with audit rows. `[BIP §12.3]`
- No document number is stored anywhere (schema review + test). `[BIP §12.3]`
- No portal renders without a valid session; admin is unreachable from the customer origin. `[FAR §10]`

**Rollback:** keep `VITE_DATA_SOURCE=mock` per portal; auth endpoints are additive. If live KYC is not ready, `INTEGRATION_MODE=stub` returns `pending` and the queue remains testable. `[BIP §10]`

---

### Phase D — Catalog, pricing, and bookings (BIP Phase 2)

**Goal:** Make the booking the server’s record, with server pricing and a real agency queue.  
**Maps to:** BIP §12.4; FAR H1, H2, H3, H9, H13, H14, H16, H17.  
**Effort:** 6 engineer-days.  
**Depends on:** Phase C, D5, CR-5.  
**Owners:** C backend; B customer; A agency.

#### D-1. Backend tables and catalog

- Create `service_catalog`, `bookings`, `booking_items`, `booking_events`, and `idempotency_keys`. `[BIP §12.4 task 1]`
- Implement `GET /catalog/services`, `GET /catalog/plans`, `GET /catalog/availability`; agency service CRUD (`GET/PATCH/POST/DELETE /agency/services`, `POST /agency/services/reset`). `[BIP §6.3]`
- Seed the catalog from `PEST_TYPES`, plus `ants` and one custom service. `[BIP §12.4 task 2; Appendix C]`
- Persist offer, warranty, chemical, tagline, image key, and active fields as BIP specifies; do not add ad-hoc fields outside §5.1/§5.3. `[BIP §5.3 item 5]`

#### D-2. Server-authoritative pricing

- `POST /bookings` ignores any client-supplied total. Load the agency’s active catalog, call `calculateMultiServicePrice()` with the DB catalog as `customServices`, read plan/property/dispatch rules from `shared-config`, and snapshot the breakdown into `bookings` and `booking_items`. `[BIP ADR-03]`
- Reject or audit a client total that differs by more than ₹1; record `PRICE_TAMPER_ATTEMPT`. `[BIP ADR-03]`
- Use integer paise internally for money; do not introduce floating-point arithmetic in the API. `[FAR H13 recommended fix]`

#### D-3. Booking commands

- Implement create, get, list, timeline, cancel, customer history, and the agency queue. `[BIP §6.3]`
- Implement manual approve/assign in Phase D per CR-5, even though BIP §6.3 marks the endpoint Phase 3. Auto-dispatch, release, and reassign remain Phase E. `[CR-5]`
- Add booking reference generation (`EHC-YYYY-NNNNN`) with a safe sequence. `[BIP §12.4 task 5]`
- Append `booking_events` on every transition and expose the timeline. `[BIP §12.4 task 6]`
- Add warranty fields and certificate stub. `[BIP §12.4 task 7]`
- Require `Idempotency-Key` on `POST /bookings` and `POST /agency/bookings/:id/approve`; replay with the same key/body returns the stored response; different body → `409 IDEMPOTENCY_CONFLICT`. `[BIP §6.4, ADR-07]`

#### D-4. Customer booking wiring (B)

- Replace `placeBooking`’s local price/booking creation with `POST /bookings`; send selections (service IDs, property, plan, dispatch, address, coords), not a trusted total. `[BIP ADR-03; FAR H13]`
- Until the server call is live, fix the quote/booking mismatch by passing `agencyServices` into the same `calculateMultiServicePrice()` call used by the visible quote. After Phase D, the server total is authoritative. `[FAR H16]`
- Show success only after the API returns a booking ID; handle `isLoading` and `error` explicitly; do not navigate on a caught failure. `[FAR H14]`
- Validate phone, pincode, slot capacity, duplicate booking, service area, and coordinates on the server; mirror the checks in the form. `[FAR H14]`
- Replace `safeTransition` string calls with explicit commands/events; surface `InvalidTransitionError`; never catch and ignore it. `[FAR H2]`
- Wire booking history and cancellation. `[BIP §6.3]`

#### D-5. Agency queue wiring (A)

- Remove the hardcoded `BK-4021`/`BK-4022` seed and the toast-only “Assign Tech”/“Confirm” handlers. `[FAR H3]`
- Read `GET /agency/bookings`; approve/assign via `POST /agency/bookings/:id/approve`; cancel via the agency cancel endpoint. `[BIP §6.3; CR-5]`
- Make “Assign Tech” and “Confirm” real mutations with pending/disabled/error states; do not show a success toast before the API resolves. `[FAR H3, A5]`
- Ensure the customer and worker stores subscribe to the same booking record; no second local booking copy. `[FAR H3]`
- Move the agency services editor off `/api/state` to `GET/PATCH /agency/services`; remove the `agencyServices` write and the `/api/state` read. `[BIP §2.3, §6.3]`
- Keep the existing table/card layout and button copy; wire handlers only. `[AGENTS.md golden rule]`

#### D-6. Status, dispatch coordinates, and errors

- Delete the duplicate rank map; use the canonical enum in the API, DB check constraint, stores, UI, and dev middleware. `[FAR H1; BIP ADR-01]`
- Replace the Delhi dispatch target with the booking/agency coordinates; add a test proving the nearest Bengaluru worker wins. `[FAR H9; BIP §7.3]`
- Ensure a failed transition does not show a success toast; show the server status after a 409. `[FAR H2; BIP §13.2 rule 4]`

#### D-7. Phase D exit criteria

- Customer books; agency sees the booking; agency approves with a technician; customer sees `AGENCY_APPROVED`. `[BIP §12.4]`
- Booking totals match the shared pricing function for single/multi-service, offers, and GST. `[BIP §12.4]`
- Idempotent replay returns the same booking. `[BIP §12.4]`
- History returns the customer’s bookings. `[BIP §12.4]`
- Negative tests pass: tampered price, overlapping slot, inactive service, cancel after departure, replay create. `[BIP §12.4 task 8]`

**Rollback:** `VITE_DATA_SOURCE=mock` for customer/agency; the API remains additive. The mock is read-only for the API during the dual-run window. `[BIP §13.2]`

---

### Phase E — Dispatch, privacy, and field execution (BIP Phase 3)

**Goal:** Enforce the two-step privacy gate, the doorstep OTP, the mandatory review, and the completion PIN on the server.  
**Maps to:** BIP §12.5; FAR P0-4, P0-5, P0-6, H5, H12, H19 (containment; real GPS in Phase G).  
**Effort:** 6 engineer-days.  
**Depends on:** Phase D, D11, CR-1.  
**Owners:** C backend; B worker/customer; A agency.

#### E-1. Dispatch

- PostGIS candidate query (`ST_DWithin`, `ST_Distance`) and ranking via `scoreAndRankWorkers` (50/35/15) with DB data. `[BIP §12.5 task 1]`
- Auto-dispatch on approve when `auto_dispatch=true`; manual override; reassignment and decline. `[BIP §12.5 task 1]`
- `POST /agency/bookings/:id/reassign` before departure; `POST /worker/jobs/:id/decline` clears the technician and notifies the agency. `[BIP §6.3, §7.1]`

#### E-2. Privacy release

- Create `booking_contact_releases` with a unique `booking_id`, encrypted snapshot, actor, IP, and UA. `[BIP §5.1, §12.5 task 2]`
- Implement one serializer module with `CustomerBookingView`, `TechnicianBookingView` (masked/released), `AgencyBookingView`, and `AdminBookingView`; negative tests for each status × role. `[BIP ADR-04, §6.5]`
- Worker pre-release projection: masked name, proxy phone, locality/pincode only; no real name, phone, door number, street, coordinates, OTP, or PIN. `[BIP §6.5 hard rules]`
- `TECHNICIAN_ACCEPTED → ON_THE_WAY` only through `OWNER_RELEASE_CONTACT` (`POST /agency/bookings/:id/release-contact`). Reject all other callers, including a worker sending a status string. `[BIP §7.1, §7.2 rule 7]`
- Customer always receives the technician’s proxy phone; only after release does the worker receive the real customer phone (D11). `[BIP §6.5, D11]`

#### E-3. Field commands

- `POST /worker/jobs/:id/accept` (idempotent), `decline`, `ping-owner`. `[BIP §6.3]`
- `POST /worker/jobs/:id/arrive`: verify release exists and GPS is within `geo_fence_radius_m` (default 500 m); store arrival coordinates/time; notify customer and unlock the start OTP. `[BIP §7.1, §7.2 rule 1]`
- `POST /worker/jobs/:id/start`: verify the start OTP hash, expiry, and attempts <5; rotate/clear OTP; transition to `IN_PROGRESS`. `[BIP §7.1]`
- Checklist: all 6 steps, valid chemical batch, dosage >0; photo: valid storage key, image content type, ≤10 MB; `complete-work`: checklist + photo + chemical recorded. `[BIP §7.1]`
- `POST /uploads/presign` for photo upload; store the key, not the binary in the database. `[BIP §6.3, §8.7]`

#### E-4. Review and completion gates

- `POST /bookings/:id/reviews` only when `work_completed_at` exists; one review per booking; rating 1–5. `[BIP §7.1]`
- `GET /bookings/:id/completion-pin` only when `review_submitted_at` exists. `[BIP §7.1]`
- `POST /worker/jobs/:id/complete` only when the review exists and the PIN hash matches; set `completed_at`, warranty, earnings accrual, and notify the customer. `[BIP §7.1]`
- Apply CR-1: `COMPLETED` requires work-completed + review + PIN; payment remains a separate `payment_status`. Do not accept a client `status` or `paid` flag. `[CR-1; BIP §7.2]`
- Wrong OTP/PIN 5 times → locked; require agency/admin reissue. `[BIP §8.2]`

#### E-5. Worker UI wiring (B)

- Replace the worker’s local accept/arrive/start/complete transitions with the Phase E endpoints. `[BIP §13.1]`
- Remove every auto-fill/simulate control from production; use generic error messages; never render the expected OTP/PIN. `[FAR P0-5]`
- Render the masked projection until the release event arrives; do not derive “unlocked” from a local boolean. `[FAR P0-4]`
- Use `navigator.geolocation.watchPosition` for arrival/telemetry; remove `fastForwardEta`, the “Skip ETA” control, and the customer-side `_startWorkerMovement` interpolation. Until Phase G’s real stream lands, show an honest “awaiting worker GPS” state. `[FAR H19]`
- Wire the 6-step checklist, photo upload, and complete-work state; keep the existing layout/copy. `[BIP §13.1]`
- Add Leaflet cleanup and a “map unavailable” fallback. `[FAR H12]`

#### E-6. Customer and agency UI wiring

- Customer: reveal start OTP only at `ARRIVED`; submit review only after work-completed; reveal completion PIN only after review; cancel only before departure. `[BIP §6.3, §6.5]`
- Customer tracking: stop POSTing a simulated `workerPosition`; subscribe to the server projection. Until Phase G, show the last server point or “awaiting GPS.” `[FAR H19]`
- Agency: add the missing “Release Contact” action and wire it to `POST /agency/bookings/:id/release-contact`; wire reassignment and technician decline. `[BIP §6.3, §13.1]`
- Agency fleet/KYC views read from the API; no local approval arrays. `[FAR H3, A8]`

#### E-7. Phase E negative tests (mandatory)

1. Worker requests a job before release → no real name/phone/address/coordinates in JSON. `[BIP §14.2]`
2. Worker arrives 2 km away → `422 GEOFENCE_FAILED`. `[BIP §14.2]`
3. Worker completes with a valid PIN but no review → `409 REVIEW_REQUIRED`. `[BIP §14.2]`
4. Customer requests the completion PIN before review → `409 REVIEW_REQUIRED`. `[BIP §14.2]`
5. Wrong OTP 5 times → locked; the correct OTP then fails. `[BIP §14.2]`
6. Replay start/complete with the same key → idempotent, no duplicate side effects. `[BIP §12.5]`
7. Worker calls release-contact directly → `403 FORBIDDEN_ROLE`. `[BIP §7.2]`

#### E-8. Phase E exit criteria

- Full lifecycle works through the API: create → approve → accept → release → arrive → start → checklist/photo → complete work → review → PIN → complete. `[BIP §12.5]`
- Privacy matrix tests pass for every status. `[BIP §12.5]`
- No worker response ever contains pre-release PII. `[BIP §12.5]`
- No client OTP/PIN disclosure, auto-fill, or self-approval remains. `[FAR P0-4, P0-5]`

**Rollback:** per-portal `VITE_DATA_SOURCE=mock`; keep the old job screen behind the flag for one release. Do not re-enable worker self-approval as a fallback.

---

### Phase F — Payments, earnings, and settlements (BIP Phase 4)

**Goal:** Replace simulated money with server-created payment intents, signed capture, a ledger, and auditable payouts.  
**Maps to:** BIP §12.6; FAR P0-8, H11.  
**Effort:** 5 engineer-days.  
**Depends on:** Phase E, D2, D9, D10, CR-1.  
**Owners:** C backend; B customer/worker; A admin/agency.

#### F-1. Backend payment model

- Create `payments`, `worker_earnings`, `worker_payouts`, and `agency_settlements`. `[BIP §12.6 task 1]`
- `POST /payments/intents`: create from the booking total; stub adapter returns a UPI URI + QR data; expiry, amount check, idempotency. `[BIP §12.6 task 2]`
- `POST /payments/webhooks/:provider`: verify signature, reject replays, idempotent capture, update payment + booking `payment_status` + ledger. `[BIP §12.6 task 3]`
- Cash confirmation by the assigned worker is audited; a client-only `paid=true` is ignored. `[BIP §12.6 task 4]`
- Receipts/invoices: GST breakdown, invoice number, warranty certificate; store in object storage. `[BIP §12.6 task 5]`
- Earnings: accrued on completion, available on capture; `GET /worker/earnings`; instant payout request → provider transfer → UTR → settled. `[BIP §12.6 task 6]`
- Settlements: weekly batch, 15% platform fee, net; admin disburse + receipt. `[BIP §12.6 task 7]`
- Refunds: admin-only, partial/full, idempotent, ledger reversal. `[BIP §12.6 task 8]`

#### F-2. Customer payment UI (B)

- Remove the hardcoded `pestfree@okaxis` VPA, the client-built `upi://pay` URIs, and `api.qrserver.com`. `[FAR P0-8]`
- Call `POST /payments/intents`; render the returned UPI intent/QR locally; show the amount and booking reference from the server. `[BIP §6.3]`
- Do not mark the booking paid locally. Poll/refresh the payment intent until the webhook or server status changes; show pending/failed/paid states. `[BIP §12.6]`
- Keep the existing QR modal layout and button copy; change the data source only. `[AGENTS.md golden rule]`

#### F-3. Worker and admin money UI

- Worker: replace local earnings arithmetic and `requestInstantPayout` UTR fabrication with `GET /worker/earnings`, `GET /worker/payouts`, `POST /worker/payouts/instant`. `[FAR P0-8; BIP §6.3]`
- Worker QR/collection screen must use the same server intent as the customer; remove `easyhicare.ops@icici`. `[FAR P0-8]`
- Admin: replace `FinancialsTab` local arrays and `UTR-RAZORPAYX-...` generation with `GET /admin/financials/summary`, `GET /admin/settlements`, `POST /admin/settlements/disburse`, and refund endpoints. `[BIP §6.3; FAR P0-8]`
- Disable “Pay Now” until the API returns a persisted payout/settlement; require confirmation and show pending/error states. `[FAR A7, A8]`
- Keep the existing tables/cards and labels; do not redesign the financial screens. `[AGENTS.md golden rule]`

#### F-4. Phase F tests

- Duplicate webhook → one capture, one ledger row. `[BIP §12.6; §14.2]`
- Amount mismatch → rejected/audited. `[BIP §12.6]`
- Refund after payout → ledger reversal, no negative available balance. `[BIP §12.6]`
- Payout concurrency → no double payout. `[BIP §12.6]`
- Ledger sum equals booking total minus the configured fee. `[BIP §12.6]`

#### F-5. Phase F exit criteria

- Paid end-to-end with the stub; then sandbox provider. `[BIP §12.6]`
- Ledger balances; duplicate webhooks do not double-credit. `[BIP §12.6]`
- Worker payout and agency settlement produce auditable records. `[BIP §12.6]`
- No client-generated VPA, UTR, or `paid` flag remains in production paths. `[FAR P0-8]`

**Rollback:** `INTEGRATION_MODE=stub` and disable live payout endpoints. Do not fall back to fake UTRs; disable the action instead.

---

### Phase G — Realtime, notifications, and jobs (BIP Phase 5)

**Goal:** Replace 3-second polling and simulated movement with authorized Socket.IO streams, real GPS telemetry, and reliable background jobs.  
**Maps to:** BIP §12.7; FAR H8, H12, H19.  
**Effort:** 5 engineer-days.  
**Depends on:** Phase E (and Phase F for payment events), D4.  
**Owners:** C backend; B customer/worker; A agency.

#### G-1. Realtime backend

- Socket.IO namespaces `/tracking`, `/dispatch`, `/admin`; JWT handshake; verify `aud` and role; join only authorized rooms. `[BIP §9.1]`
- Implement the 11 events in BIP §9.2; no new event names. `[BIP §9.2]`
- Telemetry ingest: at most 1 ping/second per technician; broadcast every 5 seconds (configurable); persist every 10 seconds or when movement >25 m; drop stale pings. `[BIP §9.2]`
- ETA: haversine / configurable average speed (default 22 km/h) with a floor. `[BIP §9.2]`
- BullMQ setup with queues, workers, DLQ, and the §9.3 jobs: `notifications.send`, `booking.owner-approval-timeout`, `booking.arrival-notice`, `payments.reconcile`, `warranty.expiry`, `settlements.weekly`, `telemetry.retention`, `postgis.reindex`, `pii.rotate-key`. `[BIP §9.3; CR-6]`
- Notification adapters (`stub`/`live`) + outbox; retries, exponential backoff, dedupe key. `[BIP §9.3, §10]`

#### G-2. Frontend realtime wiring

- Replace customer/worker 3-second polling and admin 4-second polling with Socket.IO subscriptions; keep a polling fallback behind a flag only if needed. `[FAR H8]`
- Pause any retained polling when `document.hidden`; resume on visibility. `[FAR H8]`
- Worker: stream `watchPosition` telemetry via `worker:telemetry:ping`; stop on job completion/unmount. `[FAR H19; BIP §9.2]`
- Customer: subscribe to `customer:radar:update`; render the server’s worker coordinates and ETA; show “location unavailable” when no GPS. `[FAR H19]`
- Remove `_startWorkerMovement`, `fastForwardEta`, and the “Skip ETA” control. `[FAR H19]`
- Agency/admin: subscribe to `booking:status:changed`, `booking:contact:released`, `payment:updated`, `worker:duty:changed`, and `admin:stream:tick` as appropriate. `[BIP §9.2]`
- Add reconnect/refresh-on-401 behavior. `[BIP §9.1]`

#### G-3. Phase G tests

- A worker cannot subscribe to another booking’s room. `[BIP §12.7]`
- Status change reaches the customer in <1 s in staging. `[BIP §12.7]`
- Jobs retry, dedupe, and surface in the DLQ. `[BIP §12.7]`
- Cron jobs run in staging with dry-run mode. `[BIP §12.7]`
- Telemetry throttle and retention delete old rows. `[BIP §9.2, §9.3]`

#### G-4. Phase G exit criteria

- <1 s propagation; room isolation; retries and DLQ visible. `[BIP §12.7]`
- No simulated worker movement or skip-ETA remains. `[FAR H19]`
- Polling is removed from customer/worker/admin production paths. `[FAR H8]`

**Rollback:** socket feature flag + polling fallback for one release. The API remains authoritative either way.

---

### Phase H — Admin kernel, compliance, and hardening (BIP Phase 6)

**Goal:** Make every admin control real, audited, and isolated, and close the security/compliance gates.  
**Maps to:** BIP §12.8; FAR P0-7, A5, A7, A8.  
**Effort:** 6 engineer-days.  
**Depends on:** Phase F, Phase G, D7.  
**Owners:** C backend; A admin/agency.

#### H-1. System config and kill switches

- Create/maintain `system_config` + Redis cache + `config:changed` broadcast. `[BIP §12.8 task 1]`
- Enforce `maintenance_mode` (blocks `POST /bookings`, not tracking), `auto_dispatch`, `geo_lock_enabled`, `fraud_detection`, `webhooks_enabled`, and `beta_features`. `[BIP §12.8 task 2]`
- Every toggle must have a visible effect on a public route; no local-only toggles. `[BIP §12.8 exit criteria; FAR A8]`

#### H-2. Admin endpoints and UI wiring

- Telemetry overview/fleet/streams, agencies, KYC, bookings search, disputes, financials, settlements, services, config, cache flush, PII, audit, PostGIS, streams, CSV exports. `[BIP §6.3]`
- Wire `PlatformOverview`, `KycTab`, `FinancialsTab`, `AdminServicesAuditTab`, `AdminModals`, disputes, and config screens to the API. `AdminServicesAuditTab` must read `GET /admin/services` instead of polling `/api/state`. Remove local mock arrays and toast-only mutations. `[FAR A8; BIP §2.3, §6.3]`
- Add confirmation modals with summary/reason for irreversible actions: KYC approve/reject, payout disburse, service reset, refund, config change. `[FAR A7]`
- Add shared error boundaries and loading/empty/error states to worker, agency, and admin; the customer app already has one. `[FAR A5]`
- Keep existing admin layout, colors, copy, and routes; wire data/handlers only. `[AGENTS.md golden rule]`

#### H-3. PII vault and audit

- Default view masked; “Authorize Decrypt” requires a fresh TOTP step-up, a written reason, and a 5-minute single-purpose token; write `PII_REVEALED` to `system_audit_logs`. `[BIP §8.3]`
- Remove all plaintext Aadhaar/PAN/phone from source, mocks, and bundles. `[FAR P0-7]`
- Implement remask, key rotation, and audit dossier export; never cache plaintext in Redis. `[BIP §8.3, §6.3]`
- KYC records store provider tokens/status only; no document numbers. `[BIP §8.3]`
- Add audit rows for auth, booking transitions, privacy release/denial, KYC views, money, config changes, and security events. `[BIP §8.4]`

#### H-4. Compliance and operations

- Retention jobs: bookings 7 years, GPS 30 days, sessions 30 days after expiry, OTP 24 hours, idempotency 24 hours, notifications 1 year, audit 7 years. `[BIP §8.6]`
- Account deletion request + 30-day grace + anonymization. `[BIP §8.6]`
- PostGIS tool: parameterized nearest query, no raw SQL, background reindex. `[BIP §12.8 task 7]`
- Load test (k6) dispatch, telemetry, booking create; backup/restore drill; runbooks and incident contacts. `[BIP §12.8 tasks 9–10]`
- Security checklist: no PII/secrets in logs, scoped queries, worker pre-release denial, review/PIN enforcement, brute-force lock, signed webhooks, upload limits, parameterized SQL, explicit CORS, dependency/secret scan, backup restore, admin unreachable. `[BIP §8.7]`

#### H-5. Phase H exit criteria

- Every admin toggle has a visible effect on a public route. `[BIP §12.8]`
- PII reveal requires step-up + reason + audit; default views are masked. `[BIP §12.8]`
- Security checklist signed off; load targets met; restore drill successful. `[BIP §12.8]`
- No mock admin mutation remains in production paths. `[FAR A8]`

**Rollback:** config defaults can disable new behavior; admin mutations can be feature-flagged off without reverting the read-only views.

---

### Phase I — Frontend consolidation and quality (FAR Phases 2–3)

**Goal:** Remove the duplicate implementations, make the shared packages real, and close accessibility/tooling debt without changing the UI.  
**Maps to:** FAR §8 Phases 2–3; R1–R7, A1–A8, §7 tooling.  
**Effort:** 5–9 engineer-days (FAR Phase 2: 2–4; Phase 3: 3–5).  
**Depends on:** Phase A; can run in parallel with Phases C–H.  
**Owners:** A/B, with C for `api-client`/`shared-types`.

#### I-1. Low-risk cleanup (start early)

- Compile Tailwind at build time from one shared config that consumes `shared-config` theme tokens; remove the runtime CDN from customer, agency, and admin; align the worker app on the same pipeline. `[FAR H15]`
- Self-host required WOFF2 subsets and avatar images under `public/`; replace remote avatars with local placeholders/initials; add `font-display: swap`; if any CDN remains, add `preconnect`, CSP allowlist, and a documented fallback. `[FAR H18]`
- Delete `mockServices`/`mockAgencies` or move them to a clearly marked `fixtures/` folder; keep `PEST_TYPES` as the catalog. `[FAR R4]`
- Delete the dead `/api/ai/quote` middleware or make the client call the single `/ai/quote` endpoint. `[FAR R5; BIP §6.3]`
- Remove unused dependencies (`zod`, `react-router-dom` where unused, root `typescript`, `react-native-web` if confirmed unused); choose one package manager/lockfile per CR-2. `[FAR R6]`
- Deduplicate `App.css`, `main.jsx`, customer/worker `lib/api/index.js`, and the agency/admin `index.css`/`main.jsx`. `[FAR R3]`
- Replace hardcoded demo-name fallbacks with `—`/`Unknown`. `[FAR A6]`
- Add meta descriptions to agency/admin `index.html`. `[FAR §9 item 14]`

#### I-2. Shared component and data consolidation

- Make `ui-kit` the only Toast/Modal/StatCard/SectionHeader/Button/Badge/Card implementation; delete local copies. `[FAR R1, R3]`
- Use `shared-hooks` for `useToast`/`useMediaQuery`; delete duplicate hooks. `[FAR R2]`
- Use `api-client` for state/API access; delete per-store `fetchRemote`/`syncRemote` after cutover. `[FAR R2, R3]`
- Replace the 2,021 six-digit hex literals with shared tokens/CSS variables, starting with touched files; do not do a blind mass rewrite that risks visual drift. `[FAR R7]`
- Import the logo path from `shared-config` instead of repeating `const easyHiCareLogo`. `[FAR R7]`

#### I-3. Accessibility and UX quality

- Replace clickable `<div>`/`<Text>` actions with `TouchableOpacity`/`Button`; add `role`, `tabIndex`, and keyboard handling where raw elements remain. `[FAR A1]`
- Add `aria-label` to icon-only buttons; associate `<label>` with inputs via `htmlFor`; add `alt` to the 11 images missing it. `[FAR A1]`
- Add focus trap, Escape close, focus restore, and `aria-labelledby` to `Modal`. `[FAR A1]`
- Replace `key={i}`/`key={idx}` with stable IDs for lists. `[FAR A2]`
- Split the largest components (PlatformOverview 1,308; BookSection 1,166; Dashboard 1,137; AdminModals 1,130; ActiveJobWorkspaceSection 934; TrackSection 810; worker App 777) along domain boundaries; aim for <300 lines per component. `[FAR A3]`
- Migrate customer/worker JSX to `View`/`Text`/`TouchableOpacity`/`TextInput`; for agency/admin, either adopt the same primitives or document them as web-only. `[FAR A4]`
- Add `jsx-a11y`/oxlint rules and a lint task that actually runs. `[FAR A1, §7]`
- Add bundle-size budgets and a CI check that the customer build excludes admin/agency/worker code. `[FAR §8 Phase 3]`

#### I-4. Phase I exit criteria

- No runtime Tailwind CDN; all four portals share one compiled styling pipeline. `[FAR H15, §10]`
- No remote font/avatar dependency without a local fallback. `[FAR H18]`
- `ui-kit`, `shared-hooks`, `shared-types`, and `api-client` are either the only implementation or deleted; no duplicate Toast/Modal/StatCard/SectionHeader. `[FAR R1, R2]`
- Automated accessibility check passes; keyboard/focus/labels/alt fixed. `[FAR §10]`
- Bundle budgets pass; customer build has no admin/agency/worker chunk. `[FAR §8 Phase 3]`
- `npm test` and `npm run lint` execute real tasks. `[FAR §10]`

**Rollback:** each consolidation is a separate PR with before/after screenshots; revert one package at a time. Do not combine the Tailwind migration with a component rewrite.

---

### Phase J — Cutover and mock decommission (BIP Phase 7)

**Goal:** Move every portal to `/api/v1`, delete the JSON-file mock, and ship the production topology.  
**Maps to:** BIP §12.9, §13.  
**Effort:** 5 engineer-days.  
**Depends on:** Phase H (and Phase I for the quality gate).  
**Owners:** C + A/B.

#### J-1. API client v2

- Implement `http.js` (base URL, auth header, refresh-on-401, error normalization, idempotency key) and resource modules `auth`, `customers`, `bookings`, `agency`, `worker`, `payments`, `admin`. `[BIP §12.9 task 1]`
- Implement `realtime.js` with Socket.IO reconnect. `[BIP §12.9 task 1]`
- Fix or remove `pushLiveState`; after cutover, remove `fetchLiveState`/`pushLiveState`/`resetLiveState`. `[BIP §12.9 task 1; FAR H6]`

#### J-2. Proxy and dev orchestration

- Add `/api/v1` → `http://localhost:4000` proxy to all four Vite configs. `[BIP §12.9 task 2]`
- Update `dev.mjs` to start the API alongside the unified dev host; document that the unified host is development-only. `[BIP §12.9 task 2, §8.5]`
- Fix the `node dev.mjs customer|admin|agency|worker` documentation/CLI drift. `[FAR §7.7; C-5]`

#### J-3. Store migration order

Migrate one portal at a time, in this order: `[BIP §12.9 task 3]`

1. Catalog/services (customer + agency + admin).
2. Booking create/track (customer).
3. Worker job lifecycle.
4. Agency approvals/release/KYC/fleet.
5. Admin telemetry/config/PII.

Rules:

- `VITE_DATA_SOURCE=api|mock` per portal; flip one at a time; roll back by flipping back. `[BIP §12.9 task 5]`
- Optimistic UI is allowed, but the server response is authoritative; on 409, refetch and show server status. `[BIP §13.2 rule 4]`
- The mock never writes the JSON file once the API is live; it is read-only for one release. `[BIP §13.2 rule 6]`
- Remove demo shortcuts from production; expose only when `DEMO_MODE=true` via `/config/public`. `[BIP §12.9 task 7; D8]`

#### J-4. Auth UI and deployment

- Wire the four real login screens: customer OTP, worker phone/password, agency email/password, admin TOTP. `[BIP §12.9 task 4]`
- Deploy the admin portal on a separate origin; CORS allowlist; `X-Robots-Tag: noindex`; IP allowlist/VPN where possible; separate JWT secret/audience. `[BIP §8.5]`
- Run migrations as a release step, not on every instance; back up before migration; rehearse restore. `[BIP §11.3]`
- Remove the Vite `/api/state` middleware and `.pest-free-live-state.json`; keep a one-release read-only shim only if needed. `[BIP §12.9 task 6]`

#### J-5. E2E and documentation

- Playwright E2E across four portals: login, book, approve, release, arrive, start, checklist/photo, complete work, review, PIN, pay, warranty, KYC, payout. `[BIP §12.9 task 8]`
- Update `.ai/progress.md`, `.ai/activeContext.md`, `docs/TRD.md`, `docs/backend-schema.md`, `docs/Implementation.md` (superseded), and `README.md`. `[BIP §12.9 task 9]`
- Add a deployment smoke test that admin is not reachable from the customer origin and no `/api/state` route exists. `[FAR P0-2; BIP §8.7]`

#### J-6. Phase J exit criteria

- No runtime read/write of `.pest-free-live-state.json`. `[BIP §12.9]`
- All four portals operate against the API. `[BIP §12.9]`
- `npm --prefix apps/customer-app test` passes; API tests pass; `npm run build` passes. `[BIP §12.9]`
- E2E happy path + privacy negatives pass. `[BIP §12.9]`
- Production admin is isolated; CORS is an allowlist; restore drill signed off. `[BIP §8.5, §8.7]`

**Rollback:** per-portal `VITE_DATA_SOURCE=mock` for one release. After the mock is deleted, rollback is the previous container image + database backup, not a return to the JSON file.

---

## 7. Release Gates and Definition of Done

### 7.1 Gate summary

| Gate | Required phases | Non-negotiable evidence |
|---|---|---|
| RG-0 | A + B started | No admin/PII/fake-money surface; build + 28 tests; customer test script works |
| RG-1 | B, C, D, E + portal wiring | Full API lifecycle; privacy matrix; review/PIN; no client OTP/PIN; no worker self-approval |
| RG-2 | F | Payment intent + webhook; ledger balances; no fake UTR/VPA; duplicate webhook safe |
| RG-3 | G | <1 s propagation; real GPS; no polling/simulation in production |
| RG-4 | H | Kill switches effective; PII reveal audited; security checklist; load + restore |
| RG-5 | J + I | No `/api/state`; all portals on API; E2E; bundle budgets; a11y; production topology |

### 7.2 Unified Definition of Done

A release is done only when all of the following are true. Frontend items are from FAR §10; backend items are from BIP §16; duplicates are merged.

**Frontend**

- [ ] No portal renders without a valid server session. `[FAR §10]`
- [ ] `/admin` is not served from the customer origin and is absent from the customer build. `[FAR §10]`
- [ ] No OTP/PIN/PII appears in client state, logs, error messages, or the JS bundle. `[FAR §10]`
- [ ] Owner approval and the second contact release are server-enforced and audited. `[FAR §10]`
- [ ] Review, completion PIN, and payment cannot be bypassed or reordered. `[FAR §10; CR-1]`
- [ ] Prices/totals are recalculated server-side and reconciled with payments. `[FAR §10]`
- [ ] All portal styles are compiled at build time; no runtime CSS framework CDN is required. `[FAR §10]`
- [ ] `npm test` and `npm run lint` execute real tasks and fail on errors; `typecheck` is removed or explicitly redefined per CR-4. `[FAR §10; CR-4]`
- [ ] The four portal builds are isolated and have bundle-size budgets. `[FAR §10]`
- [ ] Keyboard navigation, focus handling, labels, and alt text pass an automated accessibility check. `[FAR §10]`
- [ ] No `safeTransition`-style string status bypass remains. `[FAR §10]`

**Backend**

- [ ] All four portals authenticate against their own role space and cannot use another role’s token. `[BIP §16]`
- [ ] A customer can book, pay, track, review, and retrieve a warranty entirely through the API. `[BIP §16]`
- [ ] A worker never receives real customer contact before the agency’s second release, verified by a negative API test. `[BIP §16]`
- [ ] A worker cannot start without a valid OTP, complete without a review, or complete with an invalid PIN. `[BIP §16]`
- [ ] Prices, GST, discounts, and payouts are computed server-side from the database. `[BIP §16]`
- [ ] Agency and admin mutations persist, are scoped, and are audited. `[BIP §16]`
- [ ] Kill switches have real effects; maintenance mode blocks bookings but not tracking. `[BIP §16]`
- [ ] Payments and payouts are idempotent and reconciled. `[BIP §16]`
- [ ] Socket.IO propagation is under one second; telemetry is throttled and retained for 30 days. `[BIP §16]`
- [ ] The mock file and Vite middleware are gone. `[BIP §16]`
- [ ] `npm --prefix apps/customer-app test` and `npm run build` pass; API unit/integration/E2E suites pass. `[BIP §16]`
- [ ] Security checklist and backup restore drill are signed off. `[BIP §16]`
- [ ] `.ai/progress.md`, `.ai/activeContext.md`, `docs/TRD.md`, `docs/backend-schema.md`, and `README.md` reflect reality. `[BIP §16]`

---

## 8. Test and Verification Strategy

### 8.1 Test pyramid

| Layer | Tool | What it proves | Source |
|---|---|---|---|
| Unit | Vitest | Pricing parity, state guards, projections, OTP/PIN hashing, payout math, config validation | BIP §14.1 |
| Integration | Vitest + Testcontainers/PostGIS + Redis | SQL, PostGIS dispatch, transactions, idempotency, tenant scoping, webhook signatures | BIP §14.1 |
| Contract | Vitest + Zod + OpenAPI snapshot | JS enum == PG enum == API; no breaking response changes | BIP §14.1 |
| E2E API | Supertest | Full lifecycle and negative privacy paths | BIP §14.1 |
| E2E UI | Playwright | Four portals against the API; existing visual flows unchanged | BIP §14.1; FAR §8 Phase 3 |
| Security | ZAP baseline, `npm audit`, secret scan | OWASP basics, dependency risk, leaked secrets | BIP §14.1 |
| Load | k6 | Dispatch, telemetry, booking creation at target rates | BIP §14.1 |

### 8.2 Mandatory negative tests

These are copied from BIP §14.2 and are release-blocking.

1. Worker requests `GET /worker/jobs/:id` before release → no address/phone/coords in the JSON.
2. Worker calls `POST /worker/jobs/:id/arrive` 2 km away → `422 GEOFENCE_FAILED`.
3. Worker calls `POST /worker/jobs/:id/complete` with a valid PIN but no review → `409 REVIEW_REQUIRED`.
4. Customer requests the completion PIN before review → `409 REVIEW_REQUIRED`.
5. Wrong OTP 5 times → `OTP_LOCKED`; the correct OTP then fails.
6. Replay `POST /bookings` with the same key → same booking, no duplicate.
7. Replay `POST /payments/webhooks/razorpay` → one capture, one ledger row.
8. Agency A requests Agency B’s booking → `404`/`403`.
9. Customer A requests Customer B’s booking → `404`.
10. Admin requests PII without step-up → `403`.
11. Maintenance mode → booking create `503`, tracking still works.
12. Client sends a forged total → server total stored; tamper audit entry.

### 8.3 Frontend verification commands

Current state is recorded in FAR §2. Target state:

```bash
# Build all four portals
npm.cmd run build

# Existing unit suite (from apps/customer-app)
npx.cmd vitest run

# Documented command must work after Phase A/B
npm.cmd --prefix apps/customer-app test

# Root tasks must execute real work after Phase A/B
npm.cmd test
npm.cmd run lint

# Playwright after Phase I/J
npx.cmd playwright test
```

Expected after Phase A/B:

- `npm.cmd --prefix apps/customer-app test` runs 28 tests, not “Missing script”.
- `npm.cmd test` runs at least the customer suite and the new contract tests.
- `npm.cmd run lint` executes at least one lint task and fails on a seeded violation.
- `npm.cmd run typecheck` is removed or explicitly redefined per CR-4; it must not silently exit 0 with zero tasks and claim type safety.

### 8.4 CI gates

The CI sequence is BIP §14.3, with the frontend additions from FAR:

```text
install → lint → unit → migrate-from-scratch → integration → contract
→ build API → build 4 portals → OpenAPI diff → security audit → E2E (staging)
```

Rules:

- No merge without green CI. `[BIP §14.3]`
- Migration files require C review. `[BIP §14.3]`
- Contract changes require a version bump and a frontend PR reference. `[BIP §14.3]`
- Coverage targets: domain/services ≥85%, overall ≥75%. `[BIP §14.3]`
- Add a build-time check that the customer bundle excludes admin/agency/worker source. `[FAR P0-2, §8 Phase 3]`
- Add bundle-size budgets. `[FAR §8 Phase 3]`
- Add an accessibility check that fails on the current known categories (clickable divs without role, missing alt, missing label association). `[FAR A1]`

### 8.5 Per-phase verification ownership

| Phase | Verifier | Evidence |
|---|---|---|
| A | B/A | Build, 28 tests, bundle grep, manual P0 checks |
| B | C | `/health`, `/ready`, migrate empty DB, enum contract, 28 tests |
| C | C + A/B | Four logins, cross-role 403, OTP lockout, KYC audit |
| D | C + A/B | Book → approve → history, pricing parity, replay, negative pricing tests |
| E | C + A/B | Full lifecycle, privacy matrix, geofence, review/PIN negatives |
| F | C + A/B | Paid end-to-end, ledger, duplicate webhook, payout/settlement |
| G | C + A/B | <1 s propagation, room isolation, retry/DLQ, GPS stream |
| H | C + A | Kill switches, PII reveal audit, security checklist, load/restore |
| I | A/B | A11y, bundle budgets, no CDN, no duplicates, real lint |
| J | C + A/B | No `/api/state`, E2E, production topology, docs |

---

## 9. Reference Schedule

This calendar is derived from BIP Appendix D (one backend engineer) and inserts the FAR containment/consolidation work. It is a planning aid, not a commitment. Vendor lead times (D2–D4) and decision latency can move it.

| Week | Backend focus | Frontend focus | Milestone |
|---|---|---|---|
| 1 | Phase B: decisions, contracts, API/DB skeleton, CI | Phase A: containment; enum adoption starts | RG-0; API boots; DB migrates |
| 2 | Phase C: auth, profiles, KYC | Auth screens; KYC queue; status enum | Four logins; KYC transitions |
| 3 | Phase D: catalog, pricing, bookings | Customer booking; agency queue; pricing parity | Book → approve |
| 4 | Phase E: dispatch, privacy, field | Worker lifecycle; release; review/PIN; remove simulation | **RG-1 / MVP demo: secure end-to-end without money** |
| 5 | Phase F: payments, ledger, payouts | Customer/worker/admin money screens | RG-2 |
| 6 | Phase G: realtime, notifications, jobs | Socket wiring; real GPS; remove polling | RG-3 |
| 7 | Phase H: admin kernel, compliance | Admin wiring; PII vault; confirmations | Admin controls real |
| 8 | Phase H: hardening, load, restore | Phase I: shared packages, Tailwind, a11y, bundle budgets | RG-4 |
| 9 | Phase J: cutover, mock removal | E2E, visual regression, docs | RG-5 candidate |
| 10 | Buffer: vendor sandbox, hardening | Buffer: a11y/cleanup | Production readiness |

### 9.1 Assumptions

1. Single-agency scope remains; `agency_id` is still modeled. `[BIP §15.2]`
2. The canonical status enum is the running code enum. `[BIP §15.2]`
3. Pure JavaScript is non-negotiable. `[BIP §15.2; AGENTS.md]`
4. Bengaluru is the launch city; currency is INR; GST is 18%. `[BIP §15.2]`
5. The existing 28 frontend tests keep passing. `[BIP §15.2]`
6. UI colors, copy, routes, and layout do not change during wiring. `[BIP §15.2]`
7. KYC documents are handled entirely by the provider. `[BIP §15.2]`
8. One backend engineer owns C’s scope; A/B handle their portals. `[BIP §15.2]`
9. Decisions D1–D11 and CR-1–CR-4 are resolved on time. If not, the dependent phase slips; do not code around an unresolved decision.

### 9.2 Parallelization rules

- Phase A runs in parallel with Phase B; they touch different files except the status enum and `api-client`.
- Phase I low-risk cleanup (Tailwind, fonts, dead code) can start in week 2; structural component splits wait until the relevant portal wiring is stable.
- Phase G can start once Phase E’s status events exist; it does not need Phase F to finish, but payment events need Phase F.
- Phase H admin UI can start once the Phase H endpoints exist; do not build admin screens against local mocks after that point.
- Phase J starts only when RG-4 is green. A partial cutover is allowed per portal via the flag, but the mock is not deleted until all four are on the API.

---

## 10. Risk Register

| Risk | Severity | Likelihood | Mitigation | Source |
|---|---|---|---|---|
| Client-side PII leak persists because a portal keeps using the JSON file | Critical | High | Phase A containment; Phase E projections; Phase J deletion; `VITE_DATA_SOURCE` flag | BIP §15.3; FAR P0-3 |
| Status enum mismatch breaks transitions | Critical | High | Phase B contract freeze; JS/PG/API parity test; delete rank map | BIP §15.3; FAR H1 |
| Agency/admin buttons remain mock after backend ships | High | High | Explicit A workstream; per-portal acceptance criteria; remove local arrays | BIP §15.3; FAR H3, A8 |
| Demo shortcuts break when real rules land | High | Medium | `DEMO_MODE` server-gated; production strip; sales demo tag | BIP §15.3; D8 |
| Payment/KYC vendor lead time | High | Medium | Adapter pattern; stubs in Phases 1–5; start vendor onboarding in Phase B | BIP §15.3 |
| WhatsApp template approval delay | Medium | High | Start BSP onboarding early; SMS/email fallback | BIP §15.3 |
| PostGIS unavailable on the managed database | Medium | Low | Verify provider before Phase D; fallback to haversine with documented limitation | BIP §15.3 |
| Single-booking UI assumptions | Medium | Medium | API is multi-booking; update list views in Phase D/J | BIP §15.3 |
| Admin isolation regresses in unified dev host | High | Medium | Production separate origin; CI check; no public link | BIP §15.3; FAR P0-2 |
| Migration/backfill errors | Medium | Medium | Expand/contract; staging rehearsal; backups | BIP §15.3 |
| Scope creep from multi-agency plan | High | Medium | D5 decision; defer zones to a separate phase | BIP §15.3 |
| No backend engineer availability | High | Medium | Phase B–E contract/tests make handoff safe; contract work can be contracted | BIP §15.3 |
| Removing demo shortcuts makes the sales demo less impressive | Medium | High | Keep a tagged `DEMO_MODE` build with obviously fake data; never merge into production | FAR P0-5; D8 |
| Tailwind build-time migration causes visual drift | Medium | Medium | One shared config from tokens; before/after screenshots; separate PR from component changes | FAR H15 |
| Package manager/lockfile drift breaks CI | Medium | High | CR-2; one lockfile; one command surface | FAR R6; CR-2 |
| `typecheck` remains a no-op and gives false confidence | Medium | High | CR-4; remove or redefine; do not claim type safety | FAR §2, §10 |
| Quote/booking mismatch persists until server pricing | High | Medium | Phase D interim fix (same catalog); server pricing closes it | FAR H16 |
| Payment/completion ordering is implemented twice | High | Medium | CR-1 sign-off before Phase E; one state machine; one set of guards | FAR P0-6; BIP §7.1 |

---

## 11. Operating Rules

### 11.1 Change control

1. **No new endpoint, table, status, socket event, or job** without updating BIP and this plan. The API surface is a contract, not an implementation detail.
2. **No local domain logic** in a portal. If a rule matters, it belongs in the API and, where pure, in `shared-utils`.
3. **No UI redesign** during remediation. Wiring changes data sources and handlers, not layout, colors, copy, or routes.
4. **No TypeScript.** No `.ts`, `.tsx`, or `tsconfig.json`. Use `.js`, `.jsx`, `.mjs`, JSDoc where helpful, and Zod for runtime validation. `[AGENTS.md hard rule 2; BIP §4.6]`
5. **No raw KYC data.** Provider tokens/status only. `[BIP §8.3]`
6. **No client-generated money artifacts.** No VPA, UTR, QR payload, or `paid` flag that the server did not issue. `[FAR P0-8]`
7. **No wildcard CORS.** Explicit allowlist. `[FAR P0-3; BIP §8.7]`
8. **No silent catch.** Surface `error`/`isLoading`; never show success before the mutation resolves. `[FAR A5]`

### 11.2 PR checklist

- [ ] Does the change map to a FAR ID or BIP section?
- [ ] Does it preserve UI layout/colors/fonts/copy/routes?
- [ ] Does it add a contract change? If yes, is `packages/shared-types` updated and versioned?
- [ ] Does it add a migration? If yes, C review and expand/contract plan.
- [ ] Does it add PII, OTP/PIN, or money handling? If yes, negative tests and audit event.
- [ ] Does it add a client-side status/price/paid flag? If yes, reject.
- [ ] Did `npm.cmd run build` pass?
- [ ] Did the relevant unit/integration/E2E tests pass?
- [ ] Was `.ai/progress.md`/`.ai/activeContext.md` updated?

### 11.3 Documentation updates by phase

| Event | Update |
|---|---|
| Contract/enum change | `packages/shared-types`, `docs/backend-schema.md`, `docs/workflow.md`, OpenAPI |
| Migration/schema change | `packages/db`, `.ai/systemPatterns.md`, `docs/backend-schema.md` |
| New env var/script | `.ai/techContext.md`, `README.md`, `.env.example` |
| Phase complete | `.ai/progress.md` (move to shipped) |
| Blocker/decision | `.ai/activeContext.md` |
| Bug/gotcha | `.ai/progress.md` known bugs |
| Frontend finding closed | `docs/FRONTEND_AUDIT_REPORT.md` status note or a linked closure PR |
| Backend phase complete | `docs/BACKEND_IMPLEMENTATION_PLAN.md` progress note |

---

## 12. Immediate Next Actions (First 10 Working Days)

These are ordered. Do not start a later item while an earlier blocking decision is unresolved.

1. **Record D1, CR-2, CR-3, and CR-4.** D1 (NestJS JS vs Fastify), CR-2 (npm vs pnpm), CR-3 (fail-closed pre-backend auth), CR-4 (`typecheck` removal). `[BIP Appendix E; CR-2–CR-4]`
2. **Start Phase A containment.** Remove sibling portal imports/routes, fail-closed auth, worker self-approval, hardcoded OTP/PIN, demo auto-fill, fake payments, and the auto-approval timer. `[FAR §8 Phase 0]`
3. **Add the missing test script and real lint/test tasks.** Run the 28 tests through the documented command. `[FAR §7; BIP Appendix E item 4]`
4. **Freeze `packages/shared-types/contracts.js` + `schemas.js`.** Delete orphaned `.ts` files. `[BIP Appendix E item 2]`
5. **Scaffold `apps/api` + `/health` + `/ready` + error envelope + request ID.** `[BIP Appendix E item 5]`
6. **Add `packages/db` migration runner + `0001`/`0002`.** Verify `postgis` and `pgcrypto`. `[BIP Appendix E item 6]`
7. **Add `docker-compose.yml` (PostGIS + Redis) and `.env.example`.** `[BIP Appendix E item 7]`
8. **Implement CI:** install → lint → unit → migrate-from-scratch → contract → builds. `[BIP §14.3]`
9. **Implement `users`, `auth_sessions`, `otp_challenges`, and customer OTP auth.** `[BIP Appendix E item 8]`
10. **Implement agency/worker/admin login and the audience guard.** `[BIP Appendix E item 9]`
11. **Write the first negative tests:** customer token cannot call a worker route; worker token receives no address before release. `[BIP Appendix E item 10]`
12. **Adopt the canonical enum in both stores** and delete the duplicate rank map. `[FAR H1]`
13. **Fix the 204 state-push handling and make callers check the result.** `[FAR H6; BIP F13]`
14. **Update `.ai/activeContext.md` and `.ai/progress.md`** with the decisions, phase status, and new known bugs. `[AGENTS.md end-of-session protocol]`

---

## Appendix A — Finding Coverage Matrix

Every finding in FAR must have a containment action and a closure phase. “Contained” means the production build no longer exposes it; “closed” means the server enforces it with a test.

### A.1 P0 findings

| ID | Finding | Contained in | Closed in | Closure evidence |
|---|---|---|---|---|
| P0-1 | Portals unauthenticated; `/admin` reachable; any credentials accepted | A-1 | C-3 | Four role logins; `/auth/me` gate; cross-role 403; admin separate origin |
| P0-2 | Admin/agency/worker code in customer bundle | A-1 | J-4/J-5 | Customer `dist` has no sibling portal chunks; CI grep; admin separate origin |
| P0-3 | OTP/PIN/PII hardcoded or plaintext; wildcard CORS; reset endpoint | A-2 | C-1/E-2/E-4 | Server CSPRNG hash+ciphertext; no OTP/PIN in projections; CORS allowlist; reset removed |
| P0-4 | Worker self-grants owner’s second permission | A-2 | E-2 | Release row is the only source; worker direct call 403; negative projection test |
| P0-5 | OTP/PIN disclosure and demo bypass controls | A-3 | E-5 | Generic errors; no PIN labels; no auto-fill/simulate in production; server verification |
| P0-6 | Review/PIN/payment gates not enforced | A-3 | E-4/F-1 | `REVIEW_REQUIRED`; PIN hash verify; payment webhook/ledger; CR-1 sign-off |
| P0-7 | Hardcoded KYC PII and unlogged reveal | A-2 | C-2/H-3 | Invalid placeholders; provider token only; step-up + reason + audit |
| P0-8 | Fake payments/payouts; conflicting UPIs | A-3 | F-1/F-2/F-3 | Server intent/QR; one VPA source; webhook capture; server payout/UTR |

### A.2 High-severity findings

| ID | Finding | Phase | Acceptance |
|---|---|---|---|
| H1 | Three status vocabularies | B/D | One JS/PG/API enum; rank map deleted; contract test |
| H2 | `safeTransition` bypasses the state machine | D | String overload removed; `InvalidTransitionError` surfaced; no silent success |
| H3 | Agency queue hardcoded; toast-only actions | D | Queue from API; approve/assign/cancel persist; no BK-4021/4022 seed |
| H4 | Five-second auto-approval | A | Timer deleted; booking stays `BOOKING_PLACED` until agency action |
| H5 | Completion QR effect misses status change | A/D | `booking?.status` in deps or `canPay` selector; QR opens on the server transition |
| H6 | `pushLiveState` parses HTTP 204 as JSON | A/B | 204 returns `true`; callers check result; test |
| H7 | State merge latches flags; wrong rank | A/G/J | Latch removed; booking-keyed/versioned state; server records authoritative |
| H8 | Three-second polling, last-write-wins | G | Socket/SSE; pause hidden; no full-object overwrite |
| H9 | Dispatch uses hardcoded Delhi target | D/E | Booking coords passed; nearest Bengaluru worker test |
| H10 | Standalone agency/admin cannot read state | A | Proxy or `VITE_API_URL`; no `index.html` parsed as JSON |
| H11 | Payment finalization creates fake 5-star reviews | A/F | `rating` null until explicit review; gateway event before paid |
| H12 | Timers/Leaflet leak; no cleanup | A/G | `map.remove()`; intervals cleared; CDN fallback |
| H13 | Client-side pricing is the only truth | D | Server recomputes; signed/authoritative total; integer paise |
| H14 | Booking validation too weak; success shown on failure | D | Server + form validation; success only after booking ID; error/loading states |
| H15 | Runtime Tailwind CDN in production | I | Build-time Tailwind from one shared config; no CDN; all four portals aligned |
| H16 | Quote and booked price diverge | D | One pricing call with `agencyServices`; server total authoritative |
| H17 | Agency links not reload-safe under `/agency` | A | `/agency/...` links or `basename="/agency"`; smoke test |
| H18 | Fonts/avatars hotlinked from third parties | I | Self-hosted WOFF2/avatars or local fallback; CSP/preconnect if retained |
| H19 | Tracking/ETA simulated; skip control | E/G | Real `watchPosition`; server ETA; simulation/skip removed |

### A.3 Redundancy and dead code

| ID | Finding | Phase | Acceptance |
|---|---|---|---|
| R1 | 16 of 22 `ui-kit` exports unused | I | Either adopt in agency/admin or delete; no local duplicates |
| R2 | `shared-hooks`, `shared-types`, `api-client` unused | I | Shared implementation or deleted; no duplicate fetch/toast/modal |
| R3 | Duplicate files and near-duplicate stores | I | One `App.css`, `main.jsx`, API layer; shared store/sync logic |
| R4 | Two conflicting service catalogs | B/I | `PEST_TYPES` only; mocks deleted or `fixtures/` test-only |
| R5 | Dead `/api/ai/quote` endpoint | I | Deleted or single client call to `/ai/quote` |
| R6 | Unused dependencies and inert tooling | A/I | Dependencies removed; one lockfile; real lint/test scripts |
| R7 | Duplicated brand constants/2,021 hex literals | I | Logo/tokens from `shared-config`; touched files migrated without visual drift |

### A.4 Accessibility and UX

| ID | Finding | Phase | Acceptance |
|---|---|---|---|
| A1 | Keyboard/a11y gaps | I | Actions are buttons; labels/alt/aria; modal focus trap/Escape/restore; lint rule |
| A2 | Unstable list keys | I | Stable IDs; no `key={i}` in reorderable lists |
| A3 | Huge mixed-responsibility components | I | Split by domain; <300 lines target |
| A4 | Raw HTML breaks app-ready architecture | I | Customer/worker primitives; agency/admin documented or migrated |
| A5 | Missing error boundaries/error states | H/I | Shared boundary; loading/empty/error; no success before mutation |
| A6 | Hardcoded demo personas/copy | A/I | `—`/`Unknown`; no other person’s identity; skeletons |
| A7 | Destructive actions lack confirmation | H | Confirmation with summary/reason; disabled while pending |
| A8 | Mock operations presented as real | H | API-backed or labeled demo; no local “approved/disbursed” |

### A.5 Tooling and CI findings (FAR §7)

| # | Finding | Phase | Acceptance |
|---|---|---|---|
| T1 | `npm test` is a no-op | A/B | Root test runs the customer suite + contract tests |
| T2 | Customer `test` script missing | A/B | `npm --prefix apps/customer-app test` runs 28 tests |
| T3 | `npm run lint` executes 0 tasks | A/B | Real lint task; fails on seeded violation |
| T4 | `npm run typecheck` executes 0 tasks | B | Removed or redefined per CR-4; no false type-safety claim |
| T5 | No E2E tests | I/J | Playwright config + four-portal smoke/lifecycle |
| T6 | Only one test file | B–J | Contract, auth, store, sync/204, privacy, payment tests |
| T7 | Docs/command drift (`dev.mjs`) | A/J | Docs match CLI, or CLI supports documented modes |
| T8 | Lockfile ambiguity | B | CR-2; one package manager/lockfile |
| T9 | Stale mojibake comment | I | Clean encoding in touched files |
| T10 | Bundle bloat from four portals | A/I | Customer build contains only customer code; budgets pass |

---

## Appendix B — Source Map

This table shows where each part of the plan comes from. It is the audit trail against “no hallucinations.”

| Plan section | Primary source | Secondary source |
|---|---|---|
| §0 reading rules | AGENTS.md; BIP §13.2; FAR §1 | — |
| §1 current state | FAR §1–§3; BIP §0–§2 | Repo verification 2026-11-01 |
| §1 target state | BIP §4–§7, §9, §12 | FAR §10 |
| §1 effort | BIP §12.1; FAR §8 | — |
| §2 baseline | FAR §2, §7; BIP §2.1–§2.4 | Repo verification 2026-11-01 |
| §3 D1–D11 | BIP §15.1 | — |
| §3 CR-1 | FAR P0-6 vs BIP ADR-02/§7.1 | This plan’s conflict analysis |
| §3 CR-2 | Root `package.json`; AGENTS.md; BIP §11.5 | FAR R6 |
| §3 CR-3 | FAR P0-1; Phase A/C sequencing | This plan’s conflict analysis |
| §3 CR-4 | FAR §10 vs AGENTS.md/BIP §4.6 | This plan’s conflict analysis |
| §3 CR-5 | BIP §6.3 vs §12.4 | This plan’s conflict analysis |
| §3 CR-6 | BIP §0 vs §9.3 | This plan’s count verification |
| §3 CR-7 | `docs/Implementation.md` | Read 2026-11-01 |
| §4 architecture | BIP §4.1–§4.9, §6.1, §8.1, §8.5 | FAR P0-2 |
| §4 invariants | BIP §6.5, §7.2, §8.2–§8.4; FAR P0-3–P0-8 | — |
| §5 work packages | BIP §12.1; FAR §8 | D6 ownership |
| §5 release gates | BIP §12.1, §16; FAR §10 | — |
| Phase A | FAR §8 Phase 0; P0-1–P0-8; §9 quick wins | — |
| Phase B | BIP §12.2 | FAR H1, H6, R4 |
| Phase C | BIP §12.3 | FAR P0-1, P0-7 |
| Phase D | BIP §12.4 | FAR H1–H3, H9, H13, H14, H16, H17 |
| Phase E | BIP §12.5 | FAR P0-4–P0-6, H5, H12, H19 |
| Phase F | BIP §12.6 | FAR P0-8, H11 |
| Phase G | BIP §12.7 | FAR H8, H12, H19 |
| Phase H | BIP §12.8 | FAR P0-7, A5, A7, A8 |
| Phase I | FAR §8 Phases 2–3 | BIP §12.2 (shared packages), §13.2 |
| Phase J | BIP §12.9, §13 | FAR §10 |
| §7 DoD | BIP §16; FAR §10 | — |
| §8 tests | BIP §14 | FAR §7, §8 |
| §9 schedule | BIP Appendix D | FAR §8 |
| §10 risks | BIP §15.3 | FAR P0/H findings |
| §11 operating rules | AGENTS.md; BIP §13.2, §14.3 | — |
| §12 next actions | BIP Appendix E | FAR §8 Phase 0 |
| Appendix C | BIP §6.1, §11.3–§11.4; AGENTS.md §5, §8 | — |

---

## Appendix C — Execution Reference

### C.1 Ports and URLs

| Service | Dev URL | Production |
|---|---|---|
| API | `http://localhost:4000` | HTTPS API origin |
| Customer | `http://localhost:3000` | Customer origin |
| Worker | `http://localhost:5176` | Worker origin |
| Agency | `http://localhost:5175` | Agency origin |
| Admin | `http://localhost:5174` | Separate admin origin |
| Health | `GET /health` | Internal |
| Readiness | `GET /ready` | Internal |
| OpenAPI | `GET /openapi.json`, `GET /api/docs` | Internal/staging |
| API base | `/api/v1` | `/api/v1` |

### C.2 Commands

```bash
# Infrastructure
docker compose up -d postgres redis

# Install (choose one package manager per CR-2)
npm.cmd install
# or: corepack pnpm.cmd install

# Migrate and seed
npm.cmd --prefix packages/db run migrate
npm.cmd --prefix packages/db run seed

# Run API + portals
node dev.mjs all

# Verify
npm.cmd run build
npx.cmd vitest run
npm.cmd --prefix apps/customer-app test
npm.cmd test
npm.cmd run lint
```

> Windows note: `npm.ps1`/`pnpm.ps1` may be blocked by execution policy. Use `npm.cmd`/`pnpm.cmd`, as the current environment does. `[BIP §11.5 note]`

### C.3 Required environment variables (from BIP §11.4)

`NODE_ENV`, `API_PORT`, `API_BASE_URL`, `CORS_ORIGINS`, `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_DOMAIN`, `PII_KEK`, `PII_KEY_VERSION`, `INTEGRATION_MODE`, `PAYMENT_PROVIDER`, `PAYMENT_KEY_ID`, `PAYMENT_KEY_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `KYC_PROVIDER`, `KYC_API_KEY`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `SMS_API_KEY`, `SMS_SENDER_ID`, `EMAIL_API_KEY`, `EMAIL_FROM`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_KEY`, `S3_SECRET`, `ADMIN_IP_ALLOWLIST`, `DEMO_MODE`, `LOG_LEVEL`, `OTP_TTL_SECONDS`, `GEO_FENCE_RADIUS_M`, `OWNER_APPROVAL_TIMEOUT_MIN`.

### C.4 What is explicitly not authorized by this plan

- No production deployment of the current unauthenticated portals.
- No new vendor contract before D2–D4.
- No TypeScript migration.
- No multi-agency marketplace or zone routing.
- No UI redesign or copy rewrite.
- No new endpoint/table/status outside BIP.
- No claim that a P0 is closed based only on containment.

---

## Appendix D — Plan Completion Criteria

This plan is complete when:

1. Every P0 in Appendix A has a **closed** status with linked evidence.
2. Every H/R/A finding is either fixed or explicitly deferred with an approved reason.
3. RG-5 is green.
4. The mock file and Vite middleware are deleted.
5. The unified frontend/backend DoD in §7.2 is checked.
6. `.ai/progress.md`, `.ai/activeContext.md`, `docs/TRD.md`, `docs/backend-schema.md`, and `README.md` match the implementation.

Until then, this document is the execution baseline; changes to scope require a dated update to this plan and the corresponding source document.

---

*End of plan. This document synthesizes BIP and FAR only. Where the sources disagreed, the disagreement is recorded in §3 and resolved by an explicit decision rather than an assumption.*





