# Easy HiCare — System Patterns & Architecture

## 1. High-Level Architecture Overview

The Easy HiCare ecosystem consists of a monorepo containing 4 frontend/app targets and 7 shared packages running on top of Vite and Node.js.

```mermaid
graph TD
    subgraph Monorepo Root
        DEV[dev.mjs Multi-App Runner]
        STATE[.pest-free-live-state.json]
    end

    subgraph Applications [Apps Layer]
        CUST["Customer App (:3000)<br/>Booking / Radar / Pay"]
        WORK["Worker App (:5176)<br/>Jobs / Safety / QR"]
        AGEN["Agency Dashboard (:5175)<br/>Dispatch / KYC / Stock"]
        ADMN["Admin Dashboard (:5174)<br/>Kernel / Vault / PostGIS"]
    end

    subgraph SharedPackages [Packages Layer]
        UIKIT["@pest-free/ui-kit<br/>Primitives & UI Elements"]
        CONFIG["@pest-free/shared-config<br/>Theme, Tokens, Chemicals"]
        UTILS["@pest-free/shared-utils<br/>Pricing, Formatters, State Machine"]
        HOOKS["@pest-free/shared-hooks<br/>useToast, useMediaQuery"]
        CLIENT["@pest-free/api-client<br/>Cross-Port Live State Sync"]
        TYPES["@pest-free/shared-types<br/>Data Models & Schemas"]
        DB["@pest-free/db<br/>PostgreSQL / PostGIS Migrations"]
    end

    CUST --> UIKIT
    CUST --> CONFIG
    CUST --> UTILS
    CUST --> CLIENT

    WORK --> UIKIT
    WORK --> CONFIG
    WORK --> UTILS
    WORK --> CLIENT

    AGEN --> UIKIT
    AGEN --> CONFIG
    AGEN --> UTILS
    AGEN --> CLIENT

    ADMN --> UIKIT
    ADMN --> CONFIG
    ADMN --> UTILS
    ADMN --> CLIENT

    CUST -.->|Vite Proxy /api/state| STATE
    WORK -.->|Syncs via /api/state| STATE
    AGEN -.->|Syncs via /api/state| STATE
    ADMN -.->|Syncs via /api/state| STATE
```

---

## 2. Key Design Patterns

### A. Monorepo Shared Package Pattern
- **Centralized UI & Logic:** No duplicate pricing formulas, theme colors, or state transitions in individual apps. All common concerns reside in `packages/`.
- **Pure JavaScript & React:** All exports are strictly ES Modules (`.jsx`, `.js`, `.mjs`) without raw HTML or TypeScript compilation steps.

### B. Cross-Port Live State Sync Pattern
- A unified live state object is maintained in `.pest-free-live-state.json`.
- The Customer App's Vite dev server acts as the local API proxy host on `/api/state`.
- All 4 dashboard apps subscribe and publish mutations through `@pest-free/api-client` and Zustand stores, creating instantaneous cross-tab and cross-window coordination.

### C. Cross-Platform Layout Primitives Pattern
- Customer and Worker viewports use semantic layout primitives (`View`, `Text`, `TouchableOpacity`, `ScrollView`, `Modal`) exported from `@pest-free/ui-kit/primitives.jsx`.
- These primitives render semantic HTML elements styled with CSS in the browser while maintaining API symmetry with React Native and Capacitor, allowing zero-rewrite native app wrapping.

### D. Booking State Machine Pattern
State transitions are strictly validated through the `transitionBooking` utility in `@pest-free/shared-utils`:
```text
DRAFT → PENDING_APPROVAL → ASSIGNED → EN_ROUTE → ARRIVED → IN_PROGRESS → COMPLETED
   ↓           ↓              ↓           ↓          ↓           ↓
CANCELLED   CANCELLED      CANCELLED   CANCELLED  CANCELLED   CANCELLED
```
- **Illegal transitions throw errors immediately.**
- `ARRIVED → IN_PROGRESS` requires valid doorstep OTP verification.
- `IN_PROGRESS → COMPLETED` requires mandatory technician checklist completion, customer review modal submission, and completion PIN entry.

---

## 3. Data Models & Schemas

### Booking Model
```javascript
{
  id: "BK-1042",
  customerId: "CUST-802",
  serviceType: "cockroach" | "termite" | "bedbug" | "rodent" | "mosquito" | "sanitization",
  premisesSize: "1bhk" | "2bhk" | "3bhk" | "villa" | "commercial",
  frequency: "one-time" | "quarterly" | "annual",
  basePrice: 1299,
  gstAmount: 233.82,
  totalPrice: 1532.82,
  status: "ASSIGNED", // DRAFT, PENDING, ASSIGNED, EN_ROUTE, ARRIVED, IN_PROGRESS, COMPLETED, CANCELLED
  workerId: "TECH-101",
  slotTime: "10:00 AM - 12:00 PM",
  scheduledDate: "2026-10-19",
  startOtp: "4821",
  completionPin: "9312",
  customer: {
    name: "Ajith Kumar",
    phone: "+91 98765 43210", // Masked on worker app as +91 98*** **210 until arrival
    address: "HSR Layout, Sector 2, Bangalore"
  },
  review: {
    rating: 5,
    comment: "Punctual, odorless spray, very thorough."
  },
  payment: {
    method: "UPI",
    status: "PAID",
    transactionId: "UPI-TXN-88219"
  }
}
```

