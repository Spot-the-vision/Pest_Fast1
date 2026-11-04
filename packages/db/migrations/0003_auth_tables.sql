-- 0003_auth_tables.sql
-- Core identity, authentication sessions, role profiles, and provider-token-only KYC

-- 1. Users table (Central identity across all four roles)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT UNIQUE,
  email CITEXT UNIQUE,
  password_hash TEXT,
  role user_role NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  failed_login_attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- 2. Auth sessions table (Refresh-token rotation and session persistence)
CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip_address TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_hash ON auth_sessions (refresh_hash);

-- 3. OTP challenges table (Customer login & verification)
CREATE TABLE IF NOT EXISTS otp_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'CUSTOMER_LOGIN',
  code_hash TEXT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_challenges_phone_purpose ON otp_challenges (phone, purpose);

-- 4. Customer profiles table
CREATE TABLE IF NOT EXISTS customer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Customer',
  masked_name TEXT NOT NULL DEFAULT 'C***',
  preferred_language TEXT DEFAULT 'en',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_profiles_user ON customer_profiles (user_id);

-- 5. Customer saved addresses table
CREATE TABLE IF NOT EXISTS customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customer_profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  address_line TEXT NOT NULL,
  locality TEXT,
  pincode TEXT NOT NULL,
  coordinates GEOGRAPHY(Point, 4326),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_cust ON customer_addresses (customer_id);

-- 6. Agency profiles table
CREATE TABLE IF NOT EXISTS agency_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  hub_code TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL DEFAULT 'Bangalore',
  license_number TEXT,
  gstin TEXT,
  hub_location GEOGRAPHY(Point, 4326),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agency_profiles_user ON agency_profiles (user_id);
CREATE INDEX IF NOT EXISTS idx_agency_hub ON agency_profiles USING GIST (hub_location);

-- 7. Technician profiles table
CREATE TABLE IF NOT EXISTS technician_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  agency_id UUID REFERENCES agency_profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  proxy_phone TEXT,
  license_code TEXT,
  kyc_status kyc_status NOT NULL DEFAULT 'PENDING',
  is_on_duty BOOLEAN NOT NULL DEFAULT FALSE,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  completed_jobs_count INT NOT NULL DEFAULT 0,
  last_known_location GEOGRAPHY(Point, 4326),
  last_location_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_technician_profiles_user ON technician_profiles (user_id);
CREATE INDEX IF NOT EXISTS idx_tech_agency ON technician_profiles (agency_id);
CREATE INDEX IF NOT EXISTS idx_tech_location ON technician_profiles USING GIST (last_known_location);

-- 8. KYC records table (Provider-token-only: NO raw Aadhaar/PAN stored)
CREATE TABLE IF NOT EXISTS kyc_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type TEXT NOT NULL DEFAULT 'TECHNICIAN', -- 'TECHNICIAN' | 'AGENCY'
  subject_id UUID NOT NULL,
  provider TEXT NOT NULL DEFAULT 'SIGNZY_STUB',
  provider_reference TEXT,
  status kyc_status NOT NULL DEFAULT 'PENDING',
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_kyc_record UNIQUE (subject_type, subject_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_kyc_records_subject ON kyc_records (subject_type, subject_id);
CREATE INDEX IF NOT EXISTS idx_kyc_records_status ON kyc_records (status);

