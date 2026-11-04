import { describe, it, expect, beforeEach } from 'vitest';
import { routeRequest } from '../../../../../api/src/router.js';
import { signJwt } from '../../../../../api/src/auth/token.js';
import { dataStore } from '../../../../../api/src/common/store.js';
import { jobsService } from '../../../../../api/src/common/jobs.service.js';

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

describe('Phase G — Realtime, Telemetry, and Jobs Test Suite', () => {
  let customerToken;
  let otherCustomerToken;
  let workerToken;
  let otherWorkerToken;
  let agencyToken;
  let adminToken;

  let testBooking;

  beforeEach(() => {
    customerToken = signJwt({
      sub: 'usr-cust-001',
      role: 'CUSTOMER',
      aud: 'customer',
      phone: '+919876543210',
    });
    otherCustomerToken = signJwt({
      sub: 'usr-cust-002',
      role: 'CUSTOMER',
      aud: 'customer',
      phone: '+919876543299',
    });
    workerToken = signJwt({
      sub: 'usr-tech-001',
      role: 'WORKER',
      aud: 'technician',
      technicianId: 'usr-tech-001',
    });
    otherWorkerToken = signJwt({
      sub: 'usr-tech-002',
      role: 'WORKER',
      aud: 'technician',
      technicianId: 'usr-tech-002',
    });
    agencyToken = signJwt({
      sub: 'usr-agency-001',
      role: 'AGENCY',
      aud: 'agency',
      agencyId: 'agency-hub-8821',
    });
    adminToken = signJwt({
      sub: 'usr-admin-001',
      role: 'ADMIN',
      aud: 'admin',
    });

    testBooking = dataStore.createBooking({
      customerId: 'usr-cust-001',
      agencyId: 'agency-hub-8821',
      planCode: 'barrier',
      propertySizeCode: '2bhk',
      dispatchMode: 'standard',
      servicePincode: '560011',
      serviceCoordinates: { lat: 12.925, lng: 77.5938 },
      scheduledSlotStart: '2026-11-05T09:00:00.000Z',
      scheduledSlotEnd: '2026-11-05T11:00:00.000Z',
      customer: {
        name: 'Aarav Sharma',
        phone: '+919876543210',
        address: 'Flat 402, Palm Grove Residency, 11th Main, Jayanagar',
      },
      items: [
        {
          serviceKey: 'cockroaches',
          name: 'Cockroach Control',
          basePricePaise: 79900,
          quantity: 1,
        },
      ],
      subtotalAmountPaise: 79900,
      bundleDiscountAmountPaise: 0,
      offerDiscountAmountPaise: 0,
      gstAmountPaise: 14382,
      totalAmountPaise: 94282,
    });

    dataStore.assignTechnician(testBooking.id, 'usr-tech-001');
  });

  it('G-1: customer and assigned worker can authorize and join booking tracking room', async () => {
    // 1. Customer joins their own booking room
    const custReq = createMockReq('/api/v1/realtime/join', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });
    const custRes = await routeRequest(custReq, {
      namespace: '/tracking',
      room: `booking:${testBooking.id}`,
    });
    expect(custRes.ok).toBe(true);
    expect(custRes.joined).toBe(true);

    // 2. Assigned technician joins
    const techReq = createMockReq('/api/v1/realtime/join', 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const techRes = await routeRequest(techReq, {
      namespace: '/tracking',
      room: `booking:${testBooking.id}`,
    });
    expect(techRes.ok).toBe(true);
    expect(techRes.joined).toBe(true);
  });

  it('G-2: Invariant: a worker cannot subscribe to another booking room (BIP §12.7 task 7)', async () => {
    const req = createMockReq('/api/v1/realtime/join', 'POST', {
      authorization: `Bearer ${otherWorkerToken}`,
    });
    await expect(
      routeRequest(req, {
        namespace: '/tracking',
        room: `booking:${testBooking.id}`,
      })
    ).rejects.toThrow(/FORBIDDEN_ROOM/);
  });

  it('G-3: unassigned customer cannot subscribe to another customer tracking room', async () => {
    const req = createMockReq('/api/v1/realtime/join', 'POST', {
      authorization: `Bearer ${otherCustomerToken}`,
    });
    await expect(
      routeRequest(req, {
        namespace: '/tracking',
        room: `booking:${testBooking.id}`,
      })
    ).rejects.toThrow(/FORBIDDEN_ROOM/);
  });

  it('G-4: non-admin cannot subscribe to /admin namespace', async () => {
    const req = createMockReq('/api/v1/realtime/join', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });
    await expect(
      routeRequest(req, {
        namespace: '/admin',
        room: 'admin:ops',
      })
    ).rejects.toThrow(/FORBIDDEN_ROOM/);
  });

  it('G-5: ingests worker GPS telemetry and calculates dynamic ETA at 22 km/h with 60s floor', async () => {
    const req = createMockReq('/api/v1/worker/telemetry', 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const res = await routeRequest(req, {
      bookingId: testBooking.id,
      lat: 12.935, // ~1.5 km away
      lng: 77.605,
      heading: 180,
      speedKmh: 24,
      batteryPercent: 88,
    });

    expect(res.ok).toBe(true);
    expect(res.stored).toBe(true);
    expect(res.throttled).toBe(false);
    expect(res.etaSeconds).toBeGreaterThanOrEqual(60);
    expect(res.distanceMeters).toBeGreaterThan(0);

    // Verify stored in telemetry store
    const latest = dataStore.getLatestTelemetry('usr-tech-001');
    expect(latest).toBeDefined();
    expect(latest.latitude).toBe(12.935);
  });

  it('G-6: throttles consecutive telemetry pings arriving < 1 second apart from the same worker', async () => {
    const req1 = createMockReq('/api/v1/worker/telemetry', 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const res1 = await routeRequest(req1, {
      bookingId: testBooking.id,
      lat: 12.930,
      lng: 77.600,
    });

    // Immediate second ping without waiting
    const req2 = createMockReq('/api/v1/worker/telemetry', 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const res2 = await routeRequest(req2, {
      bookingId: testBooking.id,
      lat: 12.931,
      lng: 77.601,
    });

    expect(res2.ok).toBe(true);
    expect(res2.throttled).toBe(true);
    expect(res2.reason).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('G-7: queries live radar tracking coordinates and ETA', async () => {
    const req = createMockReq(`/api/v1/tracking/${testBooking.id}`, 'GET', {
      authorization: `Bearer ${customerToken}`,
    });
    const res = await routeRequest(req);

    expect(res.ok).toBe(true);
    expect(res.bookingId).toBe(testBooking.id);
    expect(res.workerAssigned).toBe(true);
    expect(res.etaSeconds).toBeGreaterThan(0);
  });

  it('G-8: worker triggers emergency SOS alert broadcast to dispatch and admin', async () => {
    const req = createMockReq('/api/v1/worker/emergency', 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const res = await routeRequest(req, {
      emergencyType: 'CHEMICAL_SPILL',
      location: { lat: 12.925, lng: 77.593 },
      notes: 'Chemical seal breach during applicator refill',
    });

    expect(res.ok).toBe(true);
    expect(res.alert.emergencyType).toBe('CHEMICAL_SPILL');
    expect(res.alert.alertId).toMatch(/^emg-/);
  });

  it('G-9: notification outbox prevents duplicate sending via dedupe_key', async () => {
    const notif1 = await jobsService.dispatchNotification({
      recipientId: 'usr-cust-001',
      channel: 'SMS',
      destination: '+919876543210',
      templateKey: 'BOOKING_CONFIRMED',
      payload: { ref: 'EHC-2026-00001' },
      dedupeKey: `notif-confirm-${testBooking.id}`,
    });

    expect(notif1.sent).toBe(true);
    expect(notif1.duplicate).toBe(false);

    // Immediate duplicate attempt
    const notif2 = await jobsService.dispatchNotification({
      recipientId: 'usr-cust-001',
      channel: 'SMS',
      destination: '+919876543210',
      templateKey: 'BOOKING_CONFIRMED',
      payload: { ref: 'EHC-2026-00001' },
      dedupeKey: `notif-confirm-${testBooking.id}`,
    });

    expect(notif2.duplicate).toBe(true);
    expect(notif2.sent).toBe(false);
  });

  it('G-10: routes failing background jobs to Dead-Letter Queue (DLQ) after 5 attempts', async () => {
    const enqueueReq = createMockReq('/api/v1/admin/jobs/enqueue', 'POST', {
      authorization: `Bearer ${adminToken}`,
    });
    const enqueueRes = await routeRequest(enqueueReq, {
      queueName: 'notifications',
      jobName: 'notifications.send',
      payload: { destination: 'invalid-dest' },
      maxAttempts: 5,
    });

    const jobId = enqueueRes.job.id;

    // Simulate 5 consecutive failures
    for (let i = 0; i < 5; i++) {
      const runReq = createMockReq('/api/v1/admin/jobs/run', 'POST', {
        authorization: `Bearer ${adminToken}`,
      });
      await routeRequest(runReq, { jobId, forceFail: true });
    }

    // Inspect queues and verify DLQ
    const queueReq = createMockReq('/api/v1/admin/queues', 'GET', {
      authorization: `Bearer ${adminToken}`,
    });
    const queueRes = await routeRequest(queueReq);

    expect(queueRes.ok).toBe(true);
    expect(queueRes.queues.deadLetter).toBeGreaterThan(0);
    const dlqItem = queueRes.queues.dlqItems.find(j => j.id === jobId);
    expect(dlqItem).toBeDefined();
    expect(dlqItem.status).toBe('DEAD_LETTER');
    expect(dlqItem.attempts).toBe(5);
  });

  it('G-11: executes telemetry retention cleanup purging telemetry older than 30 days', async () => {
    // Seed 1 fresh and 1 old telemetry
    dataStore.recordTelemetry('usr-tech-001', {
      lat: 12.92,
      lng: 77.59,
      recordedAt: new Date().toISOString(),
    });
    dataStore.recordTelemetry('usr-tech-001', {
      lat: 12.90,
      lng: 77.58,
      recordedAt: new Date(Date.now() - 40 * 86400000).toISOString(), // 40 days old
    });

    const cleanRes = dataStore.cleanStaleTelemetry(30);
    expect(cleanRes.cleanedCount).toBeGreaterThanOrEqual(1);
  });
});
