# Easy HiCare — Frontend Audit Report

**Date:** 1 November 2026  
**Scope:** `apps/customer-app`, `apps/worker-app`, `apps/agency-dashboard`, `apps/admin-dashboard`, `packages/ui-kit`, `packages/shared-*`, `packages/api-client`, build/test configuration  
**Out of scope:** Backend implementation (`apps/api` is empty), UI redesign, brand changes  
**Method:** Static code review, cross-file grep, duplicate-file hashing, production build inspection, unit-test/build execution. No browser E2E, load, or penetration testing was performed.

---

## 1. Executive Summary

The four portals are functional **demo frontends**, not production-ready clients. The production build succeeds and the 28 pure-JavaScript unit tests pass, but the current implementation has release-blocking security, privacy, and correctness problems:

- All four portals are effectively unauthenticated, and the super-admin console is reachable at `/admin` from the unified customer host.
- The customer bundle contains the admin/agency/worker portal code, including the admin console, violating the "hidden admin surface" rule.
- OTPs, completion PINs, full addresses, and phone numbers are hardcoded or stored in plaintext in the shared live-state file and every client store.
- A worker can grant the agency's "second permission" to themselves; the worker store also exposes a method that auto-unlocks contact/location five seconds after accepting a job.
- The worker UI contains "Auto-Fill OTP", "Auto-Fill PIN", and "Simulate Customer Review" controls that bypass the review gate.
- Booking approval is not wired to the agency dashboard; its booking queue is hardcoded and "Assign Tech" / "Confirm" only show toasts.
- The customer store auto-approves a booking five seconds after creation, bypassing the required owner approval.
- Payment and payout screens simulate money movement with random UTRs, and customer/worker screens use different hardcoded UPI VPAs.
- The canonical booking state machine exists in `packages/shared-utils/booking.js`, but the stores bypass it through `safeTransition`.
- The quote shown on the booking form is calculated with the agency's catalog, but `placeBooking` recalculates it with the default catalog, so the stored total can differ from the price the customer approved.
- Agency links (`/worker-fleet`, `/`) are written for the standalone app; in the unified `:3000` host they are not reload-safe and resolve to the customer portal on refresh or deep link.
- Typography and avatars are hotlinked from Google Fonts, Unsplash, and `lh3.googleusercontent.com`; blocked networks lose styling and images.
- "Live" technician tracking and the ETA are simulated in the customer store, and the worker can skip the ETA; no worker GPS is ever streamed.

The most important non-security issue is **redundancy**: most of `@pest-free/ui-kit`, `@pest-free/shared-hooks`, `@pest-free/shared-types`, and `@pest-free/api-client` is unused, while the same Toast/Modal/StatCard/SectionHeader/API-sync logic is reimplemented inside the apps. This makes fixes slower and guarantees drift. Separately, the customer, agency, and admin builds depend on the runtime Tailwind CDN for styling, so a CDN outage or block renders three portals unstyled.

### 1.1 Release blockers (P0)

| # | Finding | Primary evidence |
|---|---|---|
| P0-1 | Portals are unauthenticated; `/admin` is reachable and accepts any credentials | `apps/agency-dashboard/src/App.jsx:8,30-37`; `apps/admin-dashboard/src/App.jsx:35,143-170`; `apps/customer-app/src/App.jsx:22` |
| P0-2 | Admin/agency/worker code is shipped in the customer bundle | `apps/customer-app/src/App.jsx:4-11`; built `App-*.js` chunks |
| P0-3 | OTP/PIN and PII are hardcoded or stored in plaintext | `apps/customer-app/src/lib/api/store.js:205-206`; `apps/worker-app/src/lib/api/store.js:170-172`; `.pest-free-live-state.json` |
| P0-4 | Worker can self-grant the owner's second permission | `apps/worker-app/src/pages/WorkerOverviewSection.jsx:250-259`; `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:710-718`; `apps/worker-app/src/lib/api/store.js:292-342` |
| P0-5 | OTP/PIN disclosure and demo bypass controls in worker UI | `apps/worker-app/src/lib/api/store.js:380,434`; `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:91-95,120-124,510-523` |
| P0-6 | Review/payment gates are not enforced in the stores | `apps/worker-app/src/lib/api/store.js:415-456`; `apps/customer-app/src/lib/api/store.js:383-413` |
| P0-7 | Hardcoded KYC PII and unlogged PII reveal | `apps/agency-dashboard/src/pages/Dashboard.jsx:108-143`; `apps/admin-dashboard/src/components/modals/AdminModals.jsx:389-419,432-518` |
| P0-8 | Fake payments/payouts and hardcoded UPI VPA | `apps/customer-app/src/pages/TrackSection.jsx:647,674-740,778`; `apps/customer-app/src/lib/api/store.js:391-413`; `apps/admin-dashboard/src/pages/FinancialsTab.jsx:12-14` |

### 1.2 What is healthy

- `npm run build` succeeds for all four apps.
- `npx vitest run` in `apps/customer-app` passes **28/28** tests.
- Pricing and booking-state pure functions are separated from UI and are testable.
- The brand token set is consistent across the four portals, and no brand changes are required to fix the findings; the styling *pipeline* is not consistent (see H15).
- `RadarMap`/Leaflet integration and the OTP/PIN screens have a clear intended flow; the problem is that the flow is not authoritative.

---

## 2. Verification Snapshot

| Command | Result | Notes |
|---|---|---|
| `npm run build` | ✅ Pass | All four Vite builds complete; customer build emits chunks for every portal |
| `npx vitest run` (in `apps/customer-app`) | ✅ 28/28 pass | Only test suite in the repo |
| `npm --prefix apps/customer-app test` | ❌ Fail | `Missing script: "test"`; `apps/customer-app/package.json` has only `dev`, `build`, `preview` |
| `npm test` (repo root) | ⚠️ Exit 0, no tests run | Turbo executes only the `build` dependency; no package has a `test` script |
| `npm run lint` | ⚠️ Exit 0, 0 tasks | No package defines `lint`; `.oxlintrc.json` files are inert |
| `npm run typecheck` | ⚠️ Exit 0, 0 tasks | No package defines `typecheck`; repo is JavaScript-only |

**Implication:** the documented verification commands give false confidence. A CI pipeline using `npm test` or `npm run lint` today would pass without executing a single test or lint rule.

---

## 3. Critical Findings

### P0-1 — All portals are effectively unauthenticated

**Severity:** Critical  
**Area:** Auth / authorization

**Evidence**

- `apps/agency-dashboard/src/App.jsx:8` initializes `isAuthenticated` to `true`, so the login screen is skipped on first load.
- `apps/agency-dashboard/src/App.jsx:30-37` prefills `agency@ecopest.com` / `password123` and `handleLogin` calls `onLogin()` without validating either field.
- `apps/admin-dashboard/src/App.jsx:35` initializes `isAuthenticated` to `true`.
- `apps/admin-dashboard/src/App.jsx:143-170` accepts any submit and sets `isAuthenticated(true)`; email/password are prefilled defaults with no check.
- `apps/customer-app/src/App.jsx:22` routes `/admin` to the admin app, and `apps/customer-app/src/App.jsx:24` routes `/technician` and `/worker` to the worker app. No auth check exists in `resolvePortal`.
- The worker app starts directly in the console; no login gate was found in `apps/worker-app/src/App.jsx`.

**Impact**

- Anyone who can reach the host can approve agencies/workers, review KYC, disburse payouts, view PII, and operate the admin kernel.
- The admin app's own `AGENTS.md` requires an internal-only, separate credential space; the current code violates that requirement.
- The agency login gives a false sense of security and stores demo credentials in source.

**Recommended fix**

1. Add server-issued sessions/JWT with role claims (`customer`, `worker`, `agency_owner`, `agency_staff`, `super_admin`).
2. Default all client auth state to `false`; never render a portal until `/auth/me` succeeds.
3. Remove prefilled credentials and client-side credential acceptance.
4. Gate `/admin`, `/agency`, and `/technician` at the server/reverse-proxy layer, not only in React.
5. Add an explicit 401/403 screen and redirect to the correct login surface.

---

### P0-2 — Admin/agency/worker code is shipped inside the customer bundle

**Severity:** Critical  
**Area:** Build isolation / information exposure

**Evidence**

- `apps/customer-app/src/App.jsx:4-6` lazy-imports `WorkerApp`, `AgencyApp`, and `AdminApp` from sibling apps.
- `apps/customer-app/src/App.jsx:9-11` imports all sibling stylesheets globally.
- `apps/customer-app/src/App.jsx:22-24` exposes `/admin`, `/agency`, `/technician`, and `/worker` from the same host.
- Production build emits `App-COUrhxMK.js` (81.7 kB), `App-p3nJzjxh.js` (163.5 kB), and `App-CrbB-uii.js` (173.6 kB) from the customer app; those chunks contain admin/agency/worker strings such as `Super-Admin Console` and `PII Vault`.

