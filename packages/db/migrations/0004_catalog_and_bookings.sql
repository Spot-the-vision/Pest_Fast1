-- 0004_catalog_and_bookings.sql
-- Service catalog, bookings, booking items, booking events, and idempotency store

-- 1. Service Catalog Table
CREATE TABLE IF NOT EXISTS service_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID REFERENCES agency_profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'PEST_CONTROL',
  service_key TEXT NOT NULL,
  name TEXT NOT NULL,
  base_price_paise INT NOT NULL,
  offer_percent INT NOT NULL DEFAULT 0,
  warranty_days INT NOT NULL DEFAULT 90,
  chemical_name TEXT,
  chemical_guideline TEXT,
  tagline TEXT,
  image_key TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_agency_service_key UNIQUE (agency_id, service_key)
);

CREATE INDEX IF NOT EXISTS idx_catalog_agency_key ON service_catalog (agency_id, service_key);
CREATE INDEX IF NOT EXISTS idx_catalog_active ON service_catalog (is_active);

-- 2. Bookings Table (Canonical server record)
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_reference TEXT NOT NULL UNIQUE, -- EHC-YYYY-NNNNN
  customer_id UUID REFERENCES customer_profiles(id) ON DELETE SET NULL,
  agency_id UUID REFERENCES agency_profiles(id) ON DELETE SET NULL,
  technician_id UUID REFERENCES technician_profiles(id) ON DELETE SET NULL,
  status booking_status NOT NULL DEFAULT 'BOOKING_PLACED',
  property_type TEXT NOT NULL,
  plan_type TEXT NOT NULL,
  dispatch_type TEXT NOT NULL DEFAULT 'standard',
  scheduled_date DATE NOT NULL,
  time_slot TEXT NOT NULL,
  subtotal_paise INT NOT NULL,
  discount_paise INT NOT NULL DEFAULT 0,
  taxes_paise INT NOT NULL DEFAULT 0,
  total_amount_paise INT NOT NULL,
  work_address TEXT NOT NULL,
  locality TEXT,
  pincode TEXT NOT NULL,
  service_coordinates GEOGRAPHY(Point, 4326),
  arrival_otp_hash TEXT,
  completion_pin_hash TEXT,
  work_completed_at TIMESTAMPTZ,
  review_submitted_at TIMESTAMPTZ,
  completion_pin_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_ref ON bookings (booking_reference);
CREATE INDEX IF NOT EXISTS idx_bookings_cust ON bookings (customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_agency ON bookings (agency_id);
CREATE INDEX IF NOT EXISTS idx_bookings_tech ON bookings (technician_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings (scheduled_date);
CREATE INDEX IF NOT EXISTS idx_bookings_coords ON bookings USING GIST (service_coordinates);

-- 3. Booking Items Table (Line-item breakdown)
CREATE TABLE IF NOT EXISTS booking_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  service_id UUID REFERENCES service_catalog(id) ON DELETE SET NULL,
  service_key TEXT NOT NULL,
  name TEXT NOT NULL,
  unit_price_paise INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  subtotal_paise INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_items_booking ON booking_items (booking_id);

-- 4. Booking Events Table (Audit timeline of all state transitions)
CREATE TABLE IF NOT EXISTS booking_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  actor_id UUID,
  actor_role TEXT,
  event_type TEXT NOT NULL,
  from_status booking_status,
  to_status booking_status,
  payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_events_booking ON booking_events (booking_id);

-- 5. Idempotency Keys Table
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  caller_id UUID,
  endpoint TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_status INT NOT NULL,
  response_body JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_idempotency_expires ON idempotency_keys (expires_at);

