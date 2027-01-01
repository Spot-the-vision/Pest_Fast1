# Easy HiCare — Project Progress

## 1. What's Shipped (✅ Fully Shipped)

- [x] **Monorepo Architecture & Governance:**
  - Unified 4 frontend apps (`customer-app`, `worker-app`, `agency-dashboard`, `admin-dashboard`) and `apps/api` under Turborepo and npm workspaces.
  - Standardized on `npm@10.8.2` (resolved CR-2); removed duplicate pnpm configs.
  - Extracted 7 shared packages (`@pest-free/ui-kit`, `@pest-free/shared-config`, `@pest-free/shared-utils`, `@pest-free/shared-hooks`, `@pest-free/api-client`, `@pest-free/shared-types`, `@pest-free/db`).
- [x] **Zero TypeScript & Contract Freeze (Phase B / B-1):**
  - Removed all orphaned TypeScript files (`agency.ts`, `booking.ts`, etc.) from `packages/shared-types`.
  - Created canonical JavaScript contracts (`packages/shared-types/contracts.js`) and Zod validation schemas (`packages/shared-types/schemas.js`).
  - Added contract parity test (`contracts.test.js`) proving 100% enum parity with database migrations.
- [x] **Frontend Containment (Phase A):**
  - **Fail-Closed Auth Gates (A-1):** Implemented auth login gates in Worker, Agency, and Admin portals; production builds fail closed; dev demo bypasses gated under `import.meta.env.DEV && VITE_DEMO_MODE === 'true'`.
  - **Secret & PII Secrecy (A-2):** Dynamic OTP generation replaces hardcoded values; removed worker self-approval bypasses; masked raw Aadhaar and PAN numbers.
  - **Fake Flow Containment (A-3):** Removed 5s auto-approval timer in customer store; disabled fake instant payout in production builds; decoupled rating and reviews.
  - **Correctness & Memory Leaks (A-4):** Safe HTTP 204 No Content handling in `api-client`; added Leaflet `map.remove()` cleanup in `CustomerRadarMap.jsx` and `WorkerMiniMap.jsx`.
- [x] **Database & Backend Skeleton (Phase B / B-3 & B-4):**
  - Scaffolding `packages/db` with migration runner `migrate.js` tracking `schema_migrations`.
  - SQL migrations `0001_extensions.sql` and `0002_enums.sql`.
  - Scaffolded `apps/api` in pure JavaScript ESM with `/health`, `/ready`, `/api/v1/contracts`, and error envelope.
  - Created `docker-compose.yml` (PostGIS 16 + Redis 7) and `.env.example`.
- [x] **Phase C — Identity, Profiles, and KYC (BIP Phase 1):**
  - Database Migration `0003_auth_tables.sql` (8 core identity and KYC tables).
  - Native Node RFC 7519 JWT signing/verifying, Scrypt password hashing, HMAC-SHA256 OTP hashing.
  - Authentication endpoints: `/auth/customer/otp`, `/auth/customer/verify`, `/auth/worker/login`, `/auth/agency/login`, `/auth/admin/login`, `/auth/me`, `/auth/logout`.
  - Profiles & KYC workflows: customer profile/address management, technician duty toggle, agency KYC application queue.
- [x] **Phase D — Catalog, Pricing, and Booking Lifecycle (BIP Phase 2):**
  - Database Migration `0004_catalog_and_bookings.sql` and Catalog Seeds `0002_catalog_seed.sql`.
  - Server-authoritative integer paise pricing with tamper detection (`400 PRICE_TAMPER_ATTEMPT`).
  - Idempotency engine (ADR-07) and monotonic reference generator `EHC-YYYY-NNNNN`.
  - Customer app `placeBooking` calls `POST /bookings`; agency dashboard queue loads real bookings.
- [x] **Phase E — Dispatch, Privacy, and Field Execution (BIP Phase 3):**
  - Database Migration `0005_dispatch_and_execution.sql`.
  - Role-based PII serialization enforcing Invariant I-3 (pre-release masked name, proxy phone, locality only).
  - Geofence enforcement on arrival (500m radius).
  - Doorstep OTP with 5-attempt lockout; chemical safety checklist verification.
  - Mandatory customer review gate (Invariant I-4) before completion PIN.
- [x] **Phase F — Payments, Settlements, and Double-Entry Ledger (BIP Phase 4):**
  - Database Migration `0006_payments_and_ledger.sql`.
  - UPI intent & QR generation, webhook processing with idempotent capture.
  - Doorstep cash confirm with double-entry ledger posting.
  - Worker earnings & instant IMPS payout; admin agency settlements disbursement.
  - Strict algebraic zero-balance double-entry accounting ledger invariant.
- [x] **Phase G — Realtime, Live GPS Telemetry, and Jobs (BIP Phase 5):**
  - Database Migration `0007_telemetry_and_notifications.sql`.
  - Realtime room authorization across `/tracking`, `/dispatch`, `/admin` with worker snooping prevention.
  - Telemetry rate throttling (1 ping/s) and dynamic ETA floor (60s).
  - Emergency SOS broadcast; async background jobs engine with retries and DLQ.
- [x] **Phase H — Admin Kernel, Compliance, and Security Hardening (BIP Phase 6):**
  - Database Migration `0008_admin_kernel_and_audit.sql`.
  - System config kill switches (`maintenance_mode` 503, `geo_lock_enabled` bypass with audit).
  - PII cryptographic vault with TOTP step-up authentication.
  - Customer disputes engine integrated with ledger refunds; immutable audit logs with CSV export.
  - AdminModals and AdminServicesAuditTab UI wiring.