### Worker Model
```javascript
{
  id: "TECH-101",
  name: "Ramesh Sharma",
  phone: "+91 91234 56789",
  rating: 4.9,
  completedJobs: 142,
  kycStatus: "APPROVED", // PENDING, APPROVED, REJECTED
  cibrcLicense: "CIB-KA-9921",
  currentLocation: { lat: 12.9141, lng: 77.6411 },
  activeJobId: "BK-1042"
}
```

---

## 4. Critical Code Invariants

1. **Zero TypeScript:** No `.ts`, `.tsx`, or `tsconfig.json` files may be added.
2. **Zero Raw HTML Pages:** Applications are single-page React apps bundled via Vite. No detached HTML files.
3. **No Direct State File Mutations:** Frontends must interact with state through `@pest-free/api-client` or `/api/state`, never via direct Node `fs` tampering in browser code.
4. **Doorstep OTP & PIN Invariant:** Arrival cannot be bypassed without entering `startOtp`. Completion cannot be bypassed without entering `completionPin`.
5. **Masking Invariant:** Unmasked customer PII must never be rendered on the worker client before the job transition reaches `ARRIVED`.
6. **Chemical Safety Checklist Invariant:** Before marking a job complete, the worker console must record active chemical batch numbers and safety equipment confirmation.
7. **KYC Document Invariant (I-8):** No raw government identity numbers (Aadhaar, PAN, voter ID, passport) may be stored in database columns or returned in browser responses. The system stores provider tokens and verification status only.
8. **Role & Audience Partitioning:** Access tokens are strictly scoped to role audiences (`customer`, `technician`, `agency`, `admin`). A token issued for one role cannot access endpoints belonging to another.

---

## 5. Identity, Roles, and KYC Architecture (Phase C)

### Identity & Profiles Schema
- `users`: Universal identity table with `role` (`CUSTOMER`, `WORKER`, `AGENCY`, `ADMIN`), failed login tracking, and 15-minute lockouts.
- `auth_sessions`: Refresh-token rotation sessions.
- `otp_challenges`: Customer phone authentication with 4-digit code and attempt counters.
- `customer_profiles` & `customer_addresses`: Customer profiles and PostGIS-indexed saved delivery addresses.
- `agency_profiles`: Agency details with PostGIS hub location point.
- `technician_profiles`: Field applicator profiles with duty status (`is_on_duty`), license code, and live location point.
- `kyc_records`: Provider-token-only verification records (`SIGNZY_STUB` / live adapter) with masked metadata.

---

## 6. Catalog, Pricing, and Bookings Architecture (Phase D)

### Catalog & Bookings Schema
- `service_catalog`: Agency-scoped service offerings with base price in paise, active offers, warranties, and chemical guidelines.
- `bookings`: Central authoritative booking record tracking canonical lifecycle status, customer/agency/technician references, integer paise breakdowns, and PostGIS service location.
- `booking_items`: Individual service line-items snapshotting unit prices and quantities at booking time.
- `booking_events`: Append-only transition audit log capturing actors, from/to statuses, and payload metadata.
- `idempotency_keys`: Cryptographic replay cache storing SHA-256 request hashes, HTTP status codes, and response bodies to prevent duplicate bookings or dispatch double-approvals.

### Invariant Enforcement
- **Server-Authoritative Pricing (I-1):** The client never dictates price totals. Server calculates prices in integer paise using `calculateMultiServicePrice()` and detects price tampering attempts (`PRICE_TAMPER_ATTEMPT`).
- **Idempotency Guarantees (ADR-07):** Calls with identical idempotency keys return identical cached responses. Replays with mutated payloads are rejected with `409 IDEMPOTENCY_CONFLICT`.
- **Safe Reference Generation:** Canonical format `EHC-YYYY-NNNNN`.

---

## 7. Dispatch, Privacy, and Field Execution Architecture (Phase E)

### Privacy Release & Field Schema
- `booking_contact_releases`: Unique `booking_id` record capturing the release authorization timestamp, agency actor, client IP, and user-agent.
- `booking_reviews`: Mandatory customer review record with 1–5 star rating, feedback comment, and submission timestamp.
- `chemical_checklists`: Applicator verification of CIB&RC chemical batch number, dilution verification, and PPE safety gear confirmation.

