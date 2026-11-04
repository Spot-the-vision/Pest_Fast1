-- 0008_admin_kernel_and_audit.sql
-- Admin Kernel, Compliance, System Audit Logs, and Disputes

-- 1. System Config (Dynamic toggles, kill switches, and platform parameters)
CREATE TABLE IF NOT EXISTS system_config (
  key VARCHAR(100) PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default system config values
INSERT INTO system_config (key, value, description, is_public) VALUES
  ('maintenance_mode', 'false'::jsonb, 'Emergency kill switch pausing new booking creation', true),
  ('auto_dispatch', 'true'::jsonb, 'Automatic technician assignment upon agency booking approval', false),
  ('geo_lock_enabled', 'true'::jsonb, 'Enforce 500m geofence verification on technician arrival', false),
  ('fraud_detection', 'true'::jsonb, 'Velocity rules and rate-limiting enforcement', false),
  ('webhooks_enabled', 'true'::jsonb, 'Inbound webhook processing for payments and SMS gateways', false),
  ('beta_features', 'false'::jsonb, 'Enable experimental UI modules and features', true),
  ('commission_platform_pct', '15'::jsonb, 'Platform revenue share percentage', false),
  ('commission_worker_pct', '55'::jsonb, 'Field technician share percentage', false),
  ('commission_agency_pct', '30'::jsonb, 'Agency / franchise share percentage', false)
ON CONFLICT (key) DO NOTHING;

-- 2. System Audit Logs (Append-only immutable audit trail)
CREATE TABLE IF NOT EXISTS system_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id),
  actor_role VARCHAR(50) NOT NULL,
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(100),
  target_id VARCHAR(100),
  details JSONB DEFAULT '{}'::jsonb,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON system_audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON system_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON system_audit_logs(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON system_audit_logs(created_at DESC);

-- 3. Customer Disputes
CREATE TABLE IF NOT EXISTS disputes (
  id VARCHAR(64) PRIMARY KEY,
  booking_id VARCHAR(64) REFERENCES bookings(id),
  customer_id UUID REFERENCES users(id),
  technician_id UUID REFERENCES users(id),
  agency_id UUID REFERENCES users(id),
  reason TEXT NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'OPEN', -- OPEN, UNDER_REVIEW, RESOLVED, REJECTED
  resolution_type VARCHAR(50), -- RETREAT, REFUND, REJECT
  resolution_notes TEXT,
  refund_amount_paise BIGINT,
  resolved_by UUID REFERENCES users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disputes_booking ON disputes(booking_id);
CREATE INDEX IF NOT EXISTS idx_disputes_customer ON disputes(customer_id);
CREATE INDEX IF NOT EXISTS idx_disputes_status ON disputes(status);

-- 4. PII Reveal Single-Purpose Tokens (5-minute expiration)
CREATE TABLE IF NOT EXISTS pii_reveal_tokens (
  token VARCHAR(128) PRIMARY KEY,
  admin_id UUID REFERENCES users(id) NOT NULL,
  target_user_id UUID REFERENCES users(id) NOT NULL,
  reason TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pii_tokens_expires ON pii_reveal_tokens(expires_at);

