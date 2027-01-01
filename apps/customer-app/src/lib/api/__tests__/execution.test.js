import { describe, it, expect, beforeAll } from 'vitest';
import { routeRequest } from '../../../../../api/src/router.js';
import { dataStore } from '../../../../../api/src/common/store.js';
import { serializeBookingForRole } from '../../../../../api/src/common/serializers.js';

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

describe('Phase E: Field Dispatch, Privacy Gate, and Execution Gates', () => {
  let customerToken = null;
  let agencyToken = null;
  let workerToken = null;
  let bookingId = null;

  beforeAll(async () => {
    // 1. Authenticate Customer
    const custReq = createMockReq('/api/v1/auth/customer/verify', 'POST');
    dataStore.createOtpChallenge('+919840211982', 'CUSTOMER_LOGIN', '4444');
    const custAuth = await routeRequest(custReq, { phone: '+919840211982', otp: '4444' });
    customerToken = custAuth.token || custAuth.accessToken;

    // 2. Authenticate Agency Manager
    const agencyReq = createMockReq('/api/v1/auth/agency/login', 'POST');
    const agencyAuth = await routeRequest(agencyReq, { email: 'agency@ecopest.com', password: 'password123' });
    agencyToken = agencyAuth.token || agencyAuth.accessToken;

    // 3. Authenticate Field Technician
    const workerReq = createMockReq('/api/v1/auth/worker/login', 'POST');
    const workerAuth = await routeRequest(workerReq, { phone: '+919876543210', pin: '4829' });
    workerToken = workerAuth.token || workerAuth.accessToken;

    // 4. Create & Approve Booking for Field Execution
    const bookReq = createMockReq('/api/v1/bookings', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });
    const bookRes = await routeRequest(bookReq, {
      pestTypes: ['cockroaches'],
      propertySize: '2bhk',
      treatmentPlan: 'standard',
      dispatchMode: 'standard',
      scheduledDate: '2026-11-15',
      slotTime: '10:00 AM - 12:00 PM',
      customerName: 'Aarav Sharma',
      customerPhone: '+919840211982',
      address: 'Flat 402, Palm Grove Residency, 11th Main, Jayanagar 4th Block, Bengaluru',
      coordinates: { lat: 12.9250, lng: 77.5938 },
    });
    bookingId = bookRes.booking.id;

    // Agency approves with technician
    const approveReq = createMockReq(`/api/v1/agency/bookings/${bookingId}/approve`, 'POST', {
      authorization: `Bearer ${agencyToken}`,
    });
    await routeRequest(approveReq, { workerId: 'tech-wrk-101' });
  });

  // 1. Technician Acceptance
  it('allows technician to accept assigned job and transitions to TECHNICIAN_ACCEPTED', async () => {
    const acceptReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/accept`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const res = await routeRequest(acceptReq);
    expect(res.ok).toBe(true);
    expect(res.job.status).toBe('TECHNICIAN_ACCEPTED');
  });

  // 2. Invariant I-3 / BIP §6.5: Privacy Matrix Before Release
  it('enforces pre-release privacy: worker receives masked name, proxy phone, locality only, and no coordinates', () => {
    const rawBooking = dataStore.getBooking(bookingId);
    const workerView = serializeBookingForRole(rawBooking, 'WORKER', null);

    expect(workerView.isContactReleased).toBe(false);
    expect(workerView.customerName).toBe('A*** S***');
    expect(workerView.customerPhone).toContain('4912 3456');
    expect(workerView.workAddress).not.toContain('Flat 402');
    expect(workerView.serviceCoordinates).toBeNull();
    expect(workerView.startOtp).toBeUndefined();
    expect(workerView.completionPin).toBeUndefined();
  });

  // 3. Negative Security: Worker cannot release contact directly
  it('forbids field technician from releasing customer contact directly (403 FORBIDDEN_ROLE)', async () => {
    const directReleaseReq = createMockReq(
      `/api/v1/agency/bookings/${bookingId}/release-contact`,
      'POST',
      { authorization: `Bearer ${workerToken}` }
    );
    await expect(routeRequest(directReleaseReq)).rejects.toThrow(/FORBIDDEN_ROLE/);
  });

  // 4. Two-Step Privacy Release by Agency Owner
  it('allows agency to release customer contact and transitions booking to ON_THE_WAY', async () => {
    const releaseReq = createMockReq(
      `/api/v1/agency/bookings/${bookingId}/release-contact`,
      'POST',
      { authorization: `Bearer ${agencyToken}` }
    );
    const res = await routeRequest(releaseReq);
    expect(res.ok).toBe(true);
    expect(res.booking.status).toBe('ON_THE_WAY');

    // Post-release projection reveals real contact
    const rawBooking = dataStore.getBooking(bookingId);
    const releaseRecord = dataStore.getContactRelease(bookingId);
    const workerViewAfter = serializeBookingForRole(rawBooking, 'WORKER', releaseRecord);

    expect(workerViewAfter.isContactReleased).toBe(true);
    expect(workerViewAfter.customerName).toBe('Aarav Sharma');
    expect(workerViewAfter.customerPhone).toBe('+919840211982');
    expect(workerViewAfter.workAddress).toContain('Flat 402, Palm Grove Residency');
    expect(workerViewAfter.serviceCoordinates).toEqual({ lat: 12.9250, lng: 77.5938 });
  });

  // 5. Geofence Negative Test: Arriving > 500m away fails with 422
  it('rejects technician arrival if GPS is 2km away (422 GEOFENCE_FAILED)', async () => {
    const arriveReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/arrive`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    // 2 km away from Jayanagar 4th Block
    const distantGps = { lat: 12.9430, lng: 77.5938 };

    await expect(
      routeRequest(arriveReq, { workerCoordinates: distantGps })
    ).rejects.toThrow(/GEOFENCE_FAILED/);
  });

  // 6. Geofence Success & Start OTP Unlock
  it('confirms technician arrival when within 500m geofence and unlocks customer start OTP', async () => {
    const arriveReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/arrive`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    // 50 meters away
    const nearGps = { lat: 12.9252, lng: 77.5939 };

    const res = await routeRequest(arriveReq, { workerCoordinates: nearGps });
    expect(res.ok).toBe(true);
    expect(res.job.status).toBe('ARRIVED');
    expect(res.distanceMeters).toBeLessThanOrEqual(500);

    // Customer projection now reveals doorstep start OTP
    const rawBooking = dataStore.getBooking(bookingId);
    const custView = serializeBookingForRole(rawBooking, 'CUSTOMER', null);
    expect(custView.startOtp).toMatch(/^\d{4}$/);
  });

  // 7. Start OTP Verification & 5-Attempt Lockout
  it('locks doorstep start OTP after 5 consecutive incorrect attempts (423 OTP_LOCKED)', async () => {
    const startReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/start`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });

    // 5 invalid attempts
    for (let i = 0; i < 5; i++) {
      try {
        await routeRequest(startReq, { otp: '0000' });
      } catch (err) {
        expect(err.message).toMatch(/INVALID_OTP/);
      }
    }

    // 6th attempt (even if correct OTP) must be locked
    await expect(routeRequest(startReq, { otp: '4058' })).rejects.toThrow(/OTP_LOCKED/);

    // Reset attempts for subsequent happy path
    const b = dataStore.getBooking(bookingId);
    b.otpAttempts = 0;
  });

  // 8. Start Treatment Session (IN_PROGRESS)
  it('verifies correct doorstep OTP and transitions session to IN_PROGRESS', async () => {
    const startReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/start`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const res = await routeRequest(startReq, { otp: '4058' });
    expect(res.ok).toBe(true);
    expect(res.job.status).toBe('IN_PROGRESS');
  });

  // 9. CIB&RC Chemical Checklist Submission
  it('records CIB&RC chemical safety checklist and dilution verification', async () => {
    const chkReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/checklist`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const res = await routeRequest(chkReq, {
      chemicalBatchNo: 'BAYER-MAX-2026-X88',
      dilutionVerified: true,
      safetyGearConfirmed: true,
      applicatorEquipped: true,
      beforePhotoUrl: 'https://storage.easyhicare.com/photos/before-01.jpg',
      notes: 'Crevice treatment completed in kitchen wet areas',
    });
    expect(res.ok).toBe(true);
    expect(res.checklist.chemicalBatchNo).toBe('BAYER-MAX-2026-X88');
  });

  // 10. Invariant I-4: Review Gate Enforcement
  it('enforces Invariant I-4: forbids PIN reveal and job completion before customer review (409 REVIEW_REQUIRED)', async () => {
    // Technician marks physical treatment done
    const doneReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/complete-work`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    await routeRequest(doneReq);

    // Customer requesting PIN before review -> 409 REVIEW_REQUIRED
    const pinReq = createMockReq(`/api/v1/bookings/${bookingId}/completion-pin`, 'GET', {
      authorization: `Bearer ${customerToken}`,
    });
    await expect(routeRequest(pinReq)).rejects.toThrow(/REVIEW_REQUIRED/);

    // Worker trying to complete job before review -> 409 REVIEW_REQUIRED
    const compReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/complete`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    await expect(
      routeRequest(compReq, { pin: '1666', afterPhotoDataUrl: 'data:image/jpeg;base64,...' })
    ).rejects.toThrow(/REVIEW_REQUIRED/);
  });

  // 11. Customer Review Submission & PIN Unlock
  it('allows customer to submit review, unlocks completion PIN, and finalizes COMPLETED status', async () => {
    // Customer submits 5-star review
    const revReq = createMockReq(`/api/v1/bookings/${bookingId}/reviews`, 'POST', {
      authorization: `Bearer ${customerToken}`,
    });
    const revRes = await routeRequest(revReq, {
      rating: 5,
      comment: 'Excellent odorless treatment. Technician Vikram was very courteous.',
    });
    expect(revRes.ok).toBe(true);

    // Customer retrieves completion PIN
    const pinReq = createMockReq(`/api/v1/bookings/${bookingId}/completion-pin`, 'GET', {
      authorization: `Bearer ${customerToken}`,
    });
    const pinRes = await routeRequest(pinReq);
    expect(pinRes.ok).toBe(true);
    expect(pinRes.completionPin).toMatch(/^\d{4}$/);

    // Technician submits verified completion PIN
    const compReq = createMockReq(`/api/v1/worker/jobs/${bookingId}/complete`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const compRes = await routeRequest(compReq, {
      pin: pinRes.completionPin,
      afterPhotoDataUrl: 'data:image/jpeg;base64,sample-after-photo-bytes',
    });
    expect(compRes.ok).toBe(true);
    expect(compRes.job.status).toBe('COMPLETED');
  });
});

