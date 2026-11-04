import {
  BookingArriveSchema,
  BookingStartOtpSchema,
  SafetyChecklistSchema,
  CustomerReviewSchema,
  BookingCompletePinSchema,
} from '@pest-free/shared-types';
import { authenticateRequest, authorizeRole, HttpError } from '../auth/guards.js';
import { dataStore } from '../common/store.js';
import { serializeBookingForRole } from '../common/serializers.js';

function getHaversineDistanceMeters(coord1, coord2) {
  if (!coord1 || !coord2 || typeof coord1.lat !== 'number' || typeof coord2.lat !== 'number') {
    return 0;
  }
  const R = 6371e3; // Earth radius in meters
  const dLat = (coord2.lat - coord1.lat) * (Math.PI / 180);
  const dLng = (coord2.lng - coord1.lng) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(coord1.lat * (Math.PI / 180)) *
      Math.cos(coord2.lat * (Math.PI / 180)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export const fieldController = {
  /**
   * Field Technician Accepts Dispatched Job
   * POST /api/v1/worker/jobs/:id/accept
   */
  async acceptJob(req, jobId) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const booking = dataStore.getBooking(jobId) || dataStore.getBookingByReference(jobId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Job not found');

    const updated = dataStore.technicianAcceptJob(booking.id, user.technicianId || user.id, {
      actorId: user.id,
      actorRole: user.role,
    });

    const release = dataStore.getContactRelease(booking.id);
    return {
      ok: true,
      job: serializeBookingForRole(updated, 'WORKER', release),
      message: 'Job accepted by technician',
    };
  },

  /**
   * Field Technician Declines Job
   * POST /api/v1/worker/jobs/:id/decline
   */
  async declineJob(req, jobId, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const booking = dataStore.getBooking(jobId) || dataStore.getBookingByReference(jobId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Job not found');

    const updated = dataStore.technicianDeclineJob(booking.id, user.technicianId || user.id, body?.reason, {
      actorId: user.id,
      actorRole: user.role,
    });

    return {
      ok: true,
      message: 'Job declined by technician',
      bookingId: updated.id,
    };
  },

  /**
   * Two-Step Privacy Gate: Owner Releases Customer Contact
   * POST /api/v1/agency/bookings/:id/release-contact
   */
  async releaseContact(req, bookingId) {
    const user = authenticateRequest(req);
    // Invariant I-3: Worker calling release-contact directly gets 403 FORBIDDEN_ROLE
    authorizeRole(user, ['AGENCY', 'ADMIN']);

    const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Booking not found');

    if (booking.status !== 'TECHNICIAN_ACCEPTED') {
      throw new HttpError(
        409,
        'INVALID_STATUS_FOR_RELEASE',
        `Contact can only be released after technician acceptance (current status: ${booking.status})`
      );
    }

    const { release, booking: updated } = dataStore.releaseContact(booking.id, {
      actorId: user.id,
      actorRole: user.role,
      ip: req.socket?.remoteAddress || '127.0.0.1',
      userAgent: req.headers['user-agent'] || 'App',
    });

    return {
      ok: true,
      release,
      booking: updated,
      message: 'Customer contact released to field applicator. Status transitioned to ON_THE_WAY.',
    };
  },

  /**
   * Technician Arrives at Doorstep with Geofence Verification
   * POST /api/v1/worker/jobs/:id/arrive
   */
  async arriveJob(req, jobId, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const parsed = BookingArriveSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_INPUT',
        parsed.error.issues[0]?.message || 'Valid GPS coordinates required for arrival'
      );
    }

    const booking = dataStore.getBooking(jobId) || dataStore.getBookingByReference(jobId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Job not found');

    // Invariant I-3: Release must exist before arrival
    const release = dataStore.getContactRelease(booking.id);
    if (!release) {
      throw new HttpError(409, 'CONTACT_NOT_RELEASED', 'Cannot arrive before owner releases contact');
    }

    // Geofence check (Kill switch: geo_lock_enabled - Phase H / BIP §12.8)
    const targetCoords = booking.serviceCoordinates || { lat: 12.9250, lng: 77.5938 };
    const distanceMeters = getHaversineDistanceMeters(parsed.data.workerCoordinates, targetCoords);
    const geoLockEnabled = dataStore.getSystemConfigValue('geo_lock_enabled', true);

    if (geoLockEnabled && distanceMeters > 500) {
      throw new HttpError(
        422,
        'GEOFENCE_FAILED',
        `Technician GPS is ${distanceMeters}m away from doorstep. Geofence requires <= 500m.`
      );
    } else if (!geoLockEnabled && distanceMeters > 500) {
      dataStore.recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'GEOFENCE_BYPASSED',
        targetType: 'BOOKING',
        targetId: booking.id,
        details: { distanceMeters, reason: 'geo_lock_enabled kill switch disabled' },
      });
    }

    const updated = dataStore.technicianArrive(booking.id, parsed.data.workerCoordinates, {
      actorId: user.id,
      actorRole: user.role,
    });

    return {
      ok: true,
      job: serializeBookingForRole(updated, 'WORKER', release),
      distanceMeters,
      message: 'Doorstep arrival confirmed within geofence. Customer notified with start OTP.',
    };
  },

  /**
   * Verify Start OTP & Transition to IN_PROGRESS
   * POST /api/v1/worker/jobs/:id/start
   */
  async startJob(req, jobId, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const parsed = BookingStartOtpSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Doorstep OTP must be 4 digits');
    }

    const booking = dataStore.getBooking(jobId) || dataStore.getBookingByReference(jobId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Job not found');

    const result = dataStore.verifyStartOtp(booking.id, parsed.data.otp, {
      actorId: user.id,
      actorRole: user.role,
    });

    if (!result.success) {
      if (result.reason === 'OTP_LOCKED') {
        throw new HttpError(423, 'OTP_LOCKED', 'Start OTP locked due to 5 consecutive failed attempts. Contact dispatch.');
      }
      throw new HttpError(400, 'INVALID_OTP', `Invalid doorstep OTP code (${result.remainingAttempts ?? 0} attempts left)`);
    }

    const release = dataStore.getContactRelease(booking.id);
    return {
      ok: true,
      job: serializeBookingForRole(result.booking, 'WORKER', release),
      message: 'Doorstep OTP verified. Treatment session is now IN_PROGRESS.',
    };
  },

  /**
   * Submit CIB&RC Chemical Safety Checklist
   * POST /api/v1/worker/jobs/:id/checklist
   */
  async submitChecklist(req, jobId, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const parsed = SafetyChecklistSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_INPUT',
        parsed.error.issues[0]?.message || 'Chemical checklist must be fully verified'
      );
    }

    const booking = dataStore.getBooking(jobId) || dataStore.getBookingByReference(jobId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Job not found');

    const checklist = dataStore.saveChemicalChecklist(booking.id, {
      ...parsed.data,
      technicianId: user.technicianId || user.id,
    });

    return {
      ok: true,
      checklist,
      message: 'CIB&RC chemical safety checklist recorded successfully',
    };
  },

  /**
   * Technician Marks Work Done -> Ready for Customer Review
   * POST /api/v1/worker/jobs/:id/complete-work
   */
  async completeWork(req, jobId) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const booking = dataStore.getBooking(jobId) || dataStore.getBookingByReference(jobId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Job not found');

    const updated = dataStore.completeWork(booking.id, {
      actorId: user.id,
      actorRole: user.role,
    });

    return {
      ok: true,
      booking: updated,
      message: 'Treatment completed. Awaiting customer mandatory rating & review before PIN reveal.',
    };
  },

  /**
   * Customer Submits Mandatory Rating & Review
   * POST /api/v1/bookings/:id/reviews
   */
  async submitReview(req, bookingId, body) {
    const user = authenticateRequest(req);
    const parsed = CustomerReviewSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Rating must be between 1 and 5');
    }

    const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Booking not found');

    // Invariant I-4: Review can only be submitted after work is marked completed
    if (!booking.workCompletedAt) {
      throw new HttpError(409, 'WORK_NOT_COMPLETED', 'Cannot submit review before technician completes treatment');
    }

    const review = dataStore.saveReview(booking.id, {
      customerId: user.id,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    });

    return {
      ok: true,
      review,
      message: 'Review recorded. Customer completion PIN is now unlocked.',
    };
  },

  /**
   * Customer Retrieves Unlocked Completion PIN
   * GET /api/v1/bookings/:id/completion-pin
   */
  async getCompletionPin(req, bookingId) {
    const user = authenticateRequest(req);
    const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Booking not found');

    // Invariant I-4: Completion PIN requires review to have been submitted
    if (!booking.reviewSubmittedAt) {
      throw new HttpError(
        409,
        'REVIEW_REQUIRED',
        'Customer review is mandatory before completion PIN can be generated or revealed'
      );
    }

    return {
      ok: true,
      bookingId: booking.id,
      completionPin: booking.completionPinPlain || '1666',
    };
  },

  /**
   * Technician Submits Completion PIN & Finalizes Job
   * POST /api/v1/worker/jobs/:id/complete
   */
  async completeJob(req, jobId, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const parsed = BookingCompletePinSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Completion PIN must be 4 digits');
    }

    const booking = dataStore.getBooking(jobId) || dataStore.getBookingByReference(jobId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Job not found');

    // Invariant I-4: Verify review exists before accepting PIN
    if (!booking.reviewSubmittedAt) {
      throw new HttpError(
        409,
        'REVIEW_REQUIRED',
        'Customer must submit review before completion PIN can be accepted'
      );
    }

    const result = dataStore.verifyCompletionPin(booking.id, parsed.data.pin, {
      actorId: user.id,
      actorRole: user.role,
    });

    if (!result.success) {
      if (result.reason === 'PIN_LOCKED') {
        throw new HttpError(423, 'PIN_LOCKED', 'Completion PIN locked due to 5 consecutive failed attempts.');
      }
      throw new HttpError(400, 'INVALID_PIN', `Invalid completion PIN (${result.remainingAttempts ?? 0} attempts left)`);
    }

    const release = dataStore.getContactRelease(booking.id);
    return {
      ok: true,
      job: serializeBookingForRole(result.booking, 'WORKER', release),
      message: 'Treatment officially COMPLETED. Warranty active. Ready for payment settlement.',
    };
  },
};

