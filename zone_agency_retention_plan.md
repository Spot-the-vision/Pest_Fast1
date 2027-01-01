# Multi-Agency Zone Management, Agency Retention & Dynamic Fleet Operations
## End-to-End Implementation Plan

---

### Executive Summary & Vision

This plan details the full end-to-end architecture and step-by-step implementation for our multi-agency pest control operations network in **Hyderabad**. It introduces five game-changing business features:

1. **4 Hyderabad Operational Zones**: Agencies register to exactly one zone to ensure hyper-local service delivery.
2. **Agency Specialization Matrix (Conflict Prevention)**: Agencies are tagged with non-overlapping strengths (e.g., Warranty Specialist, Express Service, Pet/Family-Safe, Budget Champion) so each agency wins on its unique value proposition rather than toxic price-wars.
3. **Customer Retention Lock-in ("Sticky Routing")**: Once a customer books or logs in with an agency, their phone/email is locked to that agency. On future visits, competitor agencies are masked, giving the acquiring agency 100% repeat-business security.
4. **Dynamic Worker-Based Capacity Throttling**: Daily booking caps calibrated to active field workers (e.g., 2 workers = 2 jobs/day, 6 workers = 6 jobs/day). When capped, status switches to *"Fully Booked Today"*, automatically giving opportunities to other available agencies in that zone.
5. **Agency Command Hub & Live GPS Worker Radar**: Agency owners monitor active field technicians on a live map, track job stages, and view real-time daily quota fulfillment.

---

```mermaid
graph TD
    subgraph ZoneLayer [1. Hyderabad 4-Zone Partitioning]
        Z1["Zone 1: West / Cyberabad<br/>(Hitec, Gachibowli, Madhapur, Kondapur)"]ja
        Z2["Zone 2: Central Hyderabad<br/>(Banra Hills, Jubilee Hills, Somajiguda, Begumpet)"]
        Z3["Zone 3: North / Secunderabad<br/>(Kompally, Alwal, Malkajgiri, Trimulgherry)"]
        Z4["Zone 4: East & South Hyderabad<br/>(LB Nagar, Dilsukhnagar, Uppal, Charminar)"]
    end

    subgraph CustomerLifecycle [2. Customer Entry & Sticky Lock-in]
        NEW_CUST["Customer Enters Mobile / Zone"]
        CHECK_LOCK{"Has Previous Booking / Sticky Lock?"}
        SHOW_CATALOG["Show Zone Agencies<br/>Filtered by Specialization Tags"]
        LOCK_TO_AGENCY["Locked Agency Portal<br/>Competitors Masked (100% Retention)"]
    end

    subgraph AgencyCapacity [3. Dynamic Daily Capacity Throttling]
        AG_REG["Agency Profile: N Workers"]
        CAP_CHECK{"Daily Jobs >= Daily Worker Cap?"}
        SLOT_AVAILABLE["Accepting Bookings (Live)"]
        MARK_BUSY["Mark 'Fully Booked Today'<br/>Overflow routed to other zone agencies"]
    end

    subgraph FleetRadar [4. Field Tracking & Operations]
        WORKER_APP["Worker App Telemetry"]
        AG_DASH["Agency Dashboard Live Map"]
        RADAR["OpenStreetMap Live Technician Radar"]
    end

    Z1 & Z2 & Z3 & Z4 --> NEW_CUST
    NEW_CUST --> CHECK_LOCK
    CHECK_LOCK -- "No (New Customer)" --> SHOW_CATALOG
    CHECK_LOCK -- "Yes (Returning Customer)" --> LOCK_TO_AGENCY
    SHOW_CATALOG --> CAP_CHECK
    CAP_CHECK -- "Under Cap" --> SLOT_AVAILABLE
    CAP_CHECK -- "At / Over Cap" --> MARK_BUSY
    SLOT_AVAILABLE --> LOCK_TO_AGENCY
    WORKER_APP --> RADAR --> AG_DASH
```

---

## 1. Hyderabad 4-Zone System & Agency Registration

### 1.1 Zone Definitions
Hyderabad is partitioned into 4 distinct operational zones with mapped PIN codes and major localities:

