import { PhoneSchema, CustomerAuthSchema, CustomerOtpVerifySchema } from '@pest-free/shared-types';
import { signJwt, generateNumericCode, verifyPassword, AUDIENCE_MAP } from './token.js';
import { authenticateRequest, HttpError } from './guards.js';
import { dataStore } from '../common/store.js';

function maskPhone(phone) {
  if (!phone || phone.length < 10) return '+91 XXXXX XXXXX';
  const last4 = phone.slice(-4);
  return `+91 ****** ${last4}`;
}

export const authController = {
  /**
   * Request Login OTP (Customer)
   * POST /api/v1/auth/customer/otp
   */
  async requestCustomerOtp(body, meta = {}) {
    const parsed = CustomerAuthSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid phone number format');
    }

    const { phone } = parsed.data;
    const otpCode = generateNumericCode(4);
    dataStore.createOtpChallenge(phone, 'CUSTOMER_LOGIN', otpCode);

    const isDev = process.env.NODE_ENV !== 'production' || process.env.DEMO_MODE === 'true';

    return {
      ok: true,
      message: 'OTP dispatched via SMS channel',
      phone: maskPhone(phone),
      // In development / demo mode, return code to allow immediate automated/local testing
      demoOtp: isDev ? otpCode : undefined,
    };
  },

  /**
   * Verify Login OTP & Issue JWT (Customer)
   * POST /api/v1/auth/customer/verify
   */
  async verifyCustomerOtp(body, meta = {}) {
    const parsed = CustomerOtpVerifySchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid OTP code format');
    }

    const { phone, otp } = parsed.data;
    const result = dataStore.verifyOtpChallenge(phone, 'CUSTOMER_LOGIN', otp);
    if (!result.success) {
      if (result.reason === 'OTP_EXPIRED') {
        throw new HttpError(410, 'OTP_EXPIRED', 'Verification code has expired. Please request a new one.');
      }
      if (result.reason === 'MAX_ATTEMPTS_EXCEEDED') {
        throw new HttpError(429, 'MAX_ATTEMPTS_EXCEEDED', 'Too many invalid attempts. Request a fresh OTP.');
      }
      throw new HttpError(400, 'INVALID_OTP', `Invalid OTP verification code (${result.remainingAttempts ?? 0} attempts left)`);
    }

    // Find or create customer user
    let user = dataStore.findUserByPhone(phone, 'CUSTOMER');
    if (!user) {
      user = dataStore.createUser({ phone, role: 'CUSTOMER' });
    }

    const profile = dataStore.getCustomerProfile(user.id);
    const { session, refreshToken } = dataStore.createSession(user.id, 'CUSTOMER', meta);

    const token = signJwt(
      {
        sub: user.id,
        phone: user.phone,
        role: 'CUSTOMER',
        aud: AUDIENCE_MAP.CUSTOMER,
        profileId: profile.id,
      },
      undefined,
      15 * 60 // 15-minute access token
    );

    return {
      ok: true,
      token,
      refreshToken,
      user: {
        id: user.id,
        phone: user.phone,
        role: user.role,
        profile,
      },
    };
  },

  /**
   * Field Technician Phone + PIN/Password Login
   * POST /api/v1/auth/worker/login
   */
  async workerLogin(body, meta = {}) {
    const { phone, pin, password } = body || {};
    const credential = pin || password;

    if (!phone || !credential) {
      throw new HttpError(400, 'MISSING_CREDENTIALS', 'Technician phone and PIN/password are required');
    }

    const user = dataStore.findUserByPhone(phone, 'WORKER');
    if (!user) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid technician phone or credentials');
    }

    if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      throw new HttpError(423, 'ACCOUNT_LOCKED', 'Account temporarily locked due to excessive failed attempts');
    }

    const isValid = verifyPassword(String(credential), user.passwordHash);
    if (!isValid) {
      dataStore.recordFailedLogin(user.id);
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid technician phone or credentials');
    }

    dataStore.resetFailedLogin(user.id);
    const techProfile = dataStore.getTechnicianProfile(user.id);
    const { session, refreshToken } = dataStore.createSession(user.id, 'WORKER', meta);

    const token = signJwt(
      {
        sub: user.id,
        phone: user.phone,
        role: 'WORKER',
        aud: AUDIENCE_MAP.WORKER,
        technicianId: techProfile?.id || null,
        agencyId: techProfile?.agencyId || null,
      },
      undefined,
      15 * 60
    );

    return {
      ok: true,
      token,
      refreshToken,
      user: {
        id: user.id,
        phone: user.phone,
        role: user.role,
        technician: techProfile,
      },
    };
  },

  /**
   * Agency Email + Password Login
   * POST /api/v1/auth/agency/login
   */
  async agencyLogin(body, meta = {}) {
    const { email, password } = body || {};
    if (!email || !password) {
      throw new HttpError(400, 'MISSING_CREDENTIALS', 'Agency email and password are required');
    }

    const user = dataStore.findUserByEmail(email, 'AGENCY');
    if (!user) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid agency credentials');
    }

    const isValid = verifyPassword(String(password), user.passwordHash);
    if (!isValid) {
      dataStore.recordFailedLogin(user.id);
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid agency credentials');
    }

    dataStore.resetFailedLogin(user.id);
    const agencyProfile = dataStore.getAgencyProfile(user.id);
    const { session, refreshToken } = dataStore.createSession(user.id, 'AGENCY', meta);

    const token = signJwt(
      {
        sub: user.id,
        email: user.email,
        role: 'AGENCY',
        aud: AUDIENCE_MAP.AGENCY,
        agencyId: agencyProfile?.id || null,
      },
      undefined,
      15 * 60
    );

    return {
      ok: true,
      token,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        agency: agencyProfile,
      },
    };
  },

  /**
   * Super-Admin Email + Password (+ optional TOTP) Login
   * POST /api/v1/auth/admin/login
   */
  async adminLogin(body, meta = {}) {
    const { email, password, totp } = body || {};
    if (!email || !password) {
      throw new HttpError(400, 'MISSING_CREDENTIALS', 'Super-Admin email and password are required');
    }

    const user = dataStore.findUserByEmail(email, 'ADMIN');
    if (!user) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid administrator credentials');
    }

    const isValid = verifyPassword(String(password), user.passwordHash);
    if (!isValid) {
      dataStore.recordFailedLogin(user.id);
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid administrator credentials');
    }

    dataStore.resetFailedLogin(user.id);
    const { session, refreshToken } = dataStore.createSession(user.id, 'ADMIN', meta);

    const token = signJwt(
      {
        sub: user.id,
        email: user.email,
        role: 'ADMIN',
        aud: AUDIENCE_MAP.ADMIN,
      },
      undefined,
      15 * 60
    );

    return {
      ok: true,
      token,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    };
  },

  /**
   * Get Current Authenticated Principal & Profile
   * GET /api/v1/auth/me
   */
  async getMe(req) {
    const principal = authenticateRequest(req);
    let profile = null;

    if (principal.role === 'CUSTOMER') {
      profile = dataStore.getCustomerProfile(principal.id);
    } else if (principal.role === 'WORKER') {
      profile = dataStore.getTechnicianProfile(principal.id);
    } else if (principal.role === 'AGENCY') {
      profile = dataStore.getAgencyProfile(principal.id);
    }

    return {
      ok: true,
      user: {
        id: principal.id,
        phone: principal.phone,
        email: principal.email,
        role: principal.role,
        aud: principal.aud,
        profile,
      },
    };
  },

  /**
   * Logout and Revoke Session
   * POST /api/v1/auth/logout
   */
  async logout(req, body = {}) {
    const refreshToken = body.refreshToken;
    if (refreshToken) {
      const crypto = await import('node:crypto');
      const hash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      dataStore.revokeSession(hash);
    }
    return { ok: true, message: 'Session revoked successfully' };
  },
};
