-- 0002_enums.sql
-- Canonical enums matching @pest-free/shared-types contracts.js

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM (
    'CUSTOMER',
    'WORKER',
    'AGENCY',
    'ADMIN'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE booking_status AS ENUM (
    'BOOKING_PLACED',
    'AGENCY_APPROVED',
    'TECHNICIAN_ACCEPTED',
    'ON_THE_WAY',
    'ARRIVED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM (
    'PENDING',
    'AUTHORIZED',
    'CAPTURED',
    'FAILED',
    'REFUNDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE kyc_status AS ENUM (
    'NOT_SUBMITTED',
    'PENDING',
    'VERIFIED',
    'APPROVED',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

