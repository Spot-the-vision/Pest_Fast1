import crypto from 'node:crypto';

export const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'easy-hicare-secure-access-jwt-secret-key-32chars-min';
export const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'easy-hicare-secure-refresh-jwt-secret-key-32chars-min';

export const AUDIENCE_MAP = {
  CUSTOMER: 'customer',
  WORKER: 'technician',
  AGENCY: 'agency',
  ADMIN: 'admin',
};

function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

/**
 * Standard RFC 7519 JSON Web Token signer in pure ESM
 */
export function signJwt(payload, secret = JWT_ACCESS_SECRET, expiresInSeconds = 900) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
    jti: crypto.randomUUID(),
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url');

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

/**
 * Standard RFC 7519 JSON Web Token verifier
 */
export function verifyJwt(token, secret = JWT_ACCESS_SECRET) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, signature] = parts;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url');

  // Constant-time signature comparison to prevent timing attacks
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null; // Expired
    }
    return payload;
  } catch (_) {
    return null;
  }
}

/**
 * Cryptographic Password Hashing with Scrypt and per-row random salt
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derivedKey}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const [, salt, expectedKey] = storedHash.split(':');
  if (!salt || !expectedKey) return false;
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(derivedKey), Buffer.from(expectedKey));
}

/**
 * Generate 4 or 6 digit numeric code
 */
export function generateNumericCode(length = 6) {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length) - 1;
  return String(crypto.randomInt(min, max + 1));
}

export function hashOtp(otp, salt) {
  return crypto
    .createHmac('sha256', salt)
    .update(String(otp))
    .digest('hex');
}

export function verifyOtpCode(otp, salt, expectedHash) {
  const computedHash = hashOtp(otp, salt);
  return crypto.timingSafeEqual(Buffer.from(computedHash), Buffer.from(expectedHash));
}

