import { verifyJwt, AUDIENCE_MAP } from './token.js';
import { dataStore } from '../common/store.js';

export class HttpError extends Error {
  constructor(status, code, message, details = null) {
    super(`${code}: ${message}`);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function extractBearerToken(req) {
  if (!req || !req.headers) return null;
  const authHeader = req.headers['authorization'] || req.headers['Authorization'] || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.substring(7).trim();
}

/**
 * Universal Authentication Guard
 * Verifies JWT token, validates user existence, and confirms account is active and not locked.
 */
export function authenticateRequest(req) {
  const token = extractBearerToken(req);
  if (!token) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Missing or malformed Authorization header with Bearer token');
  }

  const payload = verifyJwt(token);
  if (!payload || !payload.sub) {
    throw new HttpError(401, 'INVALID_TOKEN', 'Token signature or format is invalid');
  }

  const user = dataStore.findUserById(payload.sub);
  if (!user) {
    throw new HttpError(401, 'USER_NOT_FOUND', 'User session refers to an unknown account');
  }

  if (user.status !== 'ACTIVE') {
    throw new HttpError(403, 'ACCOUNT_INACTIVE', 'User account is suspended or inactive');
  }

  if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
    throw new HttpError(423, 'ACCOUNT_LOCKED', 'User account is temporarily locked due to excessive failed attempts');
  }

  req.user = {
    id: user.id,
    phone: user.phone,
    email: user.email,
    role: user.role,
    aud: payload.aud,
    agencyId: payload.agencyId || null,
    technicianId: payload.technicianId || null,
  };

  return req.user;
}

/**
 * Role & Audience Authorization Guard
 * Strictly partitions the four role spaces (Customer, Worker, Agency, Admin).
 * Accepts either request object (with req.user/headers) or resolved user object.
 */
export function authorizeRole(reqOrUser, allowedRoles = []) {
  let user = reqOrUser;
  if (reqOrUser && reqOrUser.headers) {
    user = reqOrUser.user || authenticateRequest(reqOrUser);
  }

  if (!user || !user.role) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Unauthenticated request');
  }

  const userRole = user.role;
  const expectedAudience = AUDIENCE_MAP[userRole];

  if (user.aud && user.aud !== expectedAudience) {
    throw new HttpError(403, 'AUDIENCE_MISMATCH', `Token audience '${user.aud}' is not valid for role '${userRole}'`);
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(userRole)) {
    throw new HttpError(403, 'FORBIDDEN_ROLE', `Role '${userRole}' is not authorized to access this resource`);
  }

  return user;
}