### Invariant Enforcement
- **Two-Step Privacy Gate (Invariant I-3):** Technician pre-release view receives masked customer name (`A*** S***`), proxy phone, and general locality/pincode. Exact street address, coordinates, and real contact are released strictly upon agency approval (`POST /agency/bookings/:id/release-contact`). Field workers calling this endpoint directly receive `403 FORBIDDEN_ROLE`.
- **Geofence Enforcement:** Arrival requires technician GPS coordinates within 500 meters of customer doorstep (`422 GEOFENCE_FAILED` on breach).
- **Doorstep Start OTP (5-Attempt Lockout):** Start OTP verification enforces a maximum of 5 failed attempts; exceeding 5 locks the challenge with `423 OTP_LOCKED`.
- **Mandatory Review Gate (Invariant I-4):** Completion PIN is cryptographically withheld from the customer until rating/review submission (`POST /bookings/:id/reviews`). Calls to fetch PIN or verify PIN prior to review submission reject with `409 REVIEW_REQUIRED`.

---

## 8. Payments, Settlements, and Ledger Architecture (Phase F)

### Double-Entry Accounting Ledger Schema
- `payments`: Tracks payment intents, gateway provider references (e.g. Razorpay / cash), amounts in integer paise, and payment status (`PENDING`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `REFUNDED`).
- `worker_earnings`: Accrued technician earnings (55% baseline) unlocked upon payment capture.
- `worker_payouts`: Payout transfers to technician bank accounts/UPI with unique UTR tracking.
- `agency_settlements`: Periodic disbursements of agency share (30% baseline) minus platform commission (15% baseline).
- `accounting_ledger`: Immutable double-entry journal entries recording every credit and debit (Customer Receivables, Platform Revenue, Worker Payable, Agency Payable, Cash in Hand).

### Invariants
- **Double-Entry Balance:** The algebraic sum of all debits and credits across the ledger must always equal zero.
- **Webhook Idempotency:** Duplicate webhook events process exactly once without double-crediting balances.
- **Refund Invariant:** Refunds require ledger debit reversal and cannot yield negative worker available balances.

---

## 9. Realtime, Telemetry Ingestion, and Job Queues Architecture (Phase G)

### Realtime & Background Infrastructure Schema (`0007_telemetry_and_notifications.sql`)
- `technician_gps_telemetry`: High-frequency mobile GPS trajectory points with PostGIS indexing, speed, heading, and battery levels.
- `notifications_log`: Outbox for customer and field dispatch alerts across multi-channel adapters (SMS, WhatsApp, Push).
- `background_jobs`: Async queue supporting scheduled jobs, retries with exponential backoff, deduplication via `dedupe_key`, and automatic transition to Dead-Letter Queue (DLQ) after 5 failed attempts.

### Invariants & Protection
- **Room Isolation & Cross-Booking Sockets:** Namespaces (`/tracking`, `/dispatch`, `/admin`) require strict token handshake and room authorization. A technician is strictly forbidden from joining tracking rooms for jobs assigned to others (`403 FORBIDDEN_ROOM`).
- **Telemetry Throttling:** Rapid mobile GPS pings are throttled to a maximum frequency of 1 ping per second per technician. Sub-second ping bursts are gracefully throttled with `{ throttled: true, reason: 'RATE_LIMIT_EXCEEDED' }`.
- **Dynamic ETA Floor:** ETA is calculated from real distance and vehicle speed (22 km/h) with an unyielding 60-second floor until actual doorstep arrival.
- **Emergency SOS Dispatch:** Worker panic trigger (`POST /worker/emergency`) immediately fans out high-priority emergency alerts to dispatch and super-admin ops channels.

---

## 10. Admin Kernel, Kill Switches, PII Vault & Compliance Architecture (Phase H)

### Admin Kernel Schema (`0008_admin_kernel_and_audit.sql`)
- `system_config`: Key-value registry for dynamic platform toggles and kill switches (`maintenance_mode`, `auto_dispatch`, `geo_lock_enabled`, `fraud_detection`, `webhooks_enabled`, `beta_features`, commission splits).
- `system_audit_logs`: Append-only immutable journal capturing actor ID, role, action code, target type/ID, structured details, client IP address, and timestamp.
- `disputes`: Customer grievance records linking bookings, customer, assigned technician, and agency with resolution paths (`RETREAT`, `REFUND`, `REJECT`).
- `pii_reveal_tokens`: Time-bounded (5-minute expiration) single-purpose tokens issued upon successful TOTP step-up authentication for PII decryption.

### Invariants & Protection
- **Public Route Kill Switch Enforcement:** When `maintenance_mode` is enabled, new booking creation (`POST /bookings`) is immediately paused with `503 MAINTENANCE_MODE_ACTIVE`. Existing live tracking remains accessible.
- **Geofence Bypass Auditing:** When `geo_lock_enabled` is disabled by admin, field check-ins beyond 500m are permitted but explicitly logged as `GEOFENCE_BYPASSED` in `system_audit_logs`.
- **Cryptographic PII Protection (Invariant I-8):** Production views return masked PII by default. Unmasking requires a fresh TOTP step-up code, a minimum 5-character written compliance reason, generates a 5-minute auto-expiring token, and appends a `PII_REVEALED` event to the immutable audit trail.
- **Dispute Resolution & Double-Entry Accounting:** Resolving a dispute with `resolutionType === 'REFUND'` directly triggers the double-entry refund engine in `dataStore.issueRefund()`, keeping debits and credits in balance.