| Zone ID | Zone Name | Primary Coverage Localities | PIN Code Prefix Clusters |
| :--- | :--- | :--- | :--- |
| **`HYD-WEST`** | **Cyberabad & West Hyderabad** | Hitec City, Gachibowli, Madhapur, Kondapur, Manikonda, Financial District, Miyapur | 500081, 500032, 500084, 500049, 500089 |
| **`HYD-CENTRAL`** | **Central Hyderabad** | Banjara Hills, Jubilee Hills, Somajiguda, Panjagutta, Begumpet, Ameerpet, Khairatabad | 500034, 500033, 500082, 500016, 500004 |
| **`HYD-NORTH`** | **Secunderabad & North Zone** | Secunderabad, Kompally, Alwal, Malkajgiri, Sainikpuri, Trimulgherry, Bowenpally | 500003, 500015, 500010, 500047, 500100 |
| **`HYD-EAST-SOUTH`** | **East & South Hyderabad** | LB Nagar, Dilsukhnagar, Uppal, Nacharam, Kothapet, Malakpet, Charminar, Rajendranagar | 500074, 500060, 500039, 500036, 500002 |

### 1.2 Agency Registration Rule
- During registration, an agency selects **one single zone** where their operational license and field hub are located.
- The platform validates their operational zone against the database.
- An agency's listing, dispatch eligibility, and worker jobs are strictly bound to their selected zone.

---

## 2. Agency Differentiation & Conflict-Prevention Filters

To avoid direct price cuts and destructive competition between agencies in the same zone, each agency receives **exclusive specialization tags and badges**.

### 2.1 Core Differentiation Badges

1. 🛡️ **Warranty Shield Specialist (`tag_warranty`)**:
   - Specializes in long-term guarantees (90-day / 180-day free re-visit guarantees).
   - Best for homeowners seeking zero-risk assurances.
2. ⚡ **Express & Same-Day Specialist (`tag_express`)**:
   - Focuses on 60–90 minute rapid response callouts.
   - Ideal for food businesses, restaurant kitchens, and urgent move-ins.
3. 🌿 **Pet & Child Friendly Eco-Safe (`tag_family_safe`)**:
   - Uses certified 100% odourless, organic/herbal formulations with CIB&RC non-toxic clearance.
   - Tailored for homes with infants, elderly family members, or pets.
4. 💰 **Budget & Value Champion (`tag_budget_friendly`)**:
   - Offers transparent, competitive base pricing with zero hidden add-ons.
   - Appeals to students, bachelors, and price-sensitive renters.
5. 🏢 **Heavy Infestation & Commercial Master (`tag_commercial_heavy`)**:
   - Equipped for restaurants, warehouses, IT campuses, and severe infestations.

### 2.2 Customer App Filter Bar
When a new customer enters the app:
- Zone is detected via GPS or manually chosen from a dropdown.
- Filter chips appear at the top:
  `[ All ]` `[ 🛡️ Warranty Guarantee ]` `[ ⚡ Fast / Same-Day ]` `[ 🌿 Pet & Child Safe ]` `[ 💰 Budget Friendly ]` `[ 🏢 Heavy Infestation ]`.
- Agencies are sorted dynamically, highlighting their verified badge prominently.

---

## 3. "Sticky" Customer Retention & Security Lock-in

### 3.1 Business Motivation
Agencies spend effort delivering high-quality service. If a returning customer comes back to the platform, the platform must protect that relationship and **prevent rival agencies from poaching the customer**.

