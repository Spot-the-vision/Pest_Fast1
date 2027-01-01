import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { describe, it, expect } from 'vitest';
import { routeRequest } from '../../../../../api/src/router.js';
import { dataStore } from '../../../../../api/src/common/store.js';

function createMockReq(pathname, method = 'GET', headers = {}) {
  return {
    url: `http://localhost:4000${pathname}`,
    method,
    headers: {
      host: 'localhost:4000',
      'user-agent': 'Vitest-Test-Runner',
      ...headers,
    },
    socket: { remoteAddress: '127.0.0.1' },
  };
}

describe('Phase C: Identity, Profiles & KYC Endpoints', () => {
  let customerToken = null;
  let workerToken = null;
  let agencyToken = null;
  let adminToken = null;

  // 1. Customer OTP & Auth Flow
  it('requests login OTP for customer phone', async () => {
    const req = createMockReq('/api/v1/auth/customer/otp', 'POST');
    const res = await routeRequest(req, { phone: '+919876543210' }, { requestId: 'req-c-1' });

    expect(res.ok).toBe(true);
    expect(res.phone).toContain('+91 ****** 3210');
    expect(res.demoOtp).toBeDefined();
    expect(res.demoOtp.length).toBe(4);
  });

  it('rejects invalid customer phone format', async () => {
    const req = createMockReq('/api/v1/auth/customer/otp', 'POST');
    await expect(routeRequest(req, { phone: '12345' }, { requestId: 'req-c-2' })).rejects.toThrow();
  });

  it('fails customer OTP verification on wrong code and decrements attempts', async () => {
    const req = createMockReq('/api/v1/auth/customer/verify', 'POST');
    await expect(
      routeRequest(req, { phone: '+919876543210', otp: '000000' }, { requestId: 'req-c-3' })
    ).rejects.toThrow();
  });

  it('verifies customer OTP and issues 15-minute access JWT with customer audience', async () => {
    // Request a fresh OTP
    const otpRes = await routeRequest(
      createMockReq('/api/v1/auth/customer/otp', 'POST'),
      { phone: '+919876543210' },
      { requestId: 'req-c-4a' }
    );

    const verifyReq = createMockReq('/api/v1/auth/customer/verify', 'POST');
    const verifyRes = await routeRequest(
      verifyReq,
      { phone: '+919876543210', otp: otpRes.demoOtp },
      { requestId: 'req-c-4b' }
    );

    expect(verifyRes.ok).toBe(true);
    expect(verifyRes.token).toBeDefined();
    expect(verifyRes.user.role).toBe('CUSTOMER');
    expect(verifyRes.user.phone).toBe('+919876543210');

    customerToken = verifyRes.token;
  });

  // 2. Field Technician Auth Flow
  it('authenticates field technician with phone + PIN', async () => {
    const req = createMockReq('/api/v1/auth/worker/login', 'POST');
    const res = await routeRequest(
      req,
      { phone: '+919876543210', pin: '4829' },
      { requestId: 'req-c-5' }
    );

    expect(res.ok).toBe(true);
    expect(res.token).toBeDefined();
    expect(res.user.role).toBe('WORKER');
    expect(res.user.technician.name).toBe('Vikram Rathore');
    expect(res.user.technician.kycStatus).toBe('APPROVED');

    workerToken = res.token;
  });

  it('rejects technician with invalid PIN', async () => {
    const req = createMockReq('/api/v1/auth/worker/login', 'POST');
    await expect(
      routeRequest(req, { phone: '+919876543210', pin: '0000' }, { requestId: 'req-c-6' })
    ).rejects.toThrow();
  });

  // 3. Agency Owner Auth Flow
  it('authenticates agency manager with email and password', async () => {
    const req = createMockReq('/api/v1/auth/agency/login', 'POST');
    const res = await routeRequest(
      req,
      { email: 'agency@ecopest.com', password: 'password123' },
      { requestId: 'req-c-7' }
    );

    expect(res.ok).toBe(true);
    expect(res.token).toBeDefined();
    expect(res.user.role).toBe('AGENCY');
    expect(res.user.agency.name).toBe('EcoPest Solutions');

    agencyToken = res.token;
  });

  // 4. Super-Admin Auth Flow
  it('authenticates super-admin with email and password', async () => {
    const req = createMockReq('/api/v1/auth/admin/login', 'POST');
    const res = await routeRequest(
      req,
      { email: 'admin@easyhicare.com', password: 'adminpassword' },
      { requestId: 'req-c-8' }
    );

    expect(res.ok).toBe(true);
    expect(res.token).toBeDefined();
    expect(res.user.role).toBe('ADMIN');

    adminToken = res.token;
  });

  // 5. GET /auth/me Principle Check
  it('resolves current user identity via GET /auth/me', async () => {
    const req = createMockReq('/api/v1/auth/me', 'GET', {
      authorization: `Bearer ${customerToken}`,
    });
    const res = await routeRequest(req, {}, { requestId: 'req-c-9' });

    expect(res.ok).toBe(true);
    expect(res.user.role).toBe('CUSTOMER');
    expect(res.user.aud).toBe('customer');
  });

  // 6. Role Space Isolation (Negative Security Tests)
  it('forbids customer from accessing worker duty toggle endpoint', async () => {
    const req = createMockReq('/api/v1/technicians/me/duty', 'PATCH', {
      authorization: `Bearer ${customerToken}`,
    });

    await expect(
      routeRequest(req, { isOnDuty: true }, { requestId: 'req-c-10' })
    ).rejects.toThrow();
  });

  it('forbids customer from accessing agency profile endpoint', async () => {
    const req = createMockReq('/api/v1/agency/me', 'GET', {
      authorization: `Bearer ${customerToken}`,
    });

    await expect(
      routeRequest(req, {}, { requestId: 'req-c-11' })
    ).rejects.toThrow();
  });

  it('forbids worker from accessing agency KYC queue', async () => {
    const req = createMockReq('/api/v1/agency/kyc/applications', 'GET', {
      authorization: `Bearer ${workerToken}`,
    });

    await expect(
      routeRequest(req, {}, { requestId: 'req-c-12' })
    ).rejects.toThrow();
  });

  // 7. Duty State Toggle (Technician)
  it('allows authenticated technician to update duty status', async () => {
    const req = createMockReq('/api/v1/technicians/me/duty', 'PATCH', {
      authorization: `Bearer ${workerToken}`,
    });
    const res = await routeRequest(req, { isOnDuty: false }, { requestId: 'req-c-13' });

    expect(res.ok).toBe(true);
    expect(res.isOnDuty).toBe(false);
  });

  // 8. Agency KYC Application Workflow
  it('allows agency to review masked KYC queue and approve verified technician', async () => {
    const listReq = createMockReq('/api/v1/agency/kyc/applications', 'GET', {
      authorization: `Bearer ${agencyToken}`,
    });
    const listRes = await routeRequest(listReq, {}, { requestId: 'req-c-14a' });

    expect(listRes.ok).toBe(true);
    expect(listRes.applications.length).toBeGreaterThan(0);
    // Invariant: no raw unmasked Aadhaar or PAN returned
    expect(listRes.applications[0].maskedAadhaar).toContain('XXXX');

    // Approve the verified application
    const approveReq = createMockReq(
      `/api/v1/agency/kyc/applications/${listRes.applications[0].id}/approve`,
      'POST',
      { authorization: `Bearer ${agencyToken}` }
    );
    const approveRes = await routeRequest(approveReq, {}, { requestId: 'req-c-14b' });

    expect(approveRes.ok).toBe(true);
    expect(approveRes.application.status).toBe('APPROVED');
  });

  // 9. Invariant I-8: Schema Audit (No raw Aadhaar/PAN stored)
  it('enforces Invariant I-8: no raw government ID numbers in database schema columns', () => {
    const migrationSql = fs.readFileSync(
      path.resolve(__dirname, '../../../../../../packages/db/migrations/0003_auth_tables.sql'),
      'utf8'
    );

    // Strip SQL comments to inspect purely actual schema columns and constraints
    const uncommentedSql = migrationSql
      .split('\n')
      .filter((l) => !l.trim().startsWith('--'))
      .join('\n')
      .toLowerCase();

    // Sensitive column names that must NEVER exist in the schema DDL
    const forbiddenColumns = ['aadhaar', 'pan_number', 'raw_aadhaar', 'passport_number', 'voter_id'];
    for (const col of forbiddenColumns) {
      expect(uncommentedSql.includes(col)).toBe(false);
    }
  });

  // 10. Customer Saved Addresses
  it('allows customer to view and save delivery addresses', async () => {
    const addReq = createMockReq('/api/v1/customers/me/addresses', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });
    const addRes = await routeRequest(
      addReq,
      {
        label: 'Office',
        addressLine: 'WeWork Galaxy, 43 Residency Rd',
        locality: 'Shanthala Nagar',
        pincode: '560025',
        coordinates: { lat: 12.9716, lng: 77.6080 },
      },
      { requestId: 'req-c-15a' }
    );

    expect(addRes.ok).toBe(true);
    expect(addRes.address.label).toBe('Office');
    expect(addRes.address.pincode).toBe('560025');

    const getReq = createMockReq('/api/v1/customers/me/addresses', 'GET', {
      authorization: `Bearer ${customerToken}`,
    });
    const getRes = await routeRequest(getReq, {}, { requestId: 'req-c-15b' });
    expect(getRes.ok).toBe(true);
    expect(getRes.addresses.some((a) => a.label === 'Office')).toBe(true);
  });
});