**Impact**

- The "hidden" admin surface is discoverable and downloadable by every customer.
- Admin/agency code and any future secrets bundled into those modules are exposed.
- Customer bundle size and CSS surface are inflated; style collisions are possible.
- A single deployment compromise exposes every role.

**Recommended fix**

- Deploy each portal independently (separate origins or subdomains) and remove cross-app imports from `customer-app`.
- If a unified dev host is still desired, use an external reverse proxy that routes `/admin`, `/agency`, `/technician` to separate builds/servers.
- Remove the global sibling CSS imports; import only `ui-kit` and the current portal's styles.
- Add a build-time check that fails if `admin-dashboard`, `agency-dashboard`, or `worker-app` source appears in the customer dependency graph.

---

### P0-3 — OTP, completion PIN, and PII are hardcoded or stored in plaintext

**Severity:** Critical  
**Area:** Privacy / secrets

**Evidence**

- `apps/customer-app/src/lib/api/store.js:205-206` hardcodes every booking's start OTP to `4058` and completion PIN to `1666`.
- `apps/worker-app/src/lib/api/store.js:170-172` contains the same values in its initial state.
- `apps/customer-app/src/lib/api/store.js:116-138` and `apps/worker-app/src/lib/api/store.js:27-50` POST `startOtp`, `completionPin`, `contactUnlocked`, customer coordinates, worker phone, and assigned worker details to `/api/state`.
- `.pest-free-live-state.json` currently contains the full address, `startOtp: "4058"`, `completionPin: "1666"`, `contactUnlocked: true`, and a worker phone number in plaintext.
- `.pest-free-live-state.json` is gitignored, but it remains a local file and is served by the Vite middleware to any caller.
- Both the customer and worker `/api/state` middleware set `Access-Control-Allow-Origin: *` (`apps/customer-app/vite.config.js:19-20,30-31`; `apps/worker-app/vite.config.js:19-20,30-31`), so any website can read and write the state.
- `apps/customer-app/vite.config.js:18-27` and `apps/worker-app/vite.config.js:18-27` also expose `/api/state/reset`, which deletes the state file without authentication.

**Impact**

- OTP/PIN values are not secrets; any portal or browser tab can read them.
- Customer address/phone and worker phone are exposed to every client.
- The same static values apply to every booking, so a code learned once works for all jobs.
- The wildcard CORS policy lets a malicious page exfiltrate the state or overwrite bookings/OTP flags while the user has the app open.
- Any caller can wipe bookings by hitting the unauthenticated reset endpoint.

**Recommended fix**

- Generate OTP/PIN server-side with a CSPRNG, store only a hash, bind to booking + role + expiry, and rate-limit attempts.
- Never include OTP/PIN in shared state, logs, error messages, or client stores.
- Replace `.pest-free-live-state.json` with a server API; if demo mode is required, keep it behind an explicit `DEMO_MODE` flag and use obviously fake, non-valid data.
- Mask customer/worker phone numbers and addresses by default; return full values only after the owner's second release and an audited request.

---

### P0-4 — Worker can self-grant the owner's "second permission"

**Severity:** Critical  
**Area:** Privacy invariant / role boundary

**Evidence**

- `apps/worker-app/src/pages/WorkerOverviewSection.jsx:250-259` renders a **"Grant Agency 1-Time Approval"** button in the worker app. It calls `agencyApproveBooking()`.
- `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:710-718` renders **"Grant Agency Clearance"** in the worker's locked-map state and calls the same function.
- `apps/worker-app/src/lib/api/store.js:292-300` `agencyApproveBooking` sets `contactUnlocked: true` and comments: "One-time agency approval directly unlocks actual phone and address!"
- `apps/worker-app/src/lib/api/store.js:303-315` `workerAcceptAndNavigate` also sets `contactUnlocked: true`.
- `apps/worker-app/src/lib/api/store.js:317-329` `workerAcceptJob` schedules `forceAgencyUnlock()` after 5 seconds; `:335-342` sets `contactUnlocked: true` and moves the booking to `ON_THE_WAY`. `workerAcceptJob` is not currently called from a visible button, but it is an exported store action reachable from any component or DevTools.

**Impact**

- The required two-step flow (owner approves assignment, owner separately releases contact/location) is collapsed into a worker-controlled action.
- A worker can obtain the customer's exact address, phone number, and GPS location without the owner's second permission.
- The UI text claims "agency clearance" while the worker is the one granting it, which is misleading and violates `apps/worker-app/AGENTS.md` and `apps/agency-dashboard/AGENTS.md`.

**Recommended fix**

- Remove both worker-side approval buttons and every worker-store method that mutates `contactUnlocked`.
- Make `ownerUnlockedContact` / `contactReleasedAt` writable only by an owner-scoped server endpoint.
- Enforce the transition `TECHNICIAN_ACCEPTED -> ON_THE_WAY` only through `OWNER_UNLOCK_CONTACT`; reject all other callers.
- Return masked name/proxy phone/area-only address until the release event is recorded.

---

### P0-5 — OTP/PIN disclosure and demo bypass controls in the worker UI

**Severity:** Critical  
**Area:** Review gate / secret handling

**Evidence**

- `apps/worker-app/src/lib/api/store.js:380` returns `Incorrect 4-digit Start OTP. (Customer OTP is ${expected})` — the error message discloses the correct OTP.
- `apps/worker-app/src/lib/api/store.js:434` returns `Incorrect Completion PIN. Customer screen displays PIN: ${expected}` — discloses the correct PIN.
- `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:91-95` `fillDemoOtp()` auto-fills the customer's OTP from the worker's own store.
- `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:120-124` `fillDemoCompPin()` auto-fills the completion PIN.
- `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:510-523` renders **"Simulate Customer Review"** and **"Auto-Fill PIN ({completionPin})"** controls. The button label itself prints the PIN.

**Impact**

- A worker can complete any job without the customer being present.
- A worker can fabricate a 5-star customer review and unlock the completion PIN.
- The mandatory review gate is cosmetic, not enforced.
- OTP/PIN values leak into screenshots, support tickets, and browser logs.

**Recommended fix**

- Return generic errors (`Invalid code`) and log details server-side only.
- Delete all auto-fill/simulate controls from production builds; if needed for demos, gate behind `import.meta.env.DEV` and a non-production flag.
- Require server-side verification that `customerReview` exists and that the PIN was issued to the current booking before accepting it.
- Do not display the PIN in any worker-facing label.

---

### P0-6 — Review, completion, and payment gates are not enforced in the stores

**Severity:** Critical  
**Area:** Business logic / data integrity

**Evidence**

- `apps/customer-app/src/lib/api/store.js:383-389` `submitCustomerReview` sets `customerReview` and `paymentQrGenerated` without checking `workCompletedByWorker` or booking status.
- `apps/worker-app/src/lib/api/store.js:429-456` `workerVerifyCustomerCompletionPin` accepts the PIN, transitions to `COMPLETED`, and credits earnings without checking that a customer review exists or that payment was received.
- `apps/worker-app/src/lib/api/store.js:415-421` `workerSimulateCustomerReview` creates a customer review from the worker side.
- `apps/customer-app/src/lib/api/store.js:391-413` `confirmCustomerPayment` finalizes a booking with `rating: customerReview?.rating || 5` and a default comment.
- `apps/customer-app/src/lib/api/store.js:401-402` therefore turns an unrated payment into a 5-star review.

**Impact**

- The review gate, completion PIN, and payment confirmation can be bypassed in any order.
- Ratings and reviews are not trustworthy; analytics and worker ranking are polluted.
- Worker earnings are credited before payment reconciliation.
- A customer can be marked as having paid without a gateway event.

**Recommended fix**

- Move the gate sequence to the server: `work_completed -> review_submitted -> pin_verified -> payment_captured -> completed`.
- Verify the PIN against a booking-scoped hash and require `review_submitted_at` to be set.
- Credit worker earnings only after a payment webhook or verified settlement.
- Store `rating` as `null` when no review exists; never default to 5.

---

### P0-7 — Hardcoded KYC PII and an unlogged PII reveal

**Severity:** Critical  
**Area:** Privacy / compliance

**Evidence**

