-- 0005_dispatch_and_execution.sql
-- Privacy release records, customer service reviews, and chemical safety checklists

-- 1. Contact Release Records (Two-step owner privacy authorization)
CREATE TABLE IF NOT EXISTS booking_contact_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL,
  actor_role user_role NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_releases_booking ON booking_contact_releases (booking_id);

-- 2. Customer Treatment Reviews
CREATE TABLE IF NOT EXISTS booking_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customer_profiles(id) ON DELETE SET NULL,
  rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_reviews_booking ON booking_reviews (booking_id);

-- 3. Chemical Safety Checklists (CIB&RC compliance)
CREATE TABLE IF NOT EXISTS chemical_checklists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES technician_profiles(id) ON DELETE CASCADE,
  chemical_batch_no TEXT NOT NULL,
  dilution_verified BOOLEAN NOT NULL DEFAULT TRUE,
  safety_gear_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  applicator_equipped BOOLEAN NOT NULL DEFAULT TRUE,
  before_photo_url TEXT,
  after_photo_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chemical_checklists_booking ON chemical_checklists (booking_id);

