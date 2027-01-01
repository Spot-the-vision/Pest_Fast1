import { describe, it, expect, beforeAll } from 'vitest';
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

describe('Phase D: Catalog, Pricing, and Booking Lifecycle', () => {
  let customerToken = null;
  let agencyToken = null;
  let createdBooking = null;

  beforeAll(async () => {
    // 1. Authenticate Customer
    const custReq = createMockReq('/api/v1/auth/customer/verify', 'POST');
    // Seed OTP
    dataStore.createOtpChallenge('+919840211982', 'CUSTOMER_LOGIN', '4444');
    const custAuth = await routeRequest(custReq, { phone: '+919840211982', otp: '4444' });
    customerToken = custAuth.token || custAuth.accessToken;

    // 2. Authenticate Agency Manager
    const agencyReq = createMockReq('/api/v1/auth/agency/login', 'POST');
    const agencyAuth = await routeRequest(agencyReq, { email: 'agency@ecopest.com', password: 'password123' });
    agencyToken = agencyAuth.token || agencyAuth.accessToken;
  });

  // 1. Catalog & Plans
  it('retrieves active public catalog services and treatment plans', async () => {
    const sReq = createMockReq('/api/v1/catalog/services', 'GET');
    const sRes = await routeRequest(sReq);
    expect(sRes.ok).toBe(true);
    expect(sRes.services.length).toBeGreaterThanOrEqual(6);
    expect(sRes.services.some((s) => s.serviceKey === 'cockroaches')).toBe(true);

    const pReq = createMockReq('/api/v1/catalog/plans', 'GET');
    const pRes = await routeRequest(pReq);
    expect(pRes.ok).toBe(true);
    expect(pRes.plans.length).toBe(3);
  });

  // 2. Server-Authoritative Pricing & Booking Creation
  it('creates booking with server-authoritative pricing in integer paise', async () => {
    const bookReq = createMockReq('/api/v1/bookings', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });

    const bookPayload = {
      pestTypes: ['cockroaches'],
      propertySize: '2bhk',
      treatmentPlan: 'standard',
      dispatchMode: 'standard',
      scheduledDate: '2026-11-10',
      slotTime: '10:00 AM - 12:00 PM',
      customerName: 'Aarav Sharma',
      customerPhone: '+919840211982',
      address: 'Flat 402, Palm Grove Residency, 11th Main, Jayanagar 4th Block, Bengaluru',
      coordinates: { lat: 12.9250, lng: 77.5938 },
    };

    const res = await routeRequest(bookReq, bookPayload, { requestId: 'req-d-01' });
    expect(res.ok).toBe(true);
    expect(res.booking).toBeDefined();
    expect(res.booking.bookingReference).toMatch(/^EHC-\d{4}-\d{5}$/);
    expect(res.booking.status).toBe('BOOKING_PLACED');
    expect(res.booking.totalAmountPaise).toBeGreaterThan(0);
    // Verified paise is an integer
    expect(Number.isInteger(res.booking.totalAmountPaise)).toBe(true);
    expect(Number.isInteger(res.booking.subtotalPaise)).toBe(true);

    createdBooking = res.booking;
  });

  // 3. Price Tampering Rejection
  it('rejects booking creation if client price differs by more than ₹1 (PRICE_TAMPER_ATTEMPT)', async () => {
    const bookReq = createMockReq('/api/v1/bookings', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });

    const tamperedPayload = {
      pestTypes: ['cockroaches'],
      propertySize: '2bhk',
      treatmentPlan: 'standard',
      dispatchMode: 'standard',
      scheduledDate: '2026-11-10',
      slotTime: '10:00 AM - 12:00 PM',
      customerName: 'Aarav Sharma',
      customerPhone: '+919840211982',
      address: 'Flat 402, Palm Grove Residency, 11th Main, Jayanagar 4th Block, Bengaluru',
      expectedTotalRupees: 10, // Attempting to pay ₹10 instead of server calculated ~₹849
    };

    await expect(
      routeRequest(bookReq, tamperedPayload, { requestId: 'req-d-02' })
    ).rejects.toThrow(/PRICE_TAMPER_ATTEMPT/);
  });

  // 4. Idempotency Replay
  it('returns cached response on idempotent replay with same key, and conflicts on differing payload', async () => {
    const idempotencyKey = 'idem-key-test-999';

    const payload1 = {
      pestTypes: ['ants'],
      propertySize: '1bhk',
      treatmentPlan: 'standard',
      dispatchMode: 'standard',
      scheduledDate: '2026-11-12',
      slotTime: '02:00 PM - 04:00 PM',
      customerName: 'Aarav Sharma',
      customerPhone: '+919840211982',
      address: 'Flat 402, Palm Grove Residency, Jayanagar',
    };

    const req1 = createMockReq('/api/v1/bookings', 'POST', {
      'idempotency-key': idempotencyKey,
      authorization: `Bearer ${customerToken}`,
    });

    const res1 = await routeRequest(req1, payload1, { requestId: 'req-d-03a' });
    expect(res1.ok).toBe(true);

    // Replay with exact same key and payload -> returns exact same booking
    const req2 = createMockReq('/api/v1/bookings', 'POST', {
      'idempotency-key': idempotencyKey,
      authorization: `Bearer ${customerToken}`,
    });

    const res2 = await routeRequest(req2, payload1, { requestId: 'req-d-03b' });
    expect(res2.ok).toBe(true);
    expect(res2.booking.id).toBe(res1.booking.id);
    expect(res2.booking.bookingReference).toBe(res1.booking.bookingReference);

    // Replay with same key but DIFFERENT payload -> 409 IDEMPOTENCY_CONFLICT
    const payloadDiffering = { ...payload1, propertySize: '3bhk' };
    const req3 = createMockReq('/api/v1/bookings', 'POST', {
      'idempotency-key': idempotencyKey,
      authorization: `Bearer ${customerToken}`,
    });

    await expect(
      routeRequest(req3, payloadDiffering, { requestId: 'req-d-03c' })
    ).rejects.toThrow(/IDEMPOTENCY_CONFLICT/);
  });

  // 5. Agency Bookings Queue
  it('allows agency to view incoming booking queue', async () => {
    const queueReq = createMockReq('/api/v1/agency/bookings', 'GET', {
      authorization: `Bearer ${agencyToken}`,
    });

    const queueRes = await routeRequest(queueReq, {}, { requestId: 'req-d-04' });
    expect(queueRes.ok).toBe(true);
    expect(Array.isArray(queueRes.bookings)).toBe(true);
    expect(queueRes.bookings.some((b) => b.id === createdBooking.id)).toBe(true);
  });

  // 6. Manual Agency Approve & Technician Assignment
  it('allows agency to approve booking and assign technician', async () => {
    const approveReq = createMockReq(
      `/api/v1/agency/bookings/${createdBooking.id}/approve`,
      'POST',
      { authorization: `Bearer ${agencyToken}` }
    );

    const approveRes = await routeRequest(
      approveReq,
      { workerId: 'tech-wrk-101' },
      { requestId: 'req-d-05' }
    );

    expect(approveRes.ok).toBe(true);
    expect(approveRes.booking.status).toBe('AGENCY_APPROVED');
    expect(approveRes.booking.technicianId).toBe('tech-wrk-101');
  });

  // 7. Audit Timeline & Events
  it('records booking event transitions in audit timeline', async () => {
    const timelineReq = createMockReq(`/api/v1/bookings/${createdBooking.id}/timeline`, 'GET');
    const timelineRes = await routeRequest(timelineReq, {}, { requestId: 'req-d-06' });

    expect(timelineRes.ok).toBe(true);
    expect(timelineRes.events.length).toBeGreaterThanOrEqual(2);
    expect(timelineRes.events.some((e) => e.eventType === 'BOOKING_PLACED')).toBe(true);
    expect(timelineRes.events.some((e) => e.eventType === 'AGENCY_APPROVED')).toBe(true);
  });

  // 8. Cancellation Guard
  it('allows cancellation from BOOKING_PLACED or AGENCY_APPROVED', async () => {
    const cancelReq = createMockReq(
      `/api/v1/bookings/${createdBooking.id}/cancel`,
      'POST',
      { authorization: `Bearer ${customerToken}` }
    );

    const cancelRes = await routeRequest(
      cancelReq,
      { reason: 'Customer changed plans' },
      { requestId: 'req-d-07' }
    );

    expect(cancelRes.ok).toBe(true);
    expect(cancelRes.booking.status).toBe('CANCELLED');
  });

  // 9. Agency Services Management (CRUD)
  it('allows agency ops manager to view and update service prices', async () => {
    const listReq = createMockReq('/api/v1/agency/services', 'GET', {
      authorization: `Bearer ${agencyToken}`,
    });
    const listRes = await routeRequest(listReq, {}, { requestId: 'req-d-08a' });
    expect(listRes.ok).toBe(true);

    const targetService = listRes.services[0];

    const patchReq = createMockReq(`/api/v1/agency/services/${targetService.id}`, 'PATCH', {
      authorization: `Bearer ${agencyToken}`,
    });
    const patchRes = await routeRequest(
      patchReq,
      { basePrice: 849, offerDiscountPercent: 20 },
      { requestId: 'req-d-08b' }
    );

    expect(patchRes.ok).toBe(true);
    expect(patchRes.service.basePrice).toBe(849);
    expect(patchRes.service.basePricePaise).toBe(84900);
    expect(patchRes.service.offerDiscountPercent).toBe(20);
  });
});