- `apps/agency-dashboard/src/pages/Dashboard.jsx:108-109`, `:125-126`, `:142-143` contain mock Aadhaar numbers and PANs such as `ABCDE1234F` in client state.
- `apps/admin-dashboard/src/components/modals/AdminModals.jsx:389-419` contains `aadhaarPlain`, `phonePlain`, masked variants, and names/roles in source.
- `apps/admin-dashboard/src/components/modals/AdminModals.jsx:432` maps records for export; `:475` claims "All access logged to audit trail"; `:482-483` toggles the reveal with only a toast.
- `apps/admin-dashboard/src/pages/PlatformOverview.jsx:1093` toggles the masked PII view with only a toast; no audit event is sent.
- No audit API call exists in the PII reveal path.
- `packages/shared-utils/booking.js:67-70` embeds full customer name, proxy phone, and real phone in the booking factory.

**Impact**

- Real-looking PII ships in the JavaScript bundle and repository source.
- The admin PII vault is a client-side toggle, not a server-authorized reveal; the claimed audit trail does not exist.
- KYC data can be copied from the bundle without any access record.
- Violates the admin rule "mask by default, reveal on explicit action + audit log".

**Recommended fix**

- Replace all PII with clearly invalid placeholders (e.g. `XXXX XXXX XXXX`) in source and tests.
- Store KYC only as provider tokens/status server-side; never send raw Aadhaar/PAN to the browser.
- Implement a server endpoint for reveal that checks role, reason, and records an immutable audit event.
- Remove real names/phone numbers from shared factory defaults.

---

### P0-8 — Fake money movement and hardcoded UPI VPA

**Severity:** Critical  
**Area:** Payments / financial integrity

**Evidence**

- `apps/customer-app/src/pages/TrackSection.jsx:647` displays `pestfree@okaxis` as the verified UPI VPA.
- `apps/customer-app/src/pages/TrackSection.jsx:674-740` builds `upi://pay?pa=pestfree@okaxis...` URIs on the client for GPay/PhonePe/Paytm.
- `apps/customer-app/src/pages/TrackSection.jsx:778` generates the QR through `https://api.qrserver.com/...` with the VPA and amount in the URL.
- `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:603-604,613` generates a **different** QR/VPA (`easyhicare.ops@icici`) for the same booking, so the worker and customer screens point at different payment destinations.
- `apps/customer-app/src/lib/api/store.js:391-413` creates a random `UPI-######` transaction ID and marks the booking paid locally.
- `apps/worker-app/src/lib/api/store.js:459-475` `requestInstantPayout` fabricates a `UTR...` and marks the payout settled.
- `apps/admin-dashboard/src/pages/FinancialsTab.jsx:12-14` "Pay Now" marks a payout disbursed with a `UTR-RAZORPAYX-...` generated from `Date.now()`.

**Impact**

- Customers can pay a hardcoded VPA that may not belong to the platform; there is no order binding or amount verification.
- Customer and worker screens show different VPAs for the same job, so a payment can be sent to an account the platform does not reconcile.
- The QR generation sends the VPA and amount to a third-party image service.
- Fake UTRs and "Disbursed" states mislead operations and reconciliation.
- No payment webhook, ledger, refund, or idempotency exists.

**Recommended fix**

- Integrate a payment gateway (Razorpay/Cashfree/PhonePe) using server-created orders and UPI intents; never build payment URIs from client state.
- Verify amount, currency, booking ID, and signature server-side; record immutable ledger entries.
- Remove `api.qrserver.com`; render the QR locally from the gateway-issued intent.
- Make payout actions server-side, idempotent, and auditable; never generate UTRs in the browser.
- Until the gateway exists, label these screens "Demo only" and disable them in production builds.

---

## 4. High-Severity Correctness Findings

### H1 — Three conflicting status vocabularies

**Evidence**

- `packages/shared-utils/booking.js` uses `BOOKING_PLACED`, `AGENCY_APPROVED`, `TECHNICIAN_ACCEPTED`, `ON_THE_WAY`, `ARRIVED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.
- `apps/customer-app/vite.config.js:61` ranks `DRAFT`, `SEARCHING`, `CONFIRMED`, `ASSIGNED`, `EN_ROUTE`, `ON_THE_WAY`, `ARRIVED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.
- Components branch on `ON_THE_WAY`, `ARRIVED`, `IN_PROGRESS`, `COMPLETED`, while the worker store also passes `AGENCY_APPROVED` and `TECHNICIAN_ACCEPTED`; the customer store uses `BOOKING_PLACED`.
- The mock state / persisted state currently uses `COMPLETED`, while some UI copy and guards expect different names.

**Impact**

- The stale-state guard in `vite.config.js` cannot rank the canonical statuses correctly; unknown statuses fall back to rank `0`.
- UI branches silently miss states, and transitions appear to "do nothing".
- Analytics and support tooling cannot reliably group bookings.

**Fix:** define one enum in `packages/shared-types` (or a shared constants module), use it in the DB check constraint, API DTOs, stores, UI, and the dev middleware. Delete the duplicate rank map.

### H2 — `safeTransition` bypasses the state machine and swallows errors

**Evidence**

- `apps/customer-app/src/lib/api/store.js:16-25` and `apps/worker-app/src/lib/api/store.js:15-25`:

```js
function safeTransition(booking, targetOrEvent) {
  if (!booking) return booking;
  if (typeof targetOrEvent === 'string') {
    return { ...booking, status: targetOrEvent };
  }
  try {
    return transitionBooking(booking, targetOrEvent);
  } catch (_) {
    return booking;
  }
}
```

- Callers pass raw strings such as `'AGENCY_APPROVED'`, `'ON_THE_WAY'`, `'COMPLETED'`, and `'CANCELLED'`.
- The real `transitionBooking` enforces safety steps, after-photo, second permission, ETA, rating bounds, and cancellable statuses.

**Impact**

- Every domain guard is bypassed by the string branch.
- Invalid transitions fail silently; the UI still shows a success toast.
- The tested state machine is not the one used by the app.

**Fix:** remove the string overload; call `transitionBooking` with explicit events; surface `InvalidTransitionError` to the UI; never catch and ignore it.

### H3 — Agency booking queue is hardcoded and not wired to the workflow

**Evidence**

- `apps/agency-dashboard/src/pages/Dashboard.jsx:90-92` seeds two hardcoded bookings (`BK-4021`, `BK-4022`) in local `useState`.
- `:603-616` "Assign Tech" and "Confirm" only call `showToast(...)`; they do not update the booking, assign a worker, or notify other portals.
- The agency dashboard has no shared Zustand store or API call for bookings; only `agencyServices` is synchronized (`:27-60`).
- Customer/worker bookings are stored in their own Zustand stores and `/api/state`; the agency never reads them.

**Impact**

- The owner approval step promised by the product does not exist.
- The customer and worker can reach later states without agency action (see H4).
- The queue is cosmetic and resets on refresh.

**Fix:** move bookings to a shared server store; make `POST /bookings/:id/approve` and `POST /bookings/:id/assign` owner-scoped; subscribe all portals to the same source; remove hardcoded `bookings`.

### H4 — Customer store auto-approves bookings after five seconds

**Evidence**

- `apps/customer-app/src/lib/api/store.js:273-277`:

```js
setTimeout(() => {
  if (get().booking?.status === 'BOOKING_PLACED') {
    get().simulateCustomerStage('AGENCY_APPROVED');
  }
}, 5000);
```

**Impact**

- The required owner approval is bypassed automatically.
- The customer sees progress even when no agency has accepted the job.
- The agency dashboard remains unaware.

**Fix:** delete the timer. A booking stays `BOOKING_PLACED` until the server emits `AGENCY_APPROVED`.

### H5 — Completion QR modal can miss the status change

**Evidence**

- `apps/customer-app/src/pages/TrackSection.jsx:55-59`:

```js
useEffect(() => {
  if (paymentQrGenerated && !customerPaid && booking?.status === 'COMPLETED') {
    setQrModal(true);
  }
}, [paymentQrGenerated, customerPaid]);
```

- `booking?.status` is read but omitted from the dependency array.
- `apps/worker-app/src/lib/api/store.js:401-412` `workerMarkWorkFinished` sets `workCompletedByWorker: true` but does **not** transition the booking to `COMPLETED`.
- `workerVerifyCustomerCompletionPin` is what later sets `COMPLETED` (`:429-456`), which happens after review/payment in the intended flow.

**Impact**

- If the status changes to `COMPLETED` after the effect has already run, the QR modal never opens.
- The payment screen can become unreachable even though all visible flags look correct.
- The effect's dependency bug would be flagged by a working React hooks lint rule.

**Fix:** include `booking?.status` (and the full relevant state) in dependencies; make completion transition explicit; use a single `canPay` selector rather than combining flags.

### H6 — `pushLiveState` treats HTTP 204 as JSON

**Evidence**

- `packages/api-client/index.js:24-35` calls `res.json()` after any `res.ok`.
- `apps/customer-app/vite.config.js:75-76` (and the worker copy) returns HTTP 204 with an empty body for every successful POST.
- `res.json()` on an empty 204 body throws; the `catch` returns `null`.

**Impact**

