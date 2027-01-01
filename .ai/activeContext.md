# Easy HiCare — Active Context

## 1. Current Sprint & Focus
- **Primary Objective:** Execute Master Implementation Plan (`docs/COMPLETE_IMPLEMENTATION_PLAN.md`).
- **Phase Status:**
  - ✅ **PHASE A (Frontend Containment)**: COMPLETED.
  - ✅ **PHASE B (Contracts & Foundation)**: COMPLETED.
  - ✅ **PHASE C (Identity, Profiles, and KYC)**: COMPLETED.
  - ✅ **PHASE D (Catalog, Pricing, and Bookings)**: COMPLETED.
  - ✅ **PHASE E (Dispatch, Privacy, and Field Execution - BIP Phase 3)**: COMPLETED.
  - ✅ **PHASE F (Payments, Settlements, and Double-Entry Ledger - BIP Phase 4)**: COMPLETED.
  - ✅ **PHASE G (Realtime, Live GPS Telemetry, and Jobs - BIP Phase 5)**: COMPLETED.
  - ✅ **PHASE H (Admin Kernel, Compliance, and Security Hardening - BIP Phase 6)**: COMPLETED.
  - ✅ **PHASE I (Frontend Consolidation and Quality - FAR Phases 2–3)**: COMPLETED.
  - ✅ **PHASE J (Frontend Cutover and Mock Decommission - BIP Phase 7)**: COMPLETED.
- **Verification Milestone:** 113/113 Vitest tests passing across 9 test suites; Turborepo builds 4/4 packages cleanly in ~970ms.
- **Current Workspace Target:** `d:\Startup\Pest_Fast` standardized on npm workspaces (`packageManager: "npm@10.8.2"`), Turbo 2.0 builds, and single-port dynamic runner on `:3000` with concurrent backend on `:4000`.

---

## 2. Recent Decisions Recorded & Resolved
- **D1 (Framework Flavour):** Standardized on pure JavaScript ESM API (`apps/api`) with Zod request validation, standardized error envelope, and request correlation IDs.
- **D3 (Identity & Token Model):** Implemented native Node cryptography RFC 7519 JWT signing/verifying and Scrypt password hashing. Audience separation (`customer`, `technician`, `agency`, `admin`) prevents cross-role token elevation.
- **D5 (Server-Authoritative Pricing):** `POST /bookings` calculates pricing in integer paise via `calculateMultiServicePrice()` with DB catalog as `customServices`. Price tampering (> ₹1 difference) throws `400 PRICE_TAMPER_ATTEMPT`.
- **D8 (Demo Mode Containment):** Preserved sales demo bypasses under strict `import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === 'true'` gates. Production builds fail-closed and exclude bypasses.
- **CR-1 (Completion & Payment Ordering):** Adopted BIP canonical 8-status booking model (`BOOKING_PLACED` → `AGENCY_APPROVED` → `TECHNICIAN_ACCEPTED` → `ON_THE_WAY` → `ARRIVED` → `IN_PROGRESS` → `COMPLETED`, plus `CANCELLED`). Review gate is enforced via timestamps; payment lifecycle is decoupled (`PENDING`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `REFUNDED`).
- **CR-5 (Phase D Manual Assignment):** Allowed manual technician assignment in Phase D on `POST /agency/bookings/:id/approve` prior to auto-dispatch in Phase E.
- **ADR-07 (Idempotency Engine):** Enforced `Idempotency-Key` header on booking creation and approval. Conflicting body throws `409 IDEMPOTENCY_CONFLICT`; matching body returns identical stored response.
- **Phase J Cutover Policy:** `VITE_DATA_SOURCE=api|mock` per portal. When `api` (default), local state file writes are completely suppressed (`.pest-free-live-state.json` decommissioned) while retaining immediate rollback by setting `VITE_DATA_SOURCE=mock`.

---

## 3. Shipped in Phase I & Phase J (Consolidation, Cutover & Mock Decommission)
1. **API Client v2 Resource Modules (`packages/api-client/resources.js`):**
   - Resource namespaces for `auth`, `customers`, `bookings`, `worker`, `agency`, `payments`, `admin`, plus universal default export `api`.
   - Injected helper methods on `httpClient`: `clearAuthToken`, `setAuthToken`, `getAuthToken`.
2. **Dev Orchestration & CLI Parity (`dev.mjs`):**
   - Aligned with AGENTS.md §8 execution commands (`node dev.mjs customer|admin|agency|worker|all`).
   - Automatically starts the backend API on `:4000` alongside Vite development server on `:3000`.
3. **Vite Proxy Standardization:**
   - All 4 portals (`customer-app`, `worker-app`, `agency-dashboard`, `admin-dashboard`) proxy `/api/v1` to `http://localhost:4000`.
4. **Mock File Decommission (BIP §13.2 Rule 6):**
   - Added `DATA_SOURCE` flag across customer store, worker store, and agency dashboard.
   - Suppressed writes to `.pest-free-live-state.json` during live API mode; clean zero-leak cutover.
5. **Accessibility & Frontend Quality:**
   - 0 missing image `alt` attributes across the monorepo.
   - `Modal.jsx` upgraded with `aria-labelledby`, React `useId()`, and Escape keyboard listener.
   - Meta descriptions added to all portal `index.html` documents.
   - `AdminServicesAuditTab.jsx` pauses polling when `document.hidden` (FAR H8).
   - Removed dead `/api/ai/*` middleware stubs from Vite configs.
6. **Automated Verification:**
   - Created `resources.test.js` validating client resources and auth management.
   - **113/113 Vitest tests passing green.**
   - Turborepo parallel build check builds all 4 packages in under 1 second.
