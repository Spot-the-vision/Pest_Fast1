import { authenticateRequest, authorizeRole, HttpError } from '../auth/guards.js';
import { TelemetryPingSchema, EmergencyAlertSchema } from '@pest-free/shared-types';
import { realtimeManager } from '../common/realtime.js';
import { jobsService } from '../common/jobs.service.js';
import { dataStore } from '../common/store.js';

/**
 * Realtime, Telemetry & Background Processing Controller (Phase G / BIP Phase 5)
 */
export const realtimeController = {
  /**
   * 1. Authorize & Join Realtime Room (Socket Handshake / Room Auth)
   * POST /api/v1/realtime/join
   */
  async joinRoom(req, body) {
    const user = authenticateRequest(req);
    const { namespace, room } = body || {};

    if (!namespace || !room) {
      throw new HttpError(400, 'VALIDATION_FAILED', 'Namespace and room are required.');
    }

    const result = realtimeManager.joinRoom(user, namespace, room);
    return { ok: true, ...result };
  },

  /**
   * 2. Ingest Technician GPS Telemetry Ping
   * POST /api/v1/worker/telemetry
   */
  async sendTelemetry(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const parseResult = TelemetryPingSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, 'VALIDATION_FAILED', parseResult.error.errors[0]?.message);
    }

    const result = realtimeManager.processTelemetryPing(user, parseResult.data);
    return { ok: true, ...result };
  },

  /**
   * 3. Customer & Agency Live Radar Telemetry Query
   * GET /api/v1/tracking/:id
   */
  async getTracking(req, bookingId) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['CUSTOMER', 'WORKER', 'AGENCY', 'ADMIN']);

    const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);
    if (!booking) {
      throw new HttpError(404, 'NOT_FOUND', 'Booking not found.');
    }

    // Role check
    if (user.role === 'CUSTOMER') {
      const customerId = user.sub || user.id;
      if (booking.customerId !== customerId) {
        throw new HttpError(403, 'FORBIDDEN_ROOM', 'Not authorized to view tracking for this booking.');
      }
    }

    const techId = booking.technicianId;
    const latest = techId ? dataStore.getLatestTelemetry(techId) : null;
    const telemetryHistory = dataStore.getBookingTelemetry(booking.id);

    return {
      ok: true,
      bookingId: booking.id,
      status: booking.status,
      workerAssigned: !!techId,
      latestPosition: latest ? { lat: latest.latitude, lng: latest.longitude } : null,
      etaSeconds: latest ? Math.max(60, Math.round((latest.speedKmh || 22) * 10)) : 480,
      historyCount: telemetryHistory.length,
    };
  },

  /**
   * 4. Worker Emergency SOS Trigger
   * POST /api/v1/worker/emergency
   */
  async sendEmergency(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const parseResult = EmergencyAlertSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, 'VALIDATION_FAILED', parseResult.error.errors[0]?.message);
    }

    const result = realtimeManager.processEmergencyAlert(user, parseResult.data);
    return { ok: true, ...result };
  },

  /**
   * 5. Admin Background Queue Inspector
   * GET /api/v1/admin/queues
   */
  async getAdminQueues(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const inspection = jobsService.getQueueInspection();
    return { ok: true, queues: inspection };
  },

  /**
   * 6. Admin Enqueue Background Job
   * POST /api/v1/admin/jobs/enqueue
   */
  async enqueueJob(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const { queueName, jobName, payload, maxAttempts } = body || {};
    if (!jobName) {
      throw new HttpError(400, 'VALIDATION_FAILED', 'Job name is required.');
    }

    const job = jobsService.enqueueJob({ queueName, jobName, payload, maxAttempts });
    return { ok: true, job };
  },

  /**
   * 7. Admin Execute Background Job
   * POST /api/v1/admin/jobs/run
   */
  async runJob(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const { jobId, forceFail } = body || {};
    if (!jobId) {
      throw new HttpError(400, 'VALIDATION_FAILED', 'Job ID is required.');
    }

    const result = await jobsService.executeJob(jobId, { forceFail });
    return { ok: true, result };
  },

  /**
   * 8. Admin Stream Inspector (Recent Ticks)
   * GET /api/v1/admin/telemetry/stream
   */
  async getStreamTicks(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const ticks = realtimeManager.getRecentStreamTicks();
    return { ok: true, streamTicks: ticks };
  },
};