- Every successful state push is reported as `null`.
- Callers cannot distinguish success from failure, so retries/error handling are impossible.
- The bug is masked because the stores ignore the result entirely.

**Fix:** return `true` on 204 (`if (res.status === 204) return true`), or return a JSON body (`{ ok: true }`) from the middleware. Make callers check the result.

### H7 — State merge latches flags and uses the wrong status rank

**Evidence**

- `apps/customer-app/vite.config.js:54-67`:

```js
const merged = { ...existing, ...incoming };
if (existing.workCompletedByWorker) merged.workCompletedByWorker = true;
if (existing.customerReview) merged.customerReview = existing.customerReview;
if (existing.pinVerifiedByWorker) merged.pinVerifiedByWorker = true;
if (existing.paymentQrGenerated) merged.paymentQrGenerated = true;
if (existing.customerPaid) merged.customerPaid = true;
```

- `:61` uses the non-canonical `STATUS_RANK` map.
- `:65-67` restores the existing status if its rank is higher, but `|| 0` treats unknown/canonical statuses as rank `0`.

**Impact**

- Once a flag is true, it can never become false; a new booking can inherit `customerPaid`, `customerReview`, or `pinVerifiedByWorker` from the previous one.
- Reset requires deleting the file; normal UI flows cannot clear the flags.
- Stale transitions are not reliably blocked because canonical statuses rank as `0`.

**Fix:** key state by booking ID, version each record, and derive flags from server records. Remove the global latch; enforce transitions with the canonical state machine. Add a migration/clear on booking creation.

### H8 — Three-second polling is last-write-wins and runs in background tabs

**Evidence**

- `apps/customer-app/src/CustomerView.jsx:89-94` polls `/api/state` every 3 seconds.
- `apps/worker-app/src/App.jsx:129-134` polls `/api/state` every 3 seconds.
- `apps/admin-dashboard/src/pages/AdminServicesAuditTab.jsx:29` polls every 4 seconds.
- Every mutation POSTs the full state object (`syncRemote`), so two tabs can overwrite each other.

**Impact**

- A stale tab can overwrite a newer transition.
- No version/ETag/conflict detection; no optimistic concurrency.
- Polling continues when the tab is hidden, wasting battery/CPU.
- "Real-time" UI is actually up to 3 seconds stale.

**Fix:** replace polling with WebSocket/SSE; include a `version` or `updatedAt` and reject stale writes; pause polling on `document.hidden`; or at minimum use a per-booking patch endpoint.

### H9 — Dispatch scoring uses a hardcoded Delhi target

**Evidence**

- `packages/shared-utils/booking.js:100` calls `scoreAndRankWorkers(CANDIDATE_WORKERS, { lat: 28.42, lng: 77.04 })` — Delhi coordinates.
- `packages/shared-config/constants.js:196-225` defines the candidate workers in Bengaluru (`12.925, 77.5938`, etc.).

**Impact**

- Distance score is effectively zero for every worker; ranking falls back to rating/load.
- "Nearest worker" dispatch is wrong for the entire Bengaluru dataset.
- Tests may pass because they do not assert the target coordinates.

**Fix:** pass the booking/agency coordinates into `AGENCY_APPROVE`; add a test asserting the nearest Bengaluru worker wins.

### H10 — Standalone agency/admin servers cannot read live state

**Evidence**

- Only `apps/customer-app/vite.config.js` and `apps/worker-app/vite.config.js` define the `/api/state` middleware.
- `apps/agency-dashboard/vite.config.js` and `apps/admin-dashboard/vite.config.js` have no middleware or proxy.
- `apps/agency-dashboard/src/pages/Dashboard.jsx:29` and `apps/admin-dashboard/src/pages/AdminServicesAuditTab.jsx:11` fetch `/api/state` relatively.
- On ports 5175/5174, that request returns the SPA `index.html` (HTTP 200), then `res.json()` throws and the code silently falls back to defaults.

**Impact**

- Standalone agency/admin dev servers show stale/default data.
- Only the unified `:3000` host works; the documented multi-port commands are misleading.
- Production deployments will fail unless a reverse proxy is added.

**Fix:** run one API server and proxy `/api` from every Vite config; or use `VITE_API_URL` consistently in every fetch. Remove the duplicated middleware.

### H11 — Payment finalization creates fake 5-star reviews

**Evidence**

- `apps/customer-app/src/lib/api/store.js:401-402` sets `rating: customerReview?.rating || 5` and a default "Excellent service..." comment.
- `apps/customer-app/src/lib/api/store.js:416-433` `submitCustomerReviewAndPay` also defaults to `customerPaid: true` and a completed record without gateway verification.

**Impact**

- Every unrated payment becomes a 5-star review.
- Worker ratings and dispatch priority are inflated.
- Customer feedback analytics are invalid.

**Fix:** keep `rating` null until an explicit review; require a gateway event before `customerPaid`; separate review and payment mutations.

### H12 — Timers and Leaflet maps leak; cleanup is incomplete

**Evidence**

- `apps/customer-app/src/lib/api/store.js:344-380` starts `etaInterval` and `workerMoveInterval`; they are cleared on some transitions but not on component unmount or app teardown.
- `apps/worker-app/src/lib/api/store.js:344-359` starts an ETA interval; `:324-328` schedules a `setTimeout` that can fire after the job/store is gone.
- `apps/customer-app/src/components/CustomerRadarMap.jsx:18-77` creates a Leaflet map but has no cleanup returning `map.remove()`.
- `apps/worker-app/src/components/WorkerMiniMap.jsx:14-63` has the same issue.
- Both maps depend on global `window.L` loaded from a CDN in `index.html`.

**Impact**

- Old Leaflet instances keep tile layers, markers, and event handlers alive after unmount; hot reload or StrictMode remounts can surface "Map container is already initialized".
- Timers continue updating state after unmount; memory leaks.
- If the CDN is blocked, maps render blank with no fallback.

**Fix:** return a cleanup that clears intervals/timeouts and calls `map.remove()`; import Leaflet as an npm module; render an explicit "map unavailable" fallback; pause ETA timers when hidden.

### H13 — Client-side pricing is the only source of truth

**Evidence**

- `apps/customer-app/src/lib/api/store.js:199-236` computes `priceCalc` in the browser and stores the entire `price`/`pricing` object on the booking.
- `syncRemote` sends that object to `/api/state`.
- There is no server-side price recomputation or signature.

**Impact**

- A customer can change the total/GST in DevTools or a proxy before submitting.
- Agency/admin revenue, payouts (55% of total), and GST reports are based on tampered values.
- Coupon/offer rules can be bypassed.

**Fix:** send only service IDs/property/plan; recompute on the server from the same shared pricing module; return a signed total; reject mismatches; use integer paise.

### H14 — Booking validation is too weak

**Evidence**

- `apps/customer-app/src/pages/BookSection.jsx:125-152` checks only presence of service/property/plan/day/slot/dispatch and `address.trim().length >= 10`.
- No phone, pincode, slot capacity, duplicate booking, service-area, or coordinate validation.
- `placeBooking` catches errors but `handleSubmit` always shows "Booking confirmed" and navigates.

**Impact**

- Invalid or incomplete bookings enter the system.
- Duplicate submissions are possible.
- Users see success even if `placeBooking` failed (the store sets `error`, but the UI does not check it).

**Fix:** validate on the server (and mirror in the form), require a valid phone/pincode/area, check slot capacity, and only show success after the API returns a booking ID. Handle `isLoading`/`error` explicitly.

### H15 — Production styling depends on the runtime Tailwind CDN

**Evidence**

- `apps/customer-app/index.html:16`, `apps/agency-dashboard/index.html:14`, and `apps/admin-dashboard/index.html:15` load `<script src="https://cdn.tailwindcss.com"></script>`.
- Each of those files also carries a large inline `tailwind.config` block; there is no shared config and no `tailwindcss` dependency in any `package.json`.
- The production builds keep the CDN reference: `apps/customer-app/dist/index.html:16`, `apps/agency-dashboard/dist/index.html:14`, `apps/admin-dashboard/dist/index.html:15`.
- The Tailwind script has no `integrity` attribute and no version pin, unlike the Leaflet tags, which do have SRI hashes.
- `apps/worker-app/index.html` does **not** load Tailwind; its layout depends on the hand-written `src/index.css`, so the portals do not share one styling pipeline.

**Impact**

- If `cdn.tailwindcss.com` is blocked, slow, or unavailable, the customer, agency, and admin portals render unstyled. Offline demos and locked-down corporate networks fail.
- The Tailwind CDN compiles utilities in the browser; this adds startup work, a flash of unstyled content, and layout shift, and it is explicitly documented by Tailwind as not for production.
- The unpinned script is a supply-chain risk: a compromise or breaking change at the CDN executes in every portal, and the lack of SRI means the browser cannot detect tampering.
- Styling behavior diverges between worker (precompiled CSS) and the other three portals (runtime CDN), which makes visual regressions harder to reproduce.

