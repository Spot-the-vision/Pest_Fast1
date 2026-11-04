import { describe, it, expect, beforeEach } from 'vitest';
import { routeRequest } from '../../../../../api/src/router.js';
import { signJwt } from '../../../../../api/src/auth/token.js';
import { dataStore } from '../../../../../api/src/common/store.js';

function createMockReq(pathname, method = 'GET', headers = {}) {
  return {
    url: `http://localhost:4000${pathname}`,
    method,
    headers: {
      host: 'localhost:4000',
      'user-agent': 'Vitest-Admin-Runner',
      ...headers,
    },
    socket: { remoteAddress: '127.0.0.1' },
  };
}

describe('Phase H: Admin Kernel, Kill Switches, Compliance & Audit Tests (BIP §12.8)', () => {
  let adminToken;
  let customerToken;
  let workerToken;
  let agencyToken;

  beforeEach(() => {
    adminToken = signJwt({
      sub: 'usr-admin-001',
      role: 'ADMIN',
      aud: 'admin',
      email: 'admin@pestfree.internal',
    });
    customerToken = signJwt({
      sub: 'usr-cust-001',
      role: 'CUSTOMER',
      aud: 'customer',
      phone: '+919876543210',
    });
    workerToken = signJwt({
      sub: 'usr-tech-001',
      role: 'WORKER',
      aud: 'technician',
      technicianId: 'usr-tech-001',
    });
    agencyToken = signJwt({
      sub: 'usr-agency-001',
      role: 'AGENCY',
      aud: 'agency',
    });

    // Ensure baseline toggles
    dataStore.updateSystemConfig('maintenance_mode', false, 'Reset for test', 'usr-admin-001');
    dataStore.updateSystemConfig('geo_lock_enabled', true, 'Reset for test', 'usr-admin-001');
  });

  it('1. GET /config/public returns public system flags without authentication', async () => {
    const req = createMockReq('/api/v1/config/public', 'GET');
    const res = await routeRequest(req);
    expect(res.success).toBe(true);
    expect(res.flags).toBeDefined();
    expect(res.maintenanceMode).toBe(false);
  });

  it('2. PATCH /admin/config rejects non-admin users with 403 FORBIDDEN_ROLE', async () => {
    const req = createMockReq('/api/v1/admin/config', 'PATCH', {
      authorization: `Bearer ${customerToken}`,
    });

    await expect(routeRequest(req, { key: 'maintenance_mode', value: true })).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN_ROLE',
    });
  });

  it('3. Admin can toggle maintenance_mode kill switch and record CONFIG_CHANGED audit log', async () => {
    const patchReq = createMockReq('/api/v1/admin/config', 'PATCH', {
      authorization: `Bearer ${adminToken}`,
    });

    const updateRes = await routeRequest(patchReq, {
      key: 'maintenance_mode',
      value: true,
      description: 'Emergency platform maintenance drill',
    });

    expect(updateRes.success).toBe(true);
    expect(updateRes.updated.value).toBe(true);

    // Verify audit log
    const auditRes = dataStore.getAuditLogs({ action: 'CONFIG_CHANGED' });
    expect(auditRes.logs.length).toBeGreaterThan(0);
    expect(auditRes.logs[0].targetId).toBe('maintenance_mode');
    expect(auditRes.logs[0].actorRole).toBe('ADMIN');
  });

  it('4. When maintenance_mode is active, POST /bookings rejects with 503 MAINTENANCE_MODE_ACTIVE', async () => {
    // Seed an existing booking for tracking check
    const existingBooking = dataStore.createBooking({
      customerId: 'usr-cust-001',
      status: 'ON_THE_WAY',
    });

    dataStore.updateSystemConfig('maintenance_mode', true, 'Active outage', 'usr-admin-001');

    const bookingReq = createMockReq('/api/v1/bookings', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });

    const payload = {
      pestTypes: ['cockroaches'],
      propertySize: '2bhk',
      treatmentPlan: 'standard',
      dispatchMode: 'standard',
      scheduledDate: '2026-11-20',
      slotTime: '10:00 AM - 12:00 PM',
      customerName: 'Aarav Sharma',
      customerPhone: '+919840211982',
      address: '42 Orchid Villa, Indiranagar, Bangalore',
    };

    await expect(routeRequest(bookingReq, payload)).rejects.toMatchObject({
      status: 503,
      code: 'MAINTENANCE_MODE_ACTIVE',
    });

    // Tracking is still allowed during maintenance
    const trackingReq = createMockReq(`/api/v1/tracking/${existingBooking.id}`, 'GET', {
      authorization: `Bearer ${customerToken}`,
    });
    const trackRes = await routeRequest(trackingReq);
    expect(trackRes.ok).toBe(true);
  });

  it('5. Disabling maintenance_mode re-enables normal booking creation', async () => {
    dataStore.updateSystemConfig('maintenance_mode', false, 'Back online', 'usr-admin-001');

    const bookingReq = createMockReq('/api/v1/bookings', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });

    const payload = {
      pestTypes: ['cockroaches'],
      propertySize: '2bhk',
      treatmentPlan: 'standard',
      dispatchMode: 'standard',
      scheduledDate: '2026-11-20',
      slotTime: '10:00 AM - 12:00 PM',
      customerName: 'Aarav Sharma',
      customerPhone: '+919840211982',
      address: '42 Orchid Villa, Indiranagar, Bangalore',
    };

    const res = await routeRequest(bookingReq, payload);
    expect(res.ok).toBe(true);
    expect(res.booking.id).toBeDefined();
  });

  it('6. Kill switch geo_lock_enabled allows technician arrival beyond 500m with GEOFENCE_BYPASSED audit log', async () => {
    const b = dataStore.createBooking({
      customerId: 'usr-cust-001',
      agencyId: 'agency-hub-8821',
      technicianId: 'usr-tech-001',
      status: 'ON_THE_WAY',
      serviceCoordinates: { lat: 12.9250, lng: 77.5938 },
      customerPhone: '+919840211982',
    });
    dataStore.releaseContact(b.id, { actorId: 'agency-hub-8821', actorRole: 'AGENCY' });

    const arriveReq = createMockReq(`/api/v1/worker/jobs/${b.id}/arrive`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });

    const farCoords = { workerCoordinates: { lat: 12.9999, lng: 77.6999 } };

    // With geo_lock_enabled = true (default), should fail 422
    await expect(routeRequest(arriveReq, farCoords)).rejects.toMatchObject({
      status: 422,
      code: 'GEOFENCE_FAILED',
    });

    // Now turn off geo_lock_enabled
    dataStore.updateSystemConfig('geo_lock_enabled', false, 'Bypass for network issues', 'usr-admin-001');

    // Should now succeed!
    const successRes = await routeRequest(arriveReq, farCoords);
    expect(successRes.ok).toBe(true);
    expect(successRes.job.status).toBe('ARRIVED');

    // Verify GEOFENCE_BYPASSED audit log was recorded
    const bypassLog = dataStore.getAuditLogs({ action: 'GEOFENCE_BYPASSED' });
    expect(bypassLog.logs.length).toBeGreaterThan(0);
    expect(bypassLog.logs[0].targetId).toBe(b.id);
  });

  it('7. POST /admin/pii/reveal requires valid TOTP step-up code', async () => {
    const req = createMockReq('/api/v1/admin/pii/reveal', 'POST', {
      authorization: `Bearer ${adminToken}`,
    });

    const badPayload = {
      targetUserId: 'usr-cust-001',
      reason: 'Auditing fraud report #812',
      stepUpCode: '000000',
    };

    await expect(routeRequest(req, badPayload)).rejects.toMatchObject({
      status: 401,
      code: 'STEP_UP_FAILED',
    });
  });

  it('8. POST /admin/pii/reveal with valid TOTP returns 5-min token, unmasks PII, and logs PII_REVEALED', async () => {
    const req = createMockReq('/api/v1/admin/pii/reveal', 'POST', {
      authorization: `Bearer ${adminToken}`,
    });

    const validPayload = {
      targetUserId: 'usr-cust-001',
      reason: 'Court order compliance verification',
      stepUpCode: '123456',
    };

    const res = await routeRequest(req, validPayload);
    expect(res.success).toBe(true);
    expect(res.token).toMatch(/^pii_tok_/);
    expect(res.expiresAt).toBeDefined();
    expect(res.decryptedPii.realPhone).toBe('+919876543210');
    expect(res.decryptedPii.fullName).toBe('Aarav Sharma');

    // Verify token validity
    const verified = dataStore.verifyPiiRevealToken(res.token);
    expect(verified).not.toBeNull();
    expect(verified.targetUserId).toBe('usr-cust-001');

    // Verify PII_REVEALED audit log
    const auditRes = dataStore.getAuditLogs({ action: 'PII_REVEALED' });
    expect(auditRes.logs.length).toBeGreaterThan(0);
    expect(auditRes.logs[0].targetId).toBe('usr-cust-001');
    expect(auditRes.logs[0].details.reason).toBe('Court order compliance verification');
  });

  it('9. Customer can create a dispute and retrieve it', async () => {
    const b = dataStore.createBooking({
      customerId: 'usr-cust-001',
      status: 'COMPLETED',
    });

    const createReq = createMockReq('/api/v1/disputes', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });

    const res = await routeRequest(createReq, {
      bookingId: b.id,
      reason: 'Termite infestation returned after only 3 days',
    });

    expect(res.success).toBe(true);
    expect(res.dispute.id).toBeDefined();
    expect(res.dispute.status).toBe('OPEN');

    const getReq = createMockReq(`/api/v1/disputes/${res.dispute.id}`, 'GET', {
      authorization: `Bearer ${customerToken}`,
    });
    const getRes = await routeRequest(getReq);
    expect(getRes.success).toBe(true);
    expect(getRes.dispute.reason).toContain('Termite infestation returned');
  });

  it('10. Admin can resolve dispute with RETREAT or REFUND', async () => {
    const b = dataStore.createBooking({
      customerId: 'usr-cust-001',
      status: 'COMPLETED',
    });
    const dispute = dataStore.createDispute({
      bookingId: b.id,
      customerId: 'usr-cust-001',
      reason: 'Chemical odor persisted, requesting full retreat',
    });

    const resolveReq = createMockReq(`/api/v1/admin/disputes/${dispute.id}/resolve`, 'POST', {
      authorization: `Bearer ${adminToken}`,
    });

    const res = await routeRequest(resolveReq, {
      resolutionType: 'RETREAT',
      notes: 'Scheduled complimentary re-treatment with alternate odor-free formulation',
    });

    expect(res.success).toBe(true);
    expect(res.dispute.status).toBe('RESOLVED');
    expect(res.dispute.resolutionType).toBe('RETREAT');

    const auditRes = dataStore.getAuditLogs({ action: 'DISPUTE_RESOLVED' });
    expect(auditRes.logs.length).toBeGreaterThan(0);
    expect(auditRes.logs[0].targetId).toBe(dispute.id);
  });

  it('11. Admin can query audit logs and export CSV audit trail', async () => {
    const listReq = createMockReq('/api/v1/admin/audit-logs?limit=10', 'GET', {
      authorization: `Bearer ${adminToken}`,
    });

    const listRes = await routeRequest(listReq);
    expect(listRes.success).toBe(true);
    expect(Array.isArray(listRes.logs)).toBe(true);
    expect(listRes.total).toBeGreaterThan(0);

    const exportReq = createMockReq('/api/v1/admin/audit-logs/export', 'GET', {
      authorization: `Bearer ${adminToken}`,
    });

    const exportRes = await routeRequest(exportReq);
    expect(exportRes.success).toBe(true);
    expect(exportRes.csv).toContain('id,createdAt,actorRole,actorId,action');
  });

  it('12. Admin can retrieve platform telemetry overview and KPIs', async () => {
    const req = createMockReq('/api/v1/admin/telemetry/overview', 'GET', {
      authorization: `Bearer ${adminToken}`,
    });

    const res = await routeRequest(req);
    expect(res.success).toBe(true);
    expect(res.overview.activeTechnicians).toBeDefined();
    expect(res.overview.maintenanceMode).toBeDefined();
    expect(res.overview.deadLetterQueueCount).toBeDefined();
  });
});