- [x] **Phase I — Frontend Consolidation and Quality (FAR Phases 2–3):**
  - Upgraded `@pest-free/ui-kit/Modal.jsx` with `aria-labelledby`, React `useId()`, and Escape keyboard listener.
  - Verified 100% of images have `alt` tags (0 missing monorepo-wide).
  - Added SEO and PWA meta descriptions to all portal `index.html` files.
  - Added document visibility optimization in `AdminServicesAuditTab.jsx` to pause polling when tab is hidden (FAR H8).
  - Removed dead AI middleware stubs from Vite configs.
- [x] **Phase J — Frontend Cutover and Mock Decommission (BIP Phase 7):**
  - Implemented `API Client v2` structured resource modules in `packages/api-client/resources.js`.
  - Standardized all 4 Vite configs to proxy `/api/v1` to `http://localhost:4000`.
  - Updated `dev.mjs` to launch backend API on port 4000 alongside Vite development servers.
  - Suppressed mock state file writes when live API is active (BIP §13.2 Rule 6), with instant rollback via `VITE_DATA_SOURCE=mock`.
- [x] **Testing & Verification Suite:**
  - **113/113 automated Vitest tests passing green** (`npm test`):
    - 28 booking/state tests
    - 8 contract parity tests
    - 16 auth/profile/KYC tests
    - 9 catalog/pricing/booking lifecycle tests
    - 11 field execution/privacy/review-gate tests
    - 11 payments/ledger/settlements tests
    - 11 realtime/sockets/telemetry/jobs tests
    - 12 admin kernel/kill-switches/disputes/PII tests
    - 7 API Client v2 resource module tests
  - Turborepo parallel build check (`npm run build`) passing 100% green across all 4 portal packages in ~970ms.
- [x] **UI Rollback & Layout Remediation (Post-`5509c0c` Targeted Restore):**
  - Restored the Customer Portal Hero Landing Page (`isLandingView`) from pre-`5509c0c` (`9b25c42`) inside `apps/customer-app/src/CustomerView.jsx` while preserving Phase C/J backend API persistence (`httpClient` address sync) and booking state enhancements.
  - Eliminated Admin Dashboard (`/admin`) horizontal overflow across `1920px`, `1440px`, `1280px`, `1024px`, `768px`, and `390px` viewports (`App.jsx`, `PlatformOverview.jsx`, `FinancialsTab.jsx`, `KycTab.jsx`, `DisputesTab.jsx`, `AdminServicesAuditTab.jsx`) while keeping all Management & Core actions and `AdminServicesAuditTab` intact.
- [x] **Onboarding, Dispatch Queue & Sidebar Fixes (Latest):**
  - Customer checkout (`BookSection.jsx`, `CustomerView.jsx`) now gates `Confirm & Dispatch` / `Confirm Free Inspection` behind a login/signup popup requiring Name, Mail *, Mobile *, mandatory 4-digit OTP, and exact GPS pin location before confirming booking.
  - Technician sidebar (`apps/worker-app/src/index.css`, `apps/customer-app/src/index.css`) prevents `white-space: nowrap` leakage from overlapping labels over nav badges (`0` overlap verified via Playwright at `1280px`).
  - Agency Dispatch Queue (`apps/agency-dashboard/src/pages/Dashboard.jsx`, `packages/shared-utils/booking.js`) fixes card horizontal overflow (`2xl:grid-cols-4`, `min-w-0`, wrapping pills) and applies 3-tier `allocateTechnicianForSlot` scheduling (Free+Nearest `<=4h`, Free with slot buffer, Least Working delayed `1-2+` days).
  - Agency Join (`GSTIN` + Agency Name + Reg ID), Admin approval with Unique Agency Registration Code (`EHC-AGY-XXXX`) + SMS/Email notifications, and Agency Mobile + OTP login (`apps/agency-dashboard/src/App.jsx`, `apps/admin-dashboard/src/pages/KycTab.jsx`, `apps/api/`).
  - Technician 2-step KYC onboarding with Unique Agency Code auto-mapping and Agency + Admin dual-approval gate (`apps/worker-app/src/App.jsx`, `apps/api/`), verified with `119/119` Vitest tests, Turborepo production build, and live Playwright E2E tests.

- [x] **Supabase PostgreSQL Live Wiring & Zero Local DB Policy:**
  - Added Rule 5 (**Zero Local Storage & Zero Local DB**) to `rules.md` and removed `.pest-free-live-state.json` Vite middleware from `apps/customer-app/vite.config.js` and `apps/worker-app/vite.config.js`.
  - Added `apps/api/src/common/db.js` (`pg.Pool` with SSL, `.env` loader, deterministic `toUuid`/`fromUuid` mapping) and `apps/api/src/common/supabaseSync.js` connecting all 28 required Supabase tables (`public.*`) with startup seeding, hydration, and write-through persistence.
  - Updated `apps/api/src/main.js`, `apps/api/src/router.js` (`/ready` live DB health check), and `apps/api/src/common/store.js` (`persistedMap` / `persistedArray` wrappers).
  - Verified live Supabase hydration (`users: 6`, `bookings: 1`, `service_catalog: 7`, `system_config: 9`), `119/119` Vitest tests, and `4/4` Turborepo builds.

---

## 2. In Progress (🚧 In Progress)

- [ ] Production Staging Smoke Testing & End-to-End Cypress/Playwright flow verification.

---

## 3. Planned / Next Up (📋 Backlog)

- [ ] **Capacitor Mobile Packaging:**
  - Wrapping `apps/customer-app` and `apps/worker-app` into native Android APKs.
- [ ] Production Deployment to Cloud Infrastructure (Docker Compose / Kubernetes).