**Fix:** install `tailwindcss` and compile it at build time (Vite plugin or PostCSS), move the inline config into one shared config that consumes the `shared-config` theme tokens, and remove the CDN script. If any third-party script remains, pin a version and add SRI plus a CSP. Give the worker app the same compiled stylesheet so all four portals share one pipeline.

### H16 — Displayed quote and booked price can diverge

**Evidence**

- `apps/customer-app/src/pages/BookSection.jsx:117-123` computes the visible quote with `calculateMultiServicePrice(..., activeServices)`, where `activeServices` is the agency-maintained catalog loaded from `/api/state` (`store.js:475-476`).
- `apps/customer-app/src/lib/api/store.js:199-204` recomputes the same price inside `placeBooking` **without** the fifth `activeServices` argument, so it always prices against the default `PEST_TYPES` catalog.
- The agency can change rates through `apps/agency-dashboard/src/pages/Dashboard.jsx:40-49`; those changes update `agencyServices` but not the booking's stored total.
- `BookSection.jsx:154-156` then shows "Booking confirmed" and navigates to tracking.

**Impact**

- Whenever an agency edits a service price, offer, or active flag, the customer sees one total but the booking records a different one.
- GST, worker payout (55% of the stored total), and agency revenue are computed from the stale total.
- A customer can be charged more or less than the quote they approved; there is no server-side reconciliation (see H13).

**Fix:** compute the quote and the booking total through one shared selector (or one server endpoint) that receives the same catalog and selections. Long term, send only service IDs/property/plan and let the server return the signed total.

### H17 — Agency links are not reload-safe when the portal is hosted under `/agency`

**Evidence**

- `apps/agency-dashboard/src/pages/Dashboard.jsx:458` links to `/worker-fleet`.
- `apps/agency-dashboard/src/pages/WorkerFleet.jsx:69,79,107,120,130,140,401` link to `/`, and `:97` links to `/worker-fleet`.
- `apps/agency-dashboard/src/App.jsx:21-22` registers both `/worker-fleet` and `/agency/worker-fleet`, but the unified host only selects the agency portal for paths starting with `/agency` (`apps/customer-app/src/App.jsx:23`).
- The unified host listens for `popstate`/`hashchange` (`apps/customer-app/src/App.jsx:84-90`). React Router's `Link` uses `pushState`, which does not fire `popstate`, so the mismatch appears on refresh, deep link, or back/forward rather than immediately on click.

**Impact**

- After clicking "Worker Fleet", the URL becomes `/worker-fleet` while the agency portal stays mounted. Refreshing or sharing that URL resolves to the **customer** portal, so the fleet screen is not linkable or reload-safe.
- "Back to dashboard" and home links (`to="/"`) rewrite the URL to `/`, which reloads as the customer home instead of `/agency`.
- Browser back/forward across those history entries fires `popstate` and can switch portals unexpectedly.
- The standalone agency build works, so the bug only appears in the deployment mode the repo actually documents (`node dev.mjs` on `:3000`).

**Fix:** give the embedded agency router a `basename="/agency"` and use relative links, or change links to `/agency/worker-fleet` and `/agency`. Add a smoke test that navigates every agency link from the unified host.

### H18 — Fonts and avatars are hotlinked from third-party CDNs

**Evidence**

- All four `index.html` files load Google Fonts from `fonts.googleapis.com` and `fonts.gstatic.com`; customer and worker use one large family request, while agency/admin use separate requests plus `Material Symbols Outlined`.
- `apps/admin-dashboard/src/pages/PlatformOverview.jsx` and `apps/agency-dashboard/src/pages/Dashboard.jsx` hotlink customer/worker avatars from `images.unsplash.com` and `lh3.googleusercontent.com`.
- `packages/shared-types/index.js:1-52` also points mock service images at Unsplash (currently unused).
- None of these requests has a local fallback or an integrity check.

**Impact**

- Offline, restricted-network, or CSP-hardened deployments lose typography and avatars; the UI falls back to system fonts and broken images.
- Google Fonts and remote images add third-party requests that can leak user IPs/referrers and slow first paint; the font CSS is render-blocking.
- Hotlinked avatars can change or disappear without a code change, and the Unsplash/Google URLs are not stable product assets.
- The four portals request different font sets, so typography can drift between them.

**Fix:** self-host the required WOFF2 subsets and avatar images under `public/`, use `font-display: swap`, and replace remote avatars with local placeholders or initials. If a CDN is retained, add `preconnect`, a CSP allowlist, and a documented fallback.

### H19 — Live tracking and ETA are simulated, not real GPS

**Evidence**

- `apps/customer-app/src/lib/api/store.js:157` seeds `workerPosition` at `{ lat: 12.9720, lng: 77.5940 }`, and `:361-380` `_startWorkerMovement` interpolates that point toward the customer in 15 one-second steps.
- `apps/worker-app/src/lib/api/store.js:147` seeds the same hardcoded `workerPosition`; `:344-359` decrements `etaSeconds` once per second; `:363` `fastForwardEta` sets it to `0`.
- `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:272-279` exposes "I Have Arrived at Doorstep (Skip Ns)" and calls `fastForwardEta()`.
- No `navigator.geolocation.watchPosition` call exists in either app; the only geolocation use is the customer's one-shot location for the booking address (`BookSection.jsx:77-90`, `CustomerView.jsx:368-380`).
- The customer store POSTs its own simulated `workerPosition` to `/api/state`, so the marker the customer sees is generated by the customer client.

**Impact**

- "Live technician tracking" and the ETA are animations, not the worker's location. The displayed distance, route progress, and arrival time are fiction.
- A worker can skip the ETA entirely and mark arrival from anywhere, which also unlocks the doorstep OTP step.
- Customers cannot use tracking to decide when to be home, and support cannot verify arrival.
- The map, ETA, and OTP flow look correct in demos, which hides the missing integration.

**Fix:** stream the worker's real position with `watchPosition` over the socket/API, store only the latest server-side point, and have the customer subscribe to it. Compute ETA server-side from route distance or a routing provider. Remove `_startWorkerMovement`, `fastForwardEta`, and the "Skip" control; show "location unavailable" when the worker has not granted permission.

---

## 5. Redundancy and Dead Code

### R1 — 16 of 22 `ui-kit` exports are unused

**Evidence**

- `packages/ui-kit/index.jsx` exports `View`, `Text`, `TouchableOpacity`, `Pressable`, `TextInput`, `ScrollView`, `Image`, `SafeAreaView`, `ActivityIndicator`, `StyleSheet`, `Platform`, `Button`, `Badge`, `Card`, `Modal`, `ModalDialog`, `Toast`, `ToastStack`, `StatCard`, `SectionHeader`, `Alert`, `RadarMap`.
- Actual imports across all apps: `Image`, `ModalDialog`, `Text`, `TextInput`, `TouchableOpacity`, `View`.
- Unused: `Pressable`, `ScrollView`, `SafeAreaView`, `ActivityIndicator`, `StyleSheet`, `Platform`, `Button`, `Badge`, `Card`, `Modal`, `Toast`, `ToastStack`, `StatCard`, `SectionHeader`, `Alert`, `RadarMap`.

**Impact:** the shared package looks comprehensive but is mostly dead weight; apps use raw HTML/CSS instead, so the "one component system" never materializes.

**Fix:** either adopt the components in agency/admin and delete local duplicates, or delete the unused exports/files to reduce maintenance. Do not keep both.

### R2 — `shared-hooks`, `shared-types`, and `api-client` are unused

**Evidence**

- No source import of `@pest-free/shared-hooks`, `@pest-free/shared-types`, or `@pest-free/api-client` exists outside Vite aliases.
- `packages/shared-hooks` contains `useToast.js` and `useMediaQuery.js`, but both apps define their own `useToast` (`CustomerView.jsx:26`, `worker App.jsx:28`).
- `packages/shared-types/index.js` contains only `mockServices` and `mockAgencies` — no Booking/Worker/Agency types.
- `packages/api-client/index.js` contains `fetchLiveState`/`pushLiveState`/`resetLiveState`, but the stores use their own `fetchRemote`/`syncRemote` (`customer store:116-150`, `worker store:27-56`).
- All four Vite configs still alias these packages.

**Impact:** four "shared" packages create the appearance of architecture without providing shared behavior; fixes must be made in multiple copies.

**Fix:** delete unused packages or make them the only implementation. At minimum, replace the duplicated `useToast`, modal, and fetch/sync code with the shared versions.

### R3 — Duplicate files and near-duplicate stores

