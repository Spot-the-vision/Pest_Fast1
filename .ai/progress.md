# Easy HiCare — Project Progress

## 1. What's Shipped (✅ Fully Shipped)

- [x] **Monorepo Architecture (REF-01 to REF-06):**
  - Unified 4 frontend apps under Turborepo and PNPM workspaces.
  - Extracted 7 shared packages (`@pest-free/ui-kit`, `@pest-free/shared-config`, `@pest-free/shared-utils`, `@pest-free/shared-hooks`, `@pest-free/api-client`, `@pest-free/shared-types`, `@pest-free/db`).
- [x] **Dead Code & TypeScript Elimination (REF-07):**
  - Removed 2,900+ lines of redundant TypeScript and duplicate files.
  - Converted all runtime files to pure JavaScript (`.jsx`, `.js`, `.mjs`).
- [x] **Unit Testing Suite (REF-08):**
  - 28 pure JavaScript unit tests passing cleanly with Vitest in `apps/customer-app`.
  - Testing pricing calculations, technician scoring/ranking, booking state machine, smart quote recommendations, and chemical safety answers.
- [x] **End-to-End Operational Flow:**
  - Customer 4-step booking flow with instant pricing, GST, and plan multipliers.
  - Interactive worker arrival OTP keypad with sound effects.
  - Mandatory customer review gate blocking completion PIN disclosure.
  - Automated UPI dynamic QR code generation for on-the-spot settlements.
- [x] **Multi-App Dev Runner & Single-Port Platform:**
  - Single dynamic port runner (`dev.mjs`) hosting all 4 portals (`/customer`, `/technician`, `/agency`, `/admin`) + `/api/state`.
  - Zero CORS overhead, instant client-side switching, and dynamic collision avoidance.
  - Removed legacy multi-port mode (`--multi` and ports 5174/5175/5176) to guarantee single-port execution.
- [x] **Agency Rates & Promotional Offers Management:**
  - Dynamic services management tab in Agency Dashboard (`ServicesManagement.jsx`).
  - Audit tab in Admin Dashboard (`AdminServicesAuditTab.jsx`).
  - Active promotional offer discount calculations in `@pest-free/shared-utils/pricing.js`.
  - Ant eradication service and custom services state synchronization.
- [x] **Production Builds:**
  - Turborepo parallel builds verified across all 4 apps via `npm run build`.

---

## 2. In Progress (🚧 In Progress)

- [ ] **AI Context Governance & Memory System:**
  - Establishing `.ai/` persistent documentation and session protocols.
  - Upgrading `AGENTS.md` and creating `rules.md` and `architecture.md`.
- [ ] **Cross-Device Mobile Viewport Testing:**
  - Validating touch responsiveness on small screens (<380px) and tablet viewports.

---

## 3. Planned / Next Up (📋 Backlog)

- [ ] **Capacitor Android Shell:**
  - Initialize Capacitor configuration in `apps/customer-app` and `apps/worker-app`.
  - Validate native geofencing and GPS radar updates.
- [ ] **Production Backend Integration:**
  - Replace `.pest-free-live-state.json` mock sync with NestJS REST & WebSocket gateways (`apps/api`).
  - Wire PostgreSQL + PostGIS nearest-worker queries in `packages/db`.
- [ ] **Automated WhatsApp Reminders:**
  - BullMQ background jobs for owner approval prompts and customer arrival notices.

---

## 4. Known Bugs & Gotchas

1. **Port Collisions (EADDRINUSE):**
   - *Behavior:* `dev.mjs` automatically finds the next open port (e.g., 3001, 3002) if 3000 is occupied.
   - *Fix:* Stop lingering node processes with `Get-Process node | Stop-Process -Force` in PowerShell.
2. **State File Corruption:**
   - *Symptom:* UI stalls or displays "Booking Not Found" after manual edits.
   - *Fix:* Reset state via POST to `http://localhost:<PORT>/api/state/reset` or delete `.pest-free-live-state.json`.
3. **Pure JS Constraint:**
   - *Gotcha:* Never create `.ts` or `.tsx` files. Vitest is configured for pure JavaScript module resolution.
4. **Turbo 2.0 Config Migration:**
   - *Gotcha:* Turbo 2.0 requires `"tasks"` key instead of deprecated `"pipeline"` in `turbo.json`.
5. **PNPM Workspace Resolution on Fresh Clones:**
   - *Gotcha:* Ensure `.npmrc` has `link-workspace-packages=true` and `prefer-workspace-packages=true` so local `@pest-free/*` packages link properly.
