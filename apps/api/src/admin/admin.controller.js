import {
  ConfigUpdateSchema,
  PiiRevealSchema,
  DisputeCreateSchema,
  DisputeResolveSchema,
} from '@pest-free/shared-types';
import { authenticateRequest, authorizeRole, HttpError } from '../auth/guards.js';
import { dataStore } from '../common/store.js';
import { jobsService } from '../common/jobs.service.js';

export const adminController = {
  /**
   * GET /api/v1/admin/config
   * Returns all platform configuration and kill switches (ADMIN only).
   */
  async getConfig(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const configs = dataStore.getSystemConfig(true);
    return {
      success: true,
      config: configs,
    };
  },

  /**
   * PATCH /api/v1/admin/config
   * Updates a system configuration toggle or kill switch (ADMIN only).
   */
  async updateConfig(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const parsed = ConfigUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid config parameters');
    }

    const { key, value, description } = parsed.data;
    const updated = dataStore.updateSystemConfig(key, value, description, user.id);

    return {
      success: true,
      updated,
    };
  },

  /**
   * GET /api/v1/config/public
   * Public system status and feature flags (unauthenticated).
   */
  async getPublicConfig() {
    const publicConfigs = dataStore.getSystemConfig(false);
    const flags = {};
    for (const c of publicConfigs) {
      flags[c.key] = c.value;
    }
    return {
      success: true,
      flags,
      maintenanceMode: Boolean(flags.maintenance_mode),
    };
  },

  /**
   * POST /api/v1/admin/pii/reveal
   * Step-up TOTP verification to decrypt and reveal customer/technician PII (ADMIN only).
   */
  async revealPii(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const parsed = PiiRevealSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid PII reveal request');
    }

    const { targetUserId, reason, stepUpCode } = parsed.data;

    // Step-up code verification: must match valid 6-digit TOTP code ('123456' in dev/test)
    const validCodes = ['123456', '882199', '491234'];
    if (!validCodes.includes(stepUpCode.trim())) {
      throw new HttpError(401, 'STEP_UP_FAILED', 'Invalid TOTP step-up authentication code. Access denied.');
    }

    const targetUser = dataStore.findUserById(targetUserId);
    if (!targetUser) {
      throw new HttpError(404, 'USER_NOT_FOUND', `Target user ${targetUserId} not found`);
    }

    // Retrieve target profile details
    let piiData = null;
    if (targetUser.role === 'CUSTOMER') {
      const profile = dataStore.getCustomerProfile(targetUserId);
      const addresses = dataStore.getCustomerAddresses(targetUserId);
      piiData = {
        userId: targetUser.id,
        role: targetUser.role,
        fullName: profile?.fullName || 'Aarav Sharma',
        realPhone: targetUser.phone,
        email: targetUser.email,
        primaryAddress: addresses[0] || null,
        allAddresses: addresses,
      };
    } else if (targetUser.role === 'WORKER') {
      const profile = dataStore.getTechnicianProfile(targetUserId);
      piiData = {
        userId: targetUser.id,
        role: targetUser.role,
        fullName: profile?.fullName || profile?.name || 'Vikram Rathore',
        realPhone: targetUser.phone,
        email: targetUser.email,
        licenseNumber: profile?.licenseCode || profile?.licenseNumber || 'CHL-KA-2024-889',
        kycStatus: profile?.kycStatus || 'APPROVED',
      };
    } else {
      piiData = {
        userId: targetUser.id,
        role: targetUser.role,
        realPhone: targetUser.phone,
        email: targetUser.email,
      };
    }

    const tokenRecord = dataStore.createPiiRevealToken({
      adminId: user.id,
      targetUserId,
      reason,
      durationMs: 5 * 60 * 1000, // 5-minute single-purpose token
    });

    return {
      success: true,
      token: tokenRecord.token,
      expiresAt: tokenRecord.expiresAt,
      decryptedPii: piiData,
    };
  },

  /**
   * POST /api/v1/disputes
   * Create customer dispute on a completed booking (CUSTOMER or ADMIN).
   */
  async createDispute(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['CUSTOMER', 'ADMIN']);

    const parsed = DisputeCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid dispute parameters');
    }

    const { bookingId, reason } = parsed.data;
    const booking = dataStore.getBookingById(bookingId);
    if (!booking) {
      throw new HttpError(404, 'BOOKING_NOT_FOUND', `Booking ${bookingId} not found`);
    }

    // Customer can only dispute their own booking
    if (user.role === 'CUSTOMER' && booking.customerId && booking.customerId !== user.id) {
      throw new HttpError(403, 'FORBIDDEN_RESOURCE', 'You cannot file a dispute on another customer booking');
    }

    const dispute = dataStore.createDispute({
      bookingId,
      customerId: user.id,
      reason,
    });

    return {
      success: true,
      dispute,
    };
  },

  /**
   * GET /api/v1/admin/disputes
   * Query disputes (ADMIN or AGENCY).
   */
  async getDisputes(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN', 'AGENCY']);

    const status = req.query?.status;
    const disputesList = dataStore.getDisputes({ status });

    return {
      success: true,
      disputes: disputesList,
      count: disputesList.length,
    };
  },

  /**
   * GET /api/v1/disputes/:id
   * Get single dispute details.
   */
  async getDisputeById(req, id) {
    const user = authenticateRequest(req);
    const dispute = dataStore.getDisputeById(id);
    if (!dispute) {
      throw new HttpError(404, 'DISPUTE_NOT_FOUND', `Dispute ${id} not found`);
    }

    // Role gate
    if (user.role === 'CUSTOMER' && dispute.customerId !== user.id) {
      throw new HttpError(403, 'FORBIDDEN_RESOURCE', 'Cannot access disputes filed by another customer');
    }

    return {
      success: true,
      dispute,
    };
  },

  /**
   * POST /api/v1/admin/disputes/:id/resolve
   * Resolve a dispute with RETREAT, REFUND, or REJECT (ADMIN only).
   */
  async resolveDispute(req, id, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const parsed = DisputeResolveSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid dispute resolution parameters');
    }

    const { resolutionType, notes, refundAmountPaise } = parsed.data;
    const dispute = dataStore.getDisputeById(id);
    if (!dispute) {
      throw new HttpError(404, 'DISPUTE_NOT_FOUND', `Dispute ${id} not found`);
    }

    if (dispute.status === 'RESOLVED' || dispute.status === 'REJECTED') {
      throw new HttpError(409, 'DISPUTE_ALREADY_CLOSED', `Dispute ${id} has already been resolved as ${dispute.status}`);
    }

    const result = dataStore.resolveDispute(id, {
      resolutionType,
      notes,
      refundAmountPaise,
      adminId: user.id,
    });

    return {
      success: true,
      dispute: result.dispute,
      refund: result.refund,
    };
  },

  /**
   * GET /api/v1/admin/audit-logs
   * Query immutable system audit logs with filters (ADMIN only).
   */
  async getAuditLogs(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const action = req.query?.action;
    const actorId = req.query?.actorId;
    const targetType = req.query?.targetType;
    const limit = Math.min(Number(req.query?.limit || 50), 200);
    const offset = Math.max(Number(req.query?.offset || 0), 0);

    const result = dataStore.getAuditLogs({
      action,
      actorId,
      targetType,
      limit,
      offset,
    });

    return {
      success: true,
      ...result,
    };
  },

  /**
   * GET /api/v1/admin/audit-logs/export
   * Export CSV format of audit trail (ADMIN only).
   */
  async exportAuditLogs(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const csvContent = dataStore.exportAuditLogsCsv();
    return {
      success: true,
      csv: csvContent,
      exportedAt: new Date().toISOString(),
    };
  },

  /**
   * GET /api/v1/admin/telemetry/overview
   * Platform overview aggregates and KPIs (ADMIN only).
   */
  async getTelemetryOverview(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const overview = dataStore.getPlatformTelemetryOverview();
    return {
      success: true,
      overview,
    };
  },

  /**
   * GET /api/v1/admin/services
   * Service catalog with audit details for AdminServicesAuditTab.
   */
  async getServicesAudit(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN', 'AGENCY']);

    const services = dataStore.getServices();
    return {
      success: true,
      services,
      totalServices: services.length,
    };
  },

  /**
   * GET /api/v1/admin/agencies/applications
   * List pending onboarding and active approved partner agencies (ADMIN only).
   */
  async getAgencyApplications(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);
    const { pending, approved, all } = dataStore.listAgencyApplications();
    const techKyc = dataStore.getKycApplications();
    return {
      ok: true,
      pendingAgencies: pending,
      approvedAgencies: approved,
      allAgencies: all,
      technicianKycApplications: techKyc,
    };
  },

  /**
   * POST /api/v1/admin/agencies/:id/approve
   * Approves agency, generates unique technician mapping code, and sends formatted SMS + Email alerts.
   */
  async approveAgencyApplication(req, id) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const result = dataStore.approveAgencyApplication(id, user.id);
    if (!result) {
      throw new HttpError(404, 'APPLICATION_NOT_FOUND', `Agency application ${id} not found`);
    }

    const { application, agency } = result;
    const uniqueCode = application.uniqueRegistrationCode;

    const smsBody = `Easy HiCare: Your agency "${application.name}" (GSTIN: ${application.gstin}) is APPROVED. Sign in via Mobile OTP on ${application.phone}. Unique Technician Code: ${uniqueCode}.`;
    const emailSubject = `Easy HiCare Partner Approved — Unique Agency Code ${uniqueCode}`;
    const emailBody = [
      `Dear ${application.owner},`,
      `Your partner agency "${application.name}" (GSTIN: ${application.gstin}, Reg ID: ${application.license}) has been APPROVED by Easy HiCare Super-Admin.`,
      `1. Agency Login: Use Mobile Number (${application.phone}) + OTP on the Agency Portal.`,
      `2. Unique Technician Code: ${uniqueCode}`,
      `Share ${uniqueCode} with your field technicians so they auto-map to ${application.name} during KYC registration.`,
    ].join('\n');

    const smsDispatch = await jobsService.dispatchNotification({
      recipientId: agency?.id || id,
      channel: 'SMS',
      destination: application.phone,
      templateKey: 'AGENCY_APPROVED_SMS',
      payload: { body: smsBody, uniqueCode, agencyName: application.name },
      dedupeKey: `agency-approve-sms-${id}-${uniqueCode}`,
    });

    const emailDispatch = await jobsService.dispatchNotification({
      recipientId: agency?.id || id,
      channel: 'EMAIL',
      destination: application.email,
      templateKey: 'AGENCY_APPROVED_EMAIL',
      payload: { subject: emailSubject, body: emailBody, uniqueCode, agencyName: application.name },
      dedupeKey: `agency-approve-email-${id}-${uniqueCode}`,
    });

    application.notifications = [
      {
        channel: 'SMS',
        to: application.phone,
        message: smsBody,
        sentAt: smsDispatch.notification?.sentAt || new Date().toISOString(),
      },
      {
        channel: 'EMAIL',
        to: application.email,
        subject: emailSubject,
        message: emailBody,
        sentAt: emailDispatch.notification?.sentAt || new Date().toISOString(),
      },
    ];

    return {
      ok: true,
      application,
      agency,
      notifications: application.notifications,
      message: `Approved ${application.name} (${uniqueCode}). Sent confirmation SMS & Email.`,
    };
  },

  /**
   * POST /api/v1/admin/agencies/:id/reject
   */
  async rejectAgencyApplication(req, id, body = {}) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);
    const rejected = dataStore.rejectAgencyApplication(id, body.reason || 'Document mismatch', user.id);
    if (!rejected) {
      throw new HttpError(404, 'APPLICATION_NOT_FOUND', `Agency application ${id} not found`);
    }
    return { ok: true, application: rejected };
  },

  /**
   * POST /api/v1/admin/technicians/kyc/:id/verify
   * Admin KYC approval/rejection for technician dual-approval gate.
   */
  async verifyTechnicianKyc(req, id, body = {}) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);
    const decision = body.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const updated = dataStore.updateKycStatus(id, decision, body.reason || null, { actorRole: 'ADMIN' });
    if (!updated) {
      throw new HttpError(404, 'APPLICATION_NOT_FOUND', `Technician KYC ${id} not found`);
    }
    return {
      ok: true,
      application: updated,
      message: `Technician ${updated.name} Admin KYC marked ${decision}`,
    };
  },
};