**Evidence (MD5-identical files)**

- `apps/customer-app/src/App.css` = `apps/worker-app/src/App.css` = `apps/agency-dashboard/src/App.css` = `apps/admin-dashboard/src/App.css`.
- `apps/customer-app/src/lib/api/index.js` = `apps/worker-app/src/lib/api/index.js`.
- `apps/customer-app/src/main.jsx` = `apps/worker-app/src/main.jsx`.
- `apps/agency-dashboard/src/index.css` = `apps/admin-dashboard/src/index.css`.
- `apps/agency-dashboard/src/main.jsx` = `apps/admin-dashboard/src/main.jsx`.

**Also duplicated**

- Customer and worker stores each implement `safeTransition`, `syncRemote`, `fetchRemote`, OTP/PIN state, ETA timers, and worker movement.
- Customer and worker `vite.config.js` each implement the `/api/state` middleware, including the same merge/status logic; the customer copy also contains the dead `/api/ai/quote` endpoint.
- Customer and worker each define `useToast` and `ToastStack`; worker defines `ModalDialog`; agency defines `Toast`/`StatCard`/`SectionHeader`; admin defines its own `Toast`.

**Impact:** bug fixes must be applied 2–4 times; the copies have already drifted (e.g. different fallback OTP/PIN values, different `safeTransition` handling).

**Fix:** extract the store/sync logic into a shared data package; move Toast/Modal/StatCard/SectionHeader to `ui-kit`; use one CSS token file per design system.

### R4 — Two conflicting service catalogs

**Evidence**

- `packages/shared-config/constants.js:6` defines `PEST_TYPES` with string IDs, numeric `basePrice`, chemical/warranty metadata.
- `packages/shared-types/index.js:1-52` defines `mockServices` with numeric IDs `1/2/3`, string prices (`₹2999`), Unsplash images, and different names.
- `mockServices` and `mockAgencies` are not imported anywhere.

**Impact:** two sources of truth for services/prices; the unused one can be mistaken for the real contract; numeric vs string IDs would break lookups if adopted.

**Fix:** keep `PEST_TYPES` as the catalog; delete `mockServices`/`mockAgencies` or move them to a `fixtures/` folder clearly marked test-only.

### R5 — Dead `/api/ai/quote` endpoint

**Evidence**

- `apps/customer-app/vite.config.js:85-103` implements `/api/ai/quote` with a heuristic plan recommendation.
- The customer UI calls `generateSmartQuoteRecommendation` from `packages/shared-utils/pricing.js:104-142` instead (`BookSection.jsx:109`).
- No source calls `/api/ai/quote`.

**Impact:** dead server code, duplicated recommendation logic, and an endpoint that looks like a real AI integration but is not.

**Fix:** delete the middleware and the client duplicate, or make the client call the endpoint and keep one implementation.

### R6 — Unused dependencies and inert tooling

**Evidence**

- `apps/customer-app/package.json` and `apps/worker-app/package.json` declare `zod` and `react-router-dom`; no source imports either in those apps (customer uses its own `resolvePortal`, worker has no router).
- Root declares `typescript` and `react-native-web`; no `.ts/.tsx` files and no source imports `react-native-web` (the alias is only in `customer-app/vite.config.js`).
- `@types/react` / `@types/react-dom` are present in JavaScript-only apps.
- Root has `@playwright/test` but no Playwright config/tests.
- Every app has `.oxlintrc.json`, but `oxlint` is not installed and no `lint` script exists.
- `packageManager` is `pnpm@9.0.0`, but `package-lock.json` and `pnpm-lock.yaml` both exist and the repo is run with `npm.cmd`.

**Impact:** slower installs, supply-chain surface, confusing commands, and false confidence from config files that never run.

**Fix:** remove unused dependencies; choose one package manager/lockfile; add `lint`/`test` scripts that actually run; add Playwright tests or remove the dependency.

### R7 — Duplicated brand constants and hardcoded design values

**Evidence**

- `const easyHiCareLogo = '/easyhicare-logo.png';` is repeated at the top of multiple files (`agency App.jsx`, `Dashboard.jsx`, agency `Sidebar.jsx`, admin `App.jsx`, worker/customer components).
- Static scan found **2,021** six-digit hex color literals in `.jsx` files.
- Four different styling systems coexist: CSS variables (`--primary`, `--ink`), Tailwind arbitrary values (`text-[#003527]`), inline `style={{}}`, and `index.css` classes.
- `packages/shared-config/theme.js` defines tokens (`#003527`, `#F8E7C9`, etc.) but most components do not use them.

**Impact:** brand changes require thousands of edits; dark mode/theming is impractical; inconsistent colors and spacing.

**Fix:** import the logo path and theme tokens from `shared-config`; replace hex literals with tokens or CSS variables; standardize on CSS variables + utility classes rather than inline styles.

---

## 6. Accessibility and UX Quality

### A1 — Keyboard/accessibility gaps

**Evidence**

- Static scan: 16 `<div onClick=...>` occurrences, only 6 `role="button"`, and 0 `tabIndex` attributes.
- 18 `<img>` tags, only 7 with `alt`.
- 30 `<label>` tags, only 6 with `htmlFor`.
- `packages/ui-kit/primitives.jsx:10-39` renders `View` as a `<div>` and attaches `onClick` without `role`, `tabIndex`, or keyboard handling; `Text` does the same (`:42-80`).
- `packages/ui-kit/Modal.jsx:8-56` has `role="dialog"` and `aria-modal`, but no focus trap, no Escape handler, no focus restore, and no `aria-labelledby`.
- `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx` uses clickable `<Text>`/`<View>` for actions without button semantics.

**Impact:** keyboard-only and screen-reader users cannot operate core flows; icon-only buttons are unlabeled; modals trap users incorrectly.

**Fix:** use `TouchableOpacity`/`Button` for actions, add `aria-label` to icon-only buttons, associate labels with inputs, add focus trap/Escape/restore to `Modal`, and add a lint rule (`jsx-a11y` or equivalent) to prevent regressions.

### A2 — Unstable list keys

**Evidence**

- 20 `key={i}` / `key={idx}` occurrences, e.g. `apps/agency-dashboard/src/pages/Dashboard.jsx:898,1031`, `apps/customer-app/src/pages/TrackSection.jsx:168,244`, `apps/admin-dashboard/src/pages/PlatformOverview.jsx:443`, `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:482`.

**Impact:** React reuses the wrong DOM nodes when lists reorder/filter; input state and animations can attach to the wrong row.

**Fix:** use stable IDs from data (`booking.id`, `service.id`, `worker.id`). If no ID exists, generate one when the item is created, not during render.

### A3 — Huge components with mixed responsibilities

**Evidence (lines)**

- `apps/customer-app/src/index.css` 1,562; `apps/worker-app/src/index.css` 1,445.
- `apps/admin-dashboard/src/pages/PlatformOverview.jsx` 1,308.
- `apps/customer-app/src/pages/BookSection.jsx` 1,166.
- `apps/agency-dashboard/src/pages/Dashboard.jsx` 1,137.
- `apps/admin-dashboard/src/components/modals/AdminModals.jsx` 1,130.
- `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx` 934.
- `apps/customer-app/src/pages/TrackSection.jsx` 810.
- `apps/worker-app/src/App.jsx` 777.

**Impact:** hard to test, review, or change without regressions; state and layout logic are entangled; duplicated sections proliferate.

**Fix:** split by domain (booking form steps, tracking timeline, payment, OTP/PIN, KYC dossier, payout table) and move data access into hooks/stores. Aim for <300 lines per component.

### A4 — Raw HTML breaks the "app-ready" architecture

**Evidence**

- Static scan counts raw HTML tags in JSX: customer **151**, worker **83**, agency **908**, admin **1,108**.
- Examples: `apps/customer-app/src/pages/BookSection.jsx:186-192` uses `<h2>`/`<p>`; `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:182` uses `<h2>`; agency/admin use `<table>`, `<tr>`, `<td>`, `<button>`, `<input>` extensively.

**Impact**

- These elements cannot be rendered by React Native/Capacitor without a webview; the "zero rewrite to native" goal is not met.
- Raw `<button>`/`<input>` bypass the shared primitives and their accessibility props.
- Styling behavior differs between portals.

**Fix:** migrate customer/worker JSX to `View`/`Text`/`TouchableOpacity`/`TextInput`; for agency/admin, either accept web-only and document it, or use the same primitives. Add a lint rule that forbids raw HTML in mobile-targeted apps.

### A5 — Missing error boundaries and error states

**Evidence**

- `apps/customer-app/src/App.jsx:29-77` has an `ErrorBoundary`; worker, agency, and admin have none.
- Stores catch errors and either ignore them (`catch (_) {}`) or set `error` without rendering it; `BookSection` shows success even after `placeBooking` fails.
- 12 empty/silent `catch` blocks were found (e.g. `customer store:138,148`, `worker store:49`, `agency Dashboard:49,60`).

