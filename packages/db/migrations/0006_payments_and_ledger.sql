-- 0006_payments_and_ledger.sql
-- Payments, double-entry accounting ledger, worker earnings & payouts, and agency settlements

-- 1. Payments Table (UPI, Cash, Gateway Intents)
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  payment_method TEXT NOT NULL,
  status payment_status NOT NULL DEFAULT 'PENDING',
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  gateway_order_id TEXT,
  gateway_payment_id TEXT UNIQUE,
  gateway_signature TEXT,
  qr_data_string TEXT,
  upi_intent_uri TEXT,
  collected_by_worker_id UUID REFERENCES users(id),
  split_platform_paise BIGINT NOT NULL DEFAULT 0,
  split_worker_paise BIGINT NOT NULL DEFAULT 0,
  split_agency_paise BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  captured_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments (booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_gateway_id ON payments (gateway_payment_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);

-- 2. Worker Earnings Ledger Table
CREATE TABLE IF NOT EXISTS worker_earnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  gross_amount_paise BIGINT NOT NULL,
  worker_cut_paise BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACCRUED' CHECK (status IN ('ACCRUED', 'AVAILABLE', 'PAID')),
  accrued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  available_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_worker_earnings_worker ON worker_earnings (worker_id);
CREATE INDEX IF NOT EXISTS idx_worker_earnings_booking ON worker_earnings (booking_id);

-- 3. Worker Payouts Table (Instant IMPS / UPI Disbursements)
CREATE TABLE IF NOT EXISTS worker_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'PROCESSING', 'SETTLED', 'FAILED')),
  payout_method TEXT NOT NULL DEFAULT 'UPI',
  provider_reference TEXT UNIQUE NOT NULL,
  utr TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_worker_payouts_worker ON worker_payouts (worker_id);

-- 4. Agency Settlements Table (Periodic GMV Settlements)
CREATE TABLE IF NOT EXISTS agency_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES agency_profiles(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  gross_gmv_paise BIGINT NOT NULL DEFAULT 0,
  platform_fee_paise BIGINT NOT NULL DEFAULT 0,
  net_payout_paise BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISBURSED', 'FAILED')),
  utr TEXT,
  disbursed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agency_settlements_agency ON agency_settlements (agency_id);

-- 5. Immutable Double-Entry Accounting Ledger
CREATE TABLE IF NOT EXISTS accounting_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  account TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('DEBIT', 'CREDIT')),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounting_ledger_tx ON accounting_ledger (transaction_id);
CREATE INDEX IF NOT EXISTS idx_accounting_ledger_booking ON accounting_ledger (booking_id);
CREATE INDEX IF NOT EXISTS idx_accounting_ledger_account ON accounting_ledger (account);

