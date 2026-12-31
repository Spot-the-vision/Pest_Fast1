import crypto from 'node:crypto';
import { BookingCreateSchema, BookingApproveSchema } from '@pest-free/shared-types';
import { allocateTechnicianForSlot } from '@pest-free/shared-utils';
import { authenticateRequest, authorizeRole, HttpError } from '../auth/guards.js';
import { dataStore } from '../common/store.js';
import { calculateServerPrice, generateBookingReference } from './pricing.service.js';

function hashPayload(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload || {})).digest('hex');
}

export const bookingsController = {
  /**
   * Create New Booking (Customer / Guest)
   * POST /api/v1/bookings
   */
  async createBooking(req, body, meta = {}) {
    // Kill Switch: Maintenance Mode (Phase H / BIP §12.8)
    const isMaintenanceMode = dataStore.getSystemConfigValue('maintenance_mode', false);
    if (isMaintenanceMode) {
      throw new HttpError(
        503,
        'MAINTENANCE_MODE_ACTIVE',
        'System undergoing scheduled platform maintenance. Booking creation is temporarily paused.'
      );
    }

    const parsed = BookingCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_INPUT',
        parsed.error.issues[0]?.message || 'Invalid booking form parameters'
      );
    }

    const {
      pestTypes,
      propertySize,
      treatmentPlan,
      dispatchMode,
      scheduledDate,
      slotTime,
      customerName,
      customerPhone,
      address,
      coordinates,
    } = parsed.data;

    // Optional Authenticated Customer Principal
    let customerUserId = null;
    let customerProfileId = null;
    try {
      const principal = authenticateRequest(req);
      if (principal.role === 'CUSTOMER') {
        customerUserId = principal.id;
        const profile = dataStore.getCustomerProfile(principal.id);
        customerProfileId = profile?.id || null;
      }
    } catch (_) {
      // Guest booking allowed, phone links to customer profile
      const user = dataStore.findUserByPhone(customerPhone, 'CUSTOMER');
      if (user) {
        customerUserId = user.id;
        customerProfileId = dataStore.getCustomerProfile(user.id)?.id || null;
      }
    }

    // Idempotency check (Invariant I-10 / ADR-07)
    const idempotencyKey = req.headers['idempotency-key'] || meta.idempotencyKey;
    const requestHash = hashPayload(body);

    if (idempotencyKey) {
      const existing = dataStore.getIdempotency(idempotencyKey);
      if (existing) {
        if (existing.requestHash === requestHash) {
          return existing.responseBody;
        }
        throw new HttpError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'Idempotency key reuse with differing request payload'
        );
      }
    }

    // Fetch active agency catalog for accurate server-side pricing
    const defaultAgencyId = 'agency-hub-8821';
    const catalog = dataStore.getCatalog(defaultAgencyId, true);

    // Invariant I-1: Pricing is strictly server-authoritative
    const serverPricing = calculateServerPrice({
      pestTypes,
      propertySize,
      treatmentPlan,
      dispatchMode,
      catalog,
    });

    // Check for client-side price tampering if client sent an expected total
    if (body.expectedTotalRupees !== undefined || body.clientTotalPaise !== undefined) {
      const clientTotalPaise = body.clientTotalPaise !== undefined
        ? Number(body.clientTotalPaise)
        : Math.round(Number(body.expectedTotalRupees) * 100);

      // Diff allowed is at most 100 paise (1 rupee rounding variance)
      if (Math.abs(clientTotalPaise - serverPricing.totalAmountPaise) > 100) {
        throw new HttpError(
          400,
          'PRICE_TAMPER_ATTEMPT',
          `Pricing mismatch detected. Server price: ₹${serverPricing.totalAmountPaise / 100}, Client expected: ₹${clientTotalPaise / 100}`
        );
      }
    }

    // Generate safe reference (EHC-YYYY-NNNNN)
    const bookingReference = generateBookingReference();

    // Map service names
    const serviceNames = pestTypes.map((key) => {
      const item = dataStore.getServiceByKey(key, defaultAgencyId);
      return item ? item.name : key.replace(/_/g, ' ');
    });

    const booking = dataStore.createBooking({
      bookingReference,
      customerId: customerProfileId,
      customerName,
      customerPhone,
      agencyId: defaultAgencyId,
      technicianId: null,
      propertySize,
      treatmentPlan,
      dispatchMode,
      scheduledDate,
      slotTime,
      subtotalPaise: serverPricing.subtotalPaise,
      discountPaise: serverPricing.discountPaise,
      taxesPaise: serverPricing.taxesPaise,
      totalAmountPaise: serverPricing.totalAmountPaise,
      address,
      locality: address.split(',')[1]?.trim() || 'Bengaluru',
      pincode: '560011',
      coordinates: coordinates || { lat: 12.9250, lng: 77.5938 },
      pestTypes,
      serviceNames,
      actorId: customerUserId,
      actorRole: 'CUSTOMER',
    });

    const response = {
      ok: true,
      booking,
      pricing: serverPricing,
    };

    if (idempotencyKey) {
      dataStore.saveIdempotency(idempotencyKey, {
        callerId: customerUserId,
        endpoint: '/api/v1/bookings',
        requestHash,
        status: 201,
        body: response,
      });
    }

    return response;
  },

  /**
   * Get Booking By ID or Reference
   * GET /api/v1/bookings/:id
   */
  async getBooking(req, bookingId) {
    if (!bookingId) throw new HttpError(400, 'MISSING_PARAM', 'Booking ID is required');

    let booking = dataStore.getBooking(bookingId);
    if (!booking) {
      booking = dataStore.getBookingByReference(bookingId);
    }
    if (!booking) {
      throw new HttpError(404, 'NOT_FOUND', 'Booking not found');
    }

    return {
      ok: true,
      booking,
    };
  },

  /**
   * List Customer Booking History
   * GET /api/v1/bookings or GET /api/v1/customers/me/bookings
   */
  async listCustomerBookings(req) {
    let customerProfileId = null;
    let customerPhone = null;

    try {
      const user = authenticateRequest(req);
      if (user.role === 'CUSTOMER') {
        const profile = dataStore.getCustomerProfile(user.id);
        customerProfileId = profile?.id || null;
        customerPhone = user.phone;
      }
    } catch (_) {}

    const allBookings = dataStore.listBookings();
    const filtered = allBookings.filter((b) => {
      if (customerProfileId && b.customerId === customerProfileId) return true;
      if (customerPhone && b.customerPhone === customerPhone) return true;
      return true; // in sandbox dev, return all if unauthenticated
    });

    return {
      ok: true,
      bookings: filtered,
    };
  },

  /**
   * List Agency Bookings / Ops Queue
   * GET /api/v1/agency/bookings
   */
  async listAgencyBookings(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['AGENCY', 'ADMIN']);
    const agencyProfile = dataStore.getAgencyProfile(user.id);
    const agencyId = agencyProfile?.id || user.agencyId || 'agency-hub-8821';

    const bookings = dataStore.listBookings({ agencyId });
    return {
      ok: true,
      bookings,
    };
  },

  /**
   * Manual Agency Approve & Assign Technician
   * POST /api/v1/agency/bookings/:id/approve
   */
  async approveBooking(req, bookingId, body, meta = {}) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['AGENCY', 'ADMIN']);

    if (!bookingId) throw new HttpError(400, 'MISSING_PARAM', 'Booking ID is required');

    const parsed = BookingApproveSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_INPUT',
        parsed.error.issues[0]?.message || 'Assigned technician ID is required'
      );
    }

    const { workerId } = parsed.data;

    // Idempotency check
    const idempotencyKey = req.headers['idempotency-key'] || meta.idempotencyKey;
    const requestHash = hashPayload(body);

    if (idempotencyKey) {
      const existing = dataStore.getIdempotency(idempotencyKey);
      if (existing) {
        if (existing.requestHash === requestHash) {
          return existing.responseBody;
        }
        throw new HttpError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'Idempotency key reuse with differing request payload'
        );
      }
    }

    const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Booking not found');

    if (booking.status !== 'BOOKING_PLACED') {
      throw new HttpError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Cannot approve booking currently in ${booking.status} status`
      );
    }

    let resolvedWorkerId = workerId;
    let allocation = null;
    if (resolvedWorkerId === 'AUTO') {
      const pool = dataStore.listAgencyWorkers(booking.agencyId);
      allocation = allocateTechnicianForSlot(pool, booking);
      resolvedWorkerId = allocation.recommendedWorker?.id || 'tech-wrk-101';
    }

    const updated = dataStore.assignTechnician(booking.id, resolvedWorkerId, {
      actorId: user.id,
      actorRole: user.role,
    });

    const response = {
      ok: true,
      booking: updated,
      allocation,
      message: 'Booking approved and field technician assigned successfully',
    };

    if (idempotencyKey) {
      dataStore.saveIdempotency(idempotencyKey, {
        callerId: user.id,
        endpoint: `/api/v1/agency/bookings/${bookingId}/approve`,
        requestHash,
        status: 200,
        body: response,
      });
    }

    return response;
  },

  /**
   * Cancel Booking (Customer / Agency)
   * POST /api/v1/bookings/:id/cancel
   */
  async cancelBooking(req, bookingId, body) {
    const user = authenticateRequest(req);
    if (!bookingId) throw new HttpError(400, 'MISSING_PARAM', 'Booking ID is required');

    const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Booking not found');

    // Forbidden to cancel after technician has departed / arrived / started
    const nonCancellable = ['ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED'];
    if (nonCancellable.includes(booking.status)) {
      throw new HttpError(
        409,
        'CANCEL_NOT_ALLOWED',
        `Cannot cancel booking once technician has departed or completed service (status: ${booking.status})`
      );
    }

    const reason = body?.reason || 'Customer cancellation request';
    const cancelled = dataStore.cancelBooking(booking.id, reason, {
      actorId: user.id,
      actorRole: user.role,
    });

    return {
      ok: true,
      booking: cancelled,
      message: 'Booking has been cancelled',
    };
  },

  /**
   * Get Booking Audit Timeline & Transition Events
   * GET /api/v1/bookings/:id/timeline
   */
  async getBookingTimeline(req, bookingId) {
    if (!bookingId) throw new HttpError(400, 'MISSING_PARAM', 'Booking ID is required');
    const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);
    if (!booking) throw new HttpError(404, 'NOT_FOUND', 'Booking not found');

    const events = dataStore.getBookingEvents(booking.id);
    return {
      ok: true,
      bookingId: booking.id,
      bookingReference: booking.bookingReference,
      events,
    };
  },
};