**Impact:** one render error blanks a portal; network failures look like success; debugging is difficult.

**Fix:** add a shared `ErrorBoundary` and `AsyncState` component; surface error/loading/empty states; log with a request ID; never show a success toast before the mutation resolves.

### A6 — Hardcoded demo personas and copy

**Evidence**

- 17 occurrences of `Arjun Sharma` / `Aarav Sharma` across the apps.
- Fallbacks such as `assignedWorker?.name || 'Arjun Sharma'` (`TrackSection.jsx:521`), `profileDraft.name || 'Aarav Sharma'` (`CustomerView.jsx:239`), `booking?.customerFullName || 'Aarav Sharma'` (`ActiveJobWorkspaceSection.jsx:749`), and hardcoded ratings/jobs (`4.92`, `428`).
- Worker performance header says "Real-time analytics for Arjun Sharma" (`WorkerOverviewSection.jsx:82`).

**Impact:** real users see another person's name and fake metrics; screenshots/demos misrepresent data; support confusion.

**Fix:** render `—`/`Unknown` until data exists; never fall back to a different person's identity; use skeleton loaders.

### A7 — Irreversible/destructive actions lack confirmation

**Evidence**

- Agency KYC **Approve & Deploy** (`Dashboard.jsx:841-845`, `WorkerFleet.jsx`) immediately mutates local state.
- Admin KYC approve/reject (`KycTab.jsx:14-35`) immediately removes the application.
- Admin **Pay Now** (`FinancialsTab.jsx:115`) immediately marks the payout disbursed.
- Agency **Reset all services** (`Dashboard.jsx:52-61`) immediately overwrites shared rates.

**Impact:** accidental clicks cause irreversible-looking state changes and fake financial records.

**Fix:** require a confirmation modal with a summary and reason; make mutations server-side and reversible/auditable; disable the button while pending.

### A8 — Mock operations are presented as real

**Evidence**

- Admin KYC approval updates only `pendingAgencies`/`approvedAgencies` local state (`KycTab.jsx:14-32`; `admin App.jsx:43-90`).
- Agency KYC approval updates local state only (`Dashboard.jsx:232-255`).
- Admin payouts update local state only (`FinancialsTab.jsx:6-14`).
- Admin PII vault, Socket inspector, PostGIS mesh, and partner hubs are static modals (`AdminModals.jsx`).
- `AdminServicesAuditTab` is the only admin view that reads shared state.

**Impact:** refresh resets all "approved"/"disbursed" records; operators may believe actions are persisted; demos can mislead stakeholders.

**Fix:** label demo-only screens clearly, or wire them to the backend. Disable destructive actions until persistence exists.

---

## 7. Tooling, CI, and Documentation Issues

1. **`npm test` is a no-op.** Root `package.json` runs `turbo run test`, but no package defines a `test` script; Turbo only executes the `build` dependency. The 28 tests do not run in CI.
2. **`npm --prefix apps/customer-app test` fails.** `apps/customer-app/package.json` lacks `"test": "vitest run"`.
3. **`npm run lint` executes 0 tasks.** `.oxlintrc.json` exists in each app, but `oxlint` is not installed and no package has a `lint` script.
4. **`npm run typecheck` executes 0 tasks.** The repo is JavaScript-only, but the script and `typescript` dependency remain.
5. **No E2E tests.** `@playwright/test` is a root devDependency, but there is no Playwright config or test directory.
6. **Only one test file.** `apps/customer-app/src/lib/api/__tests__/api.test.js` covers pricing/booking/safety; no tests for stores, sync, UI, auth, or the admin/agency flows.
7. **Docs/command drift.** `AGENTS.md` documents `node dev.mjs customer|admin|agency|worker`, but `dev.mjs` starts the unified customer host regardless of a non-numeric argument; it only uses `argv[2]` if it parses as a port (`dev.mjs:38-40`). `node dev.mjs all` also starts one host, not four.
8. **Lockfile ambiguity.** `packageManager` says `pnpm@9.0.0`, but both `package-lock.json` and `pnpm-lock.yaml` exist and commands use `npm.cmd`; npm warns about pnpm-only `.npmrc` settings (`link-workspace-packages`, `prefer-workspace-packages`).
9. **Stale comments.** `apps/customer-app/vite.config.js:84` contains a mojibake `â€”` in a comment; harmless at runtime but indicates encoding drift in source.
10. **Bundle bloat.** The customer build ships four portals; the main chunk is ~458 kB (139 kB gzip) plus ~419 kB of portal chunks and 32 kB of CSS. A customer-only build should be a fraction of that.

---

## 8. Prioritized Remediation Plan

### Phase 0 — Stop the bleeding (0.5–1 day, no UI redesign)

- [ ] Gate all portals behind auth; default `isAuthenticated` to `false`; remove prefilled credentials.
- [ ] Remove `/admin`, `/agency`, `/technician` from the customer app and deploy separately (or proxy at the server).
- [ ] Delete/disable worker "Grant Agency Clearance", "Auto-Fill OTP", "Auto-Fill PIN", and "Simulate Customer Review" controls.
- [ ] Remove OTP/PIN from error messages, shared state, and client stores.
- [ ] Replace hardcoded Aadhaar/PAN/phone values with invalid placeholders.
- [ ] Delete the 5-second auto-approval timer.
- [ ] Return `true` on HTTP 204 in `api-client` or change the middleware to return JSON.
- [ ] Add `"test": "vitest run"` to `apps/customer-app/package.json`; add real `lint`/`test` scripts at the root.

### Phase 1 — Correctness and authority (3–5 days)

- [ ] Freeze one booking status enum in `shared-types`; replace the `vite.config.js` rank map and all string literals.
- [ ] Remove `safeTransition`; use `transitionBooking` events and surface errors.
- [ ] Move booking approval/assignment to the agency dashboard and a shared server store.
- [ ] Enforce owner-only contact release; remove all worker-side `contactUnlocked` writes.
- [ ] Enforce `work_completed -> review -> PIN -> payment -> completed` on the server.
- [ ] Recompute prices server-side; send only selections.
- [ ] Make the visible quote and `placeBooking` use one pricing call with the same `agencyServices` catalog (fix H16).
- [ ] Fix agency links under the unified host (`basename="/agency"` or `/agency/...` paths; fix H17).
- [ ] Replace simulated tracking/ETA with worker GPS streaming and server-computed ETA; remove the skip control (fix H19).
- [ ] Fix the TrackSection effect dependencies and the completion/QR transition.
- [ ] Add versioned state or WebSocket; remove last-write-wins polling.
- [ ] Fix the dispatch target coordinates and add a nearest-worker test.

### Phase 2 — Consolidation (2–4 days)

- [ ] Make `ui-kit` the only Toast/Modal/StatCard/SectionHeader/Button/Badge/Card implementation; delete local copies.
- [ ] Use `shared-hooks` for `useToast`/`useMediaQuery`; delete duplicates.
- [ ] Use `api-client` for state sync; delete per-store `fetchRemote`/`syncRemote`.
- [ ] Delete `mockServices`/`mockAgencies`, the dead `/api/ai/quote`, and unused aliases/dependencies.
- [ ] Deduplicate `App.css`, `main.jsx`, and the customer/worker API layer.
- [ ] Replace 2,021 hex literals with shared tokens.
- [ ] Compile Tailwind at build time from one shared config; remove the runtime CDN from customer/agency/admin and align the worker stylesheet.
- [ ] Self-host fonts and avatars; remove the Google Fonts/Unsplash/`lh3` hotlinks or add a documented fallback.

### Phase 3 — Quality and scale (3–5 days)

- [ ] Add auth/role tests, store tests, sync/204 tests, and Playwright smoke tests for the four portals.
- [ ] Add `jsx-a11y`/oxlint rules and fix keyboard/focus/alt/label issues.
- [ ] Split the largest components; add error boundaries and loading/empty/error states.
- [ ] Replace index keys with stable IDs.
- [ ] Remove global Leaflet CDN usage; add map cleanup and fallback.
- [ ] Add bundle-size budgets and a check that the customer build does not include admin/agency/worker code.

---

## 9. Quick Wins (Low Risk, No Visual Change)

