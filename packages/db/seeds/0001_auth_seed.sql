-- 0001_auth_seed.sql
-- Seed initial root administrator, agency partner, field technician, customer, and pending KYC applications.

-- 1. Super-Admin
INSERT INTO users (id, email, password_hash, role, status)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'admin@easyhicare.com',
  -- Scrypt hash for 'RootAdmin@123'
  'scrypt$N=16384,r=8,p=1$c2FsdF9hZG1pbg$08e001859bf544db070dcaef4432a1df7a7f4339e0ad74271c7793d84639e440b8a192aa0631db0089d7fa6ca1aeae015bb76949392c0199e19d7d498fa6ee94',
  'ADMIN',
  'ACTIVE'
) ON CONFLICT (email) DO NOTHING;

-- 2. EcoPest Agency
INSERT INTO users (id, email, password_hash, role, status)
VALUES (
  '22222222-2222-2222-2222-222222222222',
  'agency@ecopest.com',
  -- Scrypt hash for 'password123'
  'scrypt$N=16384,r=8,p=1$c2FsdF9hZ2VuY3k$61b6cff2f0beba14ff2f4c46f1fa70b9df631b0fc21da44a956d7fe8eaec2172ee8e7aa963eeec7fcb29ecb9b8b0e8902cae3895bb7fe6a71e21b7425f385c94',
  'AGENCY',
  'ACTIVE'
) ON CONFLICT (email) DO NOTHING;

INSERT INTO agency_profiles (id, user_id, name, hub_code, city, license_number, gstin, hub_location, is_active)
VALUES (
  'a2222222-2222-2222-2222-222222222222',
  '22222222-2222-2222-2222-222222222222',
  'EcoPest Solutions',
  'PF-HUB-8821',
  'Bangalore',
  'CIB-KA-2021-9921',
  '29AAECE8821M1Z5',
  ST_SetSRID(ST_MakePoint(77.5946, 12.9716), 4326)::geography,
  TRUE
) ON CONFLICT (hub_code) DO NOTHING;

-- 3. Vikram Rathore Technician
INSERT INTO users (id, phone, password_hash, role, status)
VALUES (
  '33333333-3333-3333-3333-333333333333',
  '+919876543210',
  -- Scrypt hash for '4829'
  'scrypt$N=16384,r=8,p=1$c2FsdF93b3JrZXI$df0e39a3f9c67ec9fc7cb545c911b3bc2e307730e2f5b3571d782cf7da7971e4aa6b472eecfe8bc0093836371cb14b0df1451f0cbe1a90cfaeefd7dfd7bc698c',
  'TECHNICIAN',
  'ACTIVE'
) ON CONFLICT (phone) DO NOTHING;

INSERT INTO technician_profiles (
  id, user_id, agency_id, name, proxy_phone, license_code, kyc_status, is_on_duty, rating, completed_jobs_count, last_known_location, last_location_updated_at
) VALUES (
  't3333333-3333-3333-3333-333333333333',
  '33333333-3333-3333-3333-333333333333',
  'a2222222-2222-2222-2222-222222222222',
  'Vikram Rathore',
  '+918000000001',
  'LIC-KA-2024-88',
  'APPROVED',
  TRUE,
  4.94,
  48,
  ST_SetSRID(ST_MakePoint(77.5900, 12.9300), 4326)::geography,
  NOW()
) ON CONFLICT (user_id) DO NOTHING;

-- 4. Aarav Sharma Customer
INSERT INTO users (id, phone, role, status)
VALUES (
  '44444444-4444-4444-4444-444444444444',
  '+919840211982',
  'CUSTOMER',
  'ACTIVE'
) ON CONFLICT (phone) DO NOTHING;

INSERT INTO customer_profiles (id, user_id, full_name, masked_name, preferred_language)
VALUES (
  'c4444444-4444-4444-4444-444444444444',
  '44444444-4444-4444-4444-444444444444',
  'Aarav Sharma',
  'A*** S***',
  'en'
) ON CONFLICT (user_id) DO NOTHING;

INSERT INTO customer_addresses (id, customer_id, label, address_line, locality, pincode, coordinates, is_default)
VALUES (
  'ad444444-4444-4444-4444-444444444444',
  'c4444444-4444-4444-4444-444444444444',
  'Home',
  'Flat 402, Palm Grove Residency, 11th Main Rd, Jayanagar 4th Block, Bengaluru 560011',
  'Jayanagar 4th Block, BLR',
  '560011',
  ST_SetSRID(ST_MakePoint(77.5938, 12.9250), 4326)::geography,
  TRUE
) ON CONFLICT DO NOTHING;

-- 5. KYC Records for Agency Applications (Provider token only, NO raw Aadhaar/PAN)
INSERT INTO kyc_records (
  id, subject_type, subject_id, provider, provider_reference, status, metadata
) VALUES (
  'k5555555-5555-5555-5555-555555555555',
  'AGENCY',
  '55555555-5555-5555-5555-555555555555',
  'SIGNZY_STUB',
  'KYC-REF-9921',
  'PENDING',
  '{"applicant_name": "Ramesh Naidu", "agency_name": "Apex Pest Bangalore", "license": "CIB-KA-2024-419", "gstin": "29AABCU9603R1ZM", "city": "Bangalore"}'::jsonb
) ON CONFLICT (subject_type, subject_id, provider) DO NOTHING;

INSERT INTO kyc_records (
  id, subject_type, subject_id, provider, provider_reference, status, metadata
) VALUES (
  'k6666666-6666-6666-6666-666666666666',
  'AGENCY',
  '66666666-6666-6666-6666-666666666666',
  'SIGNZY_STUB',
  'KYC-REF-9922',
  'PENDING',
  '{"applicant_name": "Deepak Sharma", "agency_name": "CleanShield NCR", "license": "CIB-HR-2023-882", "gstin": "06AABCC1234F1Z8", "city": "Gurgaon"}'::jsonb
) ON CONFLICT (subject_type, subject_id, provider) DO NOTHING;

