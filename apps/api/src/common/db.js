import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_ENV_PATH = path.resolve(__dirname, '../../../../.env');

let envLoaded = false;
export function loadRootEnv() {
  if (envLoaded) return;
  envLoaded = true;
  try {
    if (!fs.existsSync(ROOT_ENV_PATH)) return;
    const raw = fs.readFileSync(ROOT_ENV_PATH, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch (err) {
    console.warn('[DB] Could not load root .env:', err.message);
  }
}

loadRootEnv();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CANONICAL_UUIDS = new Map([
  ['usr-admin-001', '11111111-1111-1111-1111-111111111111'],
  ['usr-agency-001', '22222222-2222-2222-2222-222222222222'],
  ['agency-hub-8821', 'a2222222-2222-2222-2222-222222222222'],
  ['usr-tech-001', '33333333-3333-3333-3333-333333333333'],
  ['tech-wrk-101', 'a3333333-3333-3333-3333-333333333333'],
  ['usr-tech-002', '33333333-3333-3333-3333-333333333334'],
  ['prof-tech-002', '33333333-3333-3333-3333-333333333344'],
  ['usr-cust-001', '44444444-4444-4444-4444-444444444444'],
  ['cust-prof-001', 'c4444444-4444-4444-4444-444444444444'],
  ['prof-cust-001', 'c4444444-4444-4444-4444-444444444444'],
  ['addr-001', 'ad444444-4444-4444-4444-444444444444'],
]);

const uuidToOriginal = new Map();
for (const [orig, uuid] of CANONICAL_UUIDS.entries()) {
  uuidToOriginal.set(uuid, orig);
}

/**
 * Convert any string ID (e.g. 'usr-admin-001', 'BK-1042') into a valid UUID
 * deterministically so PostgreSQL uuid columns never fail on legacy string IDs.
 */
export function toUuid(id) {
  if (!id) return null;
  const str = String(id);
  if (UUID_REGEX.test(str)) return str.toLowerCase();
  if (CANONICAL_UUIDS.has(str)) return CANONICAL_UUIDS.get(str);
  const hash = crypto.createHash('sha256').update(str).digest('hex');
  const uuid = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  CANONICAL_UUIDS.set(str, uuid);
  uuidToOriginal.set(uuid, str);
  return uuid;
}

export function fromUuid(uuid) {
  if (!uuid) return null;
  return uuidToOriginal.get(String(uuid).toLowerCase()) || String(uuid);
}

export function isDbEnabled() {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return false;
  return Boolean(process.env.DATABASE_URL || process.env.DB_HOST);
}

let pool = null;

export function getPool() {
  if (!isDbEnabled()) return null;
  if (pool) return pool;

  const useSsl = String(process.env.DB_SSL ?? 'true').toLowerCase() !== 'false';
  const config = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: 10,
        idleTimeoutMillis: 30000,
      }
    : {
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '5432', 10),
        database: process.env.DB_NAME || 'postgres',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: 10,
        idleTimeoutMillis: 30000,
      };

  pool = new pg.Pool(config);
  pool.on('error', (err) => {
    console.error('[DB Pool Error]:', err.message);
  });
  return pool;
}

export async function query(text, params = []) {
  const activePool = getPool();
  if (!activePool) return { rows: [], rowCount: 0 };
  return activePool.query(text, params);
}

export async function checkDbHealth() {
  const activePool = getPool();
  if (!activePool) return { connected: false, mode: 'memory_test' };
  try {
    await activePool.query('SELECT 1');
    return { connected: true, mode: 'supabase_postgres', host: process.env.DB_HOST || 'DATABASE_URL' };
  } catch (err) {
    return { connected: false, mode: 'supabase_postgres_error', error: err.message };
  }
}

export function runDbWrite(label, fn) {
  if (!isDbEnabled()) return Promise.resolve();
  return Promise.resolve()
    .then(fn)
    .catch((err) => {
      console.error(`[Supabase Sync Error] (${label}):`, err.message);
    });
}