1. Add `"test": "vitest run"` to `apps/customer-app/package.json`; make root `npm test` depend on it.
2. Add `"lint": "oxlint src"` and the `oxlint` devDependency, or remove the inert `.oxlintrc.json` files.
3. Fix `pushLiveState` to return `true` on 204.
4. Replace the stale `STATUS_RANK` keys with canonical statuses or delete the rank guard entirely.
5. Remove the 5-second auto-approval timer.
6. Remove OTP/PIN values from error strings.
7. Hide demo buttons behind `import.meta.env.DEV`.
8. Replace hardcoded `Arjun Sharma`/`Aarav Sharma` fallbacks with `—`.
9. Add `alt` to the 11 images missing it and `aria-label` to icon-only buttons.
10. Add `map.remove()` cleanup in both Leaflet components.
11. Add `rel="noopener noreferrer"` wherever `target="_blank"` is used (the one occurrence in `WorkerOverviewSection.jsx:234-238` already has it; keep it that way).
12. Delete the unused `zod`/`react-router-dom` dependencies from customer/worker and the root `typescript`/`react-native-web` if confirmed unused.
13. Replace the Tailwind CDN with a build-time Tailwind install; keep one shared config and remove the three inline configs.
14. Add meta descriptions to `apps/agency-dashboard/index.html` and `apps/admin-dashboard/index.html` (the customer and worker pages already have them).
15. Pass `agencyServices` to the `calculateMultiServicePrice` call inside `placeBooking`, so the stored total matches the quote until server-side pricing lands (H16).
16. Fix the agency links to `/agency/worker-fleet` and `/agency` (or add `basename="/agency"`), so they survive the unified host (H17).
17. Self-host the font files and avatar images; at minimum add `preconnect` and a local fallback (H18).
18. Remove the "Skip ETA"/`fastForwardEta` control and the customer-side `_startWorkerMovement` simulation; show an honest "awaiting worker GPS" state until real streaming lands (H19).

---

## 10. Suggested Definition of Done for the Frontend

- [ ] No portal renders without a valid server session.
- [ ] `/admin` is not served from the customer origin and is not present in the customer build.
- [ ] No OTP/PIN/PII appears in client state, logs, error messages, or the JS bundle.
- [ ] Owner approval and the second contact-release permission are server-enforced and audited.
- [ ] Review, completion PIN, and payment cannot be bypassed or reordered.
- [ ] Prices/totals are recalculated server-side and reconciled with payments.
- [ ] All portal styles are compiled at build time; no runtime CSS framework CDN is required.
- [ ] `npm test`, `npm run lint`, and `npm run typecheck` execute real tasks and fail on errors.
- [ ] The four portal builds are isolated and have bundle-size budgets.
- [ ] Keyboard navigation, focus handling, labels, and alt text pass an automated accessibility check.
- [ ] No `safeTransition`-style string status bypass remains.

---

## Appendix A — Evidence Index

| Area | File / line |
|---|---|
| Unified portal imports admin/agency/worker | `apps/customer-app/src/App.jsx:4-11` |
| `/admin` route resolution | `apps/customer-app/src/App.jsx:22-24` |
| Agency auth defaults / demo credentials | `apps/agency-dashboard/src/App.jsx:8,30-37` |
| Admin auth defaults / any-credential login | `apps/admin-dashboard/src/App.jsx:35,143-170` |
| Hardcoded OTP/PIN | `apps/customer-app/src/lib/api/store.js:205-206`; `apps/worker-app/src/lib/api/store.js:170-172` |
| Wildcard CORS on `/api/state` | `apps/customer-app/vite.config.js:19-20,30-31`; `apps/worker-app/vite.config.js:19-20,30-31` |
| Unauthenticated state reset | `apps/customer-app/vite.config.js:18-27`; `apps/worker-app/vite.config.js:18-27` |
| Auto-approval timer | `apps/customer-app/src/lib/api/store.js:273-277` |
| `safeTransition` bypass | `apps/customer-app/src/lib/api/store.js:16-25`; `apps/worker-app/src/lib/api/store.js:15-25` |
| Worker self-approval buttons | `apps/worker-app/src/pages/WorkerOverviewSection.jsx:250-259`; `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:710-718` |
| Worker store contact unlock | `apps/worker-app/src/lib/api/store.js:292-342` |
| OTP/PIN disclosure | `apps/worker-app/src/lib/api/store.js:380,434` |
| Demo auto-fill / simulate review | `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:91-95,120-124,510-523` |
| Review/payment gate bypass | `apps/worker-app/src/lib/api/store.js:415-456`; `apps/customer-app/src/lib/api/store.js:383-413` |
| Hardcoded KYC PII | `apps/agency-dashboard/src/pages/Dashboard.jsx:108-143`; `apps/admin-dashboard/src/components/modals/AdminModals.jsx:389-419,432-518`; `apps/admin-dashboard/src/pages/PlatformOverview.jsx:1093` |
| Hardcoded UPI VPA | `apps/customer-app/src/pages/TrackSection.jsx:647,674-740,778` |
| Conflicting worker VPA | `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:603-604,613` |
| Fake payout UTR | `apps/worker-app/src/lib/api/store.js:459-475`; `apps/admin-dashboard/src/pages/FinancialsTab.jsx:12-14` |
| State sync 204 bug | `packages/api-client/index.js:24-35`; `apps/customer-app/vite.config.js:75-76` |
| State merge latches / rank | `apps/customer-app/vite.config.js:54-67` |
| Conflict status map | `apps/customer-app/vite.config.js:61` vs `packages/shared-utils/booking.js:94-294` |
| Delhi dispatch target | `packages/shared-utils/booking.js:100`; `packages/shared-config/constants.js:196-225` |
| Agency hardcoded bookings / toast-only actions | `apps/agency-dashboard/src/pages/Dashboard.jsx:90-92,603-616` |
| Completion QR effect | `apps/customer-app/src/pages/TrackSection.jsx:55-59` |
| Mark-work-finished without transition | `apps/worker-app/src/lib/api/store.js:401-412` |
| Default 5-star payment review | `apps/customer-app/src/lib/api/store.js:401-402` |
| Polling intervals | `apps/customer-app/src/CustomerView.jsx:89-94`; `apps/worker-app/src/App.jsx:129-134`; `apps/admin-dashboard/src/pages/AdminServicesAuditTab.jsx:29` |
| Runtime Tailwind CDN | `apps/customer-app/index.html:16`; `apps/agency-dashboard/index.html:14`; `apps/admin-dashboard/index.html:15`; production `dist/index.html` copies |
| Quote/booking price mismatch | `apps/customer-app/src/pages/BookSection.jsx:117-123` vs `apps/customer-app/src/lib/api/store.js:199-204` |
| Agency links break in unified host | `apps/agency-dashboard/src/pages/Dashboard.jsx:458`; `apps/agency-dashboard/src/pages/WorkerFleet.jsx:69-401`; `apps/customer-app/src/App.jsx:23,84-90` |
| Third-party fonts/avatars | All four `index.html` (Google Fonts); `apps/admin-dashboard/src/pages/PlatformOverview.jsx`; `apps/agency-dashboard/src/pages/Dashboard.jsx` |
| Simulated tracking/ETA | `apps/customer-app/src/lib/api/store.js:157,361-380`; `apps/worker-app/src/lib/api/store.js:147,344-363`; `apps/worker-app/src/pages/ActiveJobWorkspaceSection.jsx:272-279` |
| Unused ui-kit exports | `packages/ui-kit/index.jsx`; import scan |
| Duplicate files | MD5 scan: `App.css`, `lib/api/index.js`, `main.jsx`, `index.css` |
| Unused shared packages | Vite aliases vs source imports |
| Raw HTML counts | Static JSX scan: 151 / 83 / 908 / 1,108 |
| Accessibility counts | Static scan: 16 div onClick, 6 role=button, 0 tabIndex, 7/18 alt, 6/30 htmlFor |
| Test/lint no-ops | Root `package.json`, app `package.json` scripts, `turbo.json` |

## Appendix B — Commands Used

```bash
# Build
npm run build

# Unit tests (the only suite)
npx vitest run            # from apps/customer-app -> 28/28 pass

# Documented commands that do not do what they claim
npm --prefix apps/customer-app test   # Missing script: "test"
npm test                              # Exit 0; 0 test tasks executed
npm run lint                          # Exit 0; 0 tasks executed
npm run typecheck                     # Exit 0; 0 tasks executed
```

## Appendix C — Severity Definitions

| Level | Meaning |
|---|---|
| **Critical (P0)** | Exposes PII/secrets, breaks authorization, enables fraud/abuse, or makes a core flow non-functional in production. Fix before any external demo or deployment. |
| **High** | Wrong business behavior, data corruption, broken cross-portal flow, or significant privacy leakage. Fix in the next iteration. |
| **Medium** | Redundancy, maintainability, accessibility, or UX problems that increase risk and slow delivery. |
| **Low** | Cosmetic, documentation, tooling, or cleanup items. |

---

*This report is a static audit. Runtime behavior should be re-verified with browser E2E tests after the P0 fixes, especially auth, owner release, review/PIN, and payment flows.*
