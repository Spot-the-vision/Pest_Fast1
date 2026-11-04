-- 0001_extensions.sql
-- Enables PostGIS for spatial queries, pgcrypto for UUID/hash generation, and citext for case-insensitive emails.

CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";