### 3.2 Lock-in Logic Flow
1. **Binding Creation**:
   - When Customer `C` books with Agency `A` (or signs up through Agency `A`'s link/QR), a binding record is created:
     ```json
     {
       "customerId": "cust_9876543210",
       "phone": "+919876543210",
       "email": "customer@example.com",
       "lockedAgencyId": "agency_hyderabad_west_01",
       "lockedAt": "2026-10-25T17:30:00Z",
       "bookingCount": 1
     }
     ```
2. **Returning Login Handling**:
   - When the customer signs in with their Phone OTP or Email:
     - The system queries `CustomerAgencyBinding`.
     - **If locked**: The customer is directed directly to their **Exclusive Agency View**.
     - The general agency comparison marketplace is **completely hidden**.
     - Customer sees: Agency branding, past service records, direct 1-click re-booking, and technician contact.
   - **If new customer**: The customer sees the full zone-wide catalog with all agency options and filters.

---

## 4. Dynamic Daily Capacity Throttling & Auto-Load Balancing

### 4.1 Capacity Formula
Each agency declares its registered active field technician count. The daily booking threshold is enforced:
$$\text{Max Daily Bookings} = \text{Active Technicians Count} \times \text{Jobs Per Tech Per Day Limit}$$

*Example*:
- Agency A has **2 technicians** $\rightarrow$ Daily Cap = **2 jobs/day**
- Agency B has **6 technicians** $\rightarrow$ Daily Cap = **6 jobs/day**

### 4.2 Real-Time Capacity States

| Condition | Agency Status | UI Representation | Action |
| :--- | :--- | :--- | :--- |
| $\text{Bookings Today} < \text{Daily Cap}$ | `AVAILABLE` | 🟢 **Slots Available Today** | Open for instant booking |
| $\text{Bookings Today} == \text{Daily Cap}$ | `SLOT_FULL` | 🟡 **Fully Booked Today (Next Slot: Tomorrow)** | Customer cannot select today's slot; directed to tomorrow or other agencies |
| Agency manually pauses | `OFF_DUTY` | ⚪ **Temporarily Busy** | Hidden from live dispatch |

### 4.3 Benefit for the Ecosystem
- Prevents over-booking and late arrivals for small agencies (2 technicians).
- Once Agency A hits its 2-job cap for the day, upcoming customer traffic naturally shifts to Agency B, Agency C, etc., maintaining high customer satisfaction across Hyderabad.

---

## 5. Agency Hub & Real-Time Worker Live Map Tracking

### 5.1 Real-Time Technician Radar
- Built using **Leaflet / OpenStreetMap** with custom SVG technician markers.
- Technician coordinates are updated via the Technician Mobile Console (`apps/worker-app`) every 15–30 seconds.
- Agency dashboard displays:
  - **Live Worker Pins**: Showing worker photo, name, status (`En Route`, `At Location`, `In Service`, `Available`).
  - **Active Job Route**: Polyline from technician's live GPS to customer doorstep.
  - **ETA Calculator**: Dynamic arrival window calculation based on distance.

### 5.2 Dynamic Records & Job Metrics
- Daily quota gauge: `[ 3 / 6 Jobs Booked Today - 50% Capacity ]`.
- Live technician roster with instant call and job re-dispatch controls.
- Completed job invoices, customer feedback, and CIB&RC chemical compliance certificates.

---

## 6. Data Models & API Specifications

### 6.1 State / DB Schema Extensions

```typescript
// 1. Agency Entity
interface Agency {
  id: string;
  name: string;
  phone: string;
  zone: 'HYD-WEST' | 'HYD-CENTRAL' | 'HYD-NORTH' | 'HYD-EAST-SOUTH';
  address: string;
  licenseNumber: string;
  specializationTag: 'tag_warranty' | 'tag_express' | 'tag_family_safe' | 'tag_budget_friendly' | 'tag_commercial_heavy';
  tagBadgeLabel: string; // e.g. "Warranty Shield Specialist"
  activeWorkerCount: number; // e.g. 2 or 6
  maxJobsPerWorkerPerDay: number; // default: 1 or 2
  dailyCapacity: number; // activeWorkerCount * maxJobsPerWorkerPerDay
  todayBookedCount: number;
  status: 'ACTIVE' | 'BUSY_TODAY' | 'INACTIVE';
  rating: number;
  priceLevel: '₹' | '₹₹' | '₹₹₹';
}

// 2. Customer Retention Binding Entity
interface CustomerAgencyBinding {
  id: string;
  customerPhone: string;
  customerEmail?: string;
  lockedAgencyId: string;
  firstBookedDate: string;
  totalOrdersWithAgency: number;
  isLocked: boolean; // true = only sees lockedAgencyId
}

// 3. Worker Live Telemetry Entity
interface WorkerTelemetry {
  workerId: string;
  agencyId: string;
  workerName: string;
  phone: string;
  currentLat: number;
  currentLng: number;
  heading: number;
  currentJobId?: string;
  status: 'IDLE' | 'EN_ROUTE' | 'ON_JOB' | 'OFFLINE';
  lastPingTime: string;
}
```

### 6.2 Key API Endpoints

1. **`GET /api/agencies?zone={zoneId}&tag={tagFilter}`**
   - Returns agencies strictly within the zone, sorted by specialization tag.
   - Automatically marks agencies at daily capacity as `BUSY_TODAY`.

2. **`POST /api/customer/check-lock`**
   - Payload: `{ phone: string, email?: string }`
   - Response:
     - If bound: `{ isLocked: true, agency: AgencyDetails, message: "Welcome back! Connecting you to your registered service provider." }`
     - If unbound: `{ isLocked: false, availableZones: [...] }`

3. **`POST /api/agency/set-capacity`**
   - Payload: `{ agencyId: string, workerCount: number, maxJobsPerWorker: number }`
   - Updates capacity threshold dynamically.

4. **`GET /api/agency/{agencyId}/live-fleet`**
   - Returns real-time GPS coordinates of all active technicians for the agency's live map.

---

## 7. Step-by-Step Implementation Roadmap

```mermaid
gantt
    title Hyderabad Multi-Agency Platform Implementation Timeline
    dateFormat  YYYY-MM-DD
    section Phase 1: Zone & Agency Model
    Define Hyderabad 4 Zones & Pin Codes    :p1_1, 2026-10-26, 2d
    Specialization Tags & Schema Migration   :p1_2, after p1_1, 2d
    section Phase 2: Retention Lock-in
    Customer Agency Binding Logic           :p2_1, after p1_2, 3d
    Customer App Smart Rerouting Modal      :p2_2, after p2_1, 2d
    section Phase 3: Capacity Engine
    Daily Quota Counter & Worker Throttling :p3_1, after p2_2, 3d
    "Fully Booked" Logic & Slot Balancer    :p3_2, after p3_1, 2d
    section Phase 4: Agency Live Radar
    Leaflet Fleet Telemetry Hub             :p4_1, after p3_2, 3d
    Dynamic Analytics & Records Dashboard   :p4_2, after p4_1, 3d
```

### Phase 1: Zone Partitioning & Agency Specialization Setup
- [ ] Add the 4 Hyderabad Zone constants (`HYD-WEST`, `HYD-CENTRAL`, `HYD-NORTH`, `HYD-EAST-SOUTH`) in shared models.
- [ ] Update Agency Registration form in `apps/agency-dashboard` to mandate single-zone selection and specialization tag assignment.
- [ ] Implement agency tag filtering pills in `apps/customer-app`.

### Phase 2: Customer Sticky Lock-in Implementation
- [ ] Implement `CustomerAgencyBinding` in the backend state engine.
- [ ] Add phone/email lock check on login in `apps/customer-app`.
- [ ] If locked, render the exclusive Agency Portal UI; block navigation to competitor agency listings.

### Phase 3: Dynamic Worker-Based Capacity Throttling
- [ ] Calculate `dailyCapacity = workerCount * maxJobsPerWorker`.
- [ ] Add automated date-based counter that tracks today's bookings per agency.
- [ ] When capacity is reached:
  - Mark agency status as `BUSY_TODAY`.
  - Disable same-day booking slots; prompt customer to choose next day or choose another available agency in the same zone.

### Phase 4: Agency Live Worker Radar & Operations Hub
- [ ] Integrate Leaflet GPS map into `apps/agency-dashboard`.
- [ ] Display real-time worker pins with statuses (`Available`, `En Route`, `At Job`).
- [ ] Add live progress gauges tracking daily booked clients vs. max worker capacity.

---

## 8. Summary of Benefits

| Feature | For Customers | For Agencies | For Platform |
| :--- | :--- | :--- | :--- |
| **4 Hyderabad Zones** | Faster response times and local technicians | No cross-city travel; lower fuel & travel time | Streamlined geospatial dispatch |
| **Specialization Tags** | Clear choice (Warranty vs. Speed vs. Budget vs. Pet-Safe) | Avoids price wars; wins on core expertise | Higher conversion rate |
| **Sticky Customer Lock-in** | Familiar technicians and consistent quality | 100% customer retention; protects client book | High agency trust and platform loyalty |
| **Capacity Throttling** | Guaranteed timely service with zero delays | Prevents technician burnout; balanced workload | Fair distribution across small and large agencies |
| **Live Worker Radar** | Real-time ETA updates | Full visibility of field staff and daily goals | Operational transparency |
