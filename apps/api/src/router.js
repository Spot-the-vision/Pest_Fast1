import { authController } from './auth/auth.controller.js';
import { profilesController } from './profiles/profiles.controller.js';
import { catalogController } from './catalog/catalog.controller.js';
import { bookingsController } from './bookings/bookings.controller.js';
import { fieldController } from './bookings/field.controller.js';
import { paymentsController } from './payments/payments.controller.js';
import { realtimeController } from './realtime/realtime.controller.js';
import { adminController } from './admin/admin.controller.js';
import { HttpError } from './auth/guards.js';
import { checkDbHealth } from './common/db.js';
import { BOOKING_STATUS, USER_ROLES, PAYMENT_STATUS, KYC_STATUS } from '@pest-free/shared-types';

export async function routeRequest(req, body = {}, meta = {}) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const path = url.pathname.replace(/\/$/, '') || '/';
  const method = req.method.toUpperCase();
  req.query = Object.fromEntries(url.searchParams.entries());

  // Root & Health Checks
  if (path === '/health' && method === 'GET') {
    return {
      status: 'ok',
      service: 'easyhicare-api',
      timestamp: new Date().toISOString(),
      requestId: meta.requestId,
    };
  }

  if (path === '/ready' && method === 'GET') {
    const db = await checkDbHealth();
    return {
      status: db.connected ? 'ready' : 'degraded',
      database: db.mode,
      databaseHost: db.host || null,
      redis: 'pending_optional',
      requestId: meta.requestId,
    };
  }

  if (path === '/api/v1/contracts' && method === 'GET') {
    return {
      roles: USER_ROLES,
      bookingStatuses: BOOKING_STATUS,
      paymentStatuses: PAYMENT_STATUS,
      kycStatuses: KYC_STATUS,
      requestId: meta.requestId,
    };
  }

  // --- Auth Module Endpoints ---
  if (path === '/api/v1/auth/customer/otp' && method === 'POST') {
    return authController.requestCustomerOtp(body, meta);
  }

  if (path === '/api/v1/auth/customer/verify' && method === 'POST') {
    return authController.verifyCustomerOtp(body, meta);
  }

  if (path === '/api/v1/auth/worker/login' && method === 'POST') {
    return authController.workerLogin(body, meta);
  }

  if (path === '/api/v1/auth/worker/register' && method === 'POST') {
    return authController.registerWorker(body);
  }

  if (path === '/api/v1/auth/worker/application-status' && method === 'GET') {
    return authController.getWorkerApplicationStatus(req);
  }

  if (path === '/api/v1/auth/worker/otp' && method === 'POST') {
    return authController.requestWorkerOtp(body);
  }

  if (path === '/api/v1/auth/worker/verify-otp' && method === 'POST') {
    return authController.verifyWorkerOtp(body, meta);
  }

  if (path === '/api/v1/auth/agency/login' && method === 'POST') {
    return authController.agencyLogin(body, meta);
  }

  if (path === '/api/v1/auth/agency/register' && method === 'POST') {
    return authController.registerAgency(body);
  }

  if (path === '/api/v1/auth/agency/application-status' && method === 'GET') {
    return authController.getAgencyApplicationStatus(req);
  }

  if (path === '/api/v1/auth/agency/otp' && method === 'POST') {
    return authController.requestAgencyOtp(body);
  }

  if (path === '/api/v1/auth/agency/verify-otp' && method === 'POST') {
    return authController.verifyAgencyOtp(body, meta);
  }

  const agencyResolveCodeMatch = path.match(/^\/api\/v1\/agencies\/resolve-code\/([^/]+)$/);
  if (agencyResolveCodeMatch && method === 'GET') {
    return authController.resolveAgencyCode(decodeURIComponent(agencyResolveCodeMatch[1]));
  }

  if (path === '/api/v1/auth/admin/login' && method === 'POST') {
    return authController.adminLogin(body, meta);
  }

  if (path === '/api/v1/auth/me' && method === 'GET') {
    return authController.getMe(req);
  }

  if (path === '/api/v1/auth/logout' && method === 'POST') {
    return authController.logout(req, body);
  }

  // --- Customer Profile Endpoints ---
  if (path === '/api/v1/customers/me' && method === 'GET') {
    return profilesController.getCustomerProfile(req);
  }

  if (path === '/api/v1/customers/me' && method === 'PATCH') {
    return profilesController.updateCustomerProfile(req, body);
  }

  if (path === '/api/v1/customers/me/addresses' && method === 'GET') {
    return profilesController.getCustomerAddresses(req);
  }

  if (path === '/api/v1/customers/me/addresses' && method === 'POST') {
    return profilesController.addCustomerAddress(req, body);
  }

  // --- Agency & KYC Endpoints ---
  if (path === '/api/v1/agency/me' && method === 'GET') {
    return profilesController.getAgencyProfile(req);
  }

  if (path === '/api/v1/agency/kyc/applications' && method === 'GET') {
    return profilesController.getKycApplications(req);
  }

  if (path === '/api/v1/agency/workers' && method === 'GET') {
    return profilesController.getAgencyWorkers(req);
  }

  const kycApproveMatch = path.match(/^\/api\/v1\/agency\/kyc\/applications\/([^/]+)\/approve$/);
  if (kycApproveMatch && method === 'POST') {
    return profilesController.approveKycApplication(req, kycApproveMatch[1]);
  }

  const kycRejectMatch = path.match(/^\/api\/v1\/agency\/kyc\/applications\/([^/]+)\/reject$/);
  if (kycRejectMatch && method === 'POST') {
    return profilesController.rejectKycApplication(req, kycRejectMatch[1], body);
  }

  const kycGetMatch = path.match(/^\/api\/v1\/agency\/kyc\/applications\/([^/]+)$/);
  if (kycGetMatch && method === 'GET') {
    return profilesController.getKycApplicationById(req, kycGetMatch[1]);
  }

  // --- Technician Profile & Duty Endpoints ---
  if (path === '/api/v1/technicians/me' && method === 'GET') {
    return profilesController.getTechnicianProfile(req);
  }

  if (path === '/api/v1/technicians/me/duty' && method === 'PATCH') {
    return profilesController.setTechnicianDuty(req, body);
  }

  
  // --- Phase D: Catalog Endpoints ---
  if (path === '/api/v1/catalog/services' && method === 'GET') {
    return catalogController.getPublicServices(req);
  }

  if (path === '/api/v1/catalog/plans' && method === 'GET') {
    return catalogController.getTreatmentPlans(req);
  }

  if (path === '/api/v1/catalog/availability' && method === 'GET') {
    return catalogController.getAvailability(req);
  }

  if (path === '/api/v1/agency/services' && method === 'GET') {
    return catalogController.getAgencyServices(req);
  }

  if (path === '/api/v1/agency/services' && method === 'POST') {
    return catalogController.createAgencyService(req, body);
  }

  if (path === '/api/v1/agency/services/reset' && method === 'POST') {
    return catalogController.resetAgencyServices(req);
  }

  const agencyServiceIdMatch = path.match(/^\/api\/v1\/agency\/services\/([^/]+)$/);
  if (agencyServiceIdMatch && method === 'PATCH') {
    return catalogController.updateAgencyService(req, agencyServiceIdMatch[1], body);
  }

  if (agencyServiceIdMatch && method === 'DELETE') {
    return catalogController.deleteAgencyService(req, agencyServiceIdMatch[1]);
  }

  // --- Phase D: Booking Endpoints ---
  if (path === '/api/v1/bookings' && method === 'POST') {
    return bookingsController.createBooking(req, body, meta);
  }

  if ((path === '/api/v1/bookings' || path === '/api/v1/customers/me/bookings') && method === 'GET') {
    return bookingsController.listCustomerBookings(req);
  }

  if (path === '/api/v1/agency/bookings' && method === 'GET') {
    return bookingsController.listAgencyBookings(req);
  }

  const bookingApproveMatch = path.match(/^\/api\/v1\/agency\/bookings\/([^/]+)\/approve$/);
  if (bookingApproveMatch && method === 'POST') {
    return bookingsController.approveBooking(req, bookingApproveMatch[1], body, meta);
  }

  const bookingCancelMatch = path.match(/^\/api\/v1\/bookings\/([^/]+)\/cancel$/);
  if (bookingCancelMatch && method === 'POST') {
    return bookingsController.cancelBooking(req, bookingCancelMatch[1], body);
  }

  const bookingTimelineMatch = path.match(/^\/api\/v1\/bookings\/([^/]+)\/timeline$/);
  if (bookingTimelineMatch && method === 'GET') {
    return bookingsController.getBookingTimeline(req, bookingTimelineMatch[1]);
  }

  const bookingGetMatch = path.match(/^\/api\/v1\/bookings\/([^/]+)$/);
  if (bookingGetMatch && method === 'GET') {
    return bookingsController.getBooking(req, bookingGetMatch[1]);
  }

  
  // --- Phase E: Dispatch, Privacy & Field Execution Endpoints ---
  const workerAcceptMatch = path.match(/^\/api\/v1\/worker\/jobs\/([^/]+)\/accept$/);
  if (workerAcceptMatch && method === 'POST') {
    return fieldController.acceptJob(req, workerAcceptMatch[1]);
  }

  const workerDeclineMatch = path.match(/^\/api\/v1\/worker\/jobs\/([^/]+)\/decline$/);
  if (workerDeclineMatch && method === 'POST') {
    return fieldController.declineJob(req, workerDeclineMatch[1], body);
  }

  const releaseContactMatch = path.match(/^\/api\/v1\/agency\/bookings\/([^/]+)\/release-contact$/);
  if (releaseContactMatch && method === 'POST') {
    return fieldController.releaseContact(req, releaseContactMatch[1]);
  }

  const workerArriveMatch = path.match(/^\/api\/v1\/worker\/jobs\/([^/]+)\/arrive$/);
  if (workerArriveMatch && method === 'POST') {
    return fieldController.arriveJob(req, workerArriveMatch[1], body);
  }

  const workerStartMatch = path.match(/^\/api\/v1\/worker\/jobs\/([^/]+)\/start$/);
  if (workerStartMatch && method === 'POST') {
    return fieldController.startJob(req, workerStartMatch[1], body);
  }

  const workerChecklistMatch = path.match(/^\/api\/v1\/worker\/jobs\/([^/]+)\/checklist$/);
  if (workerChecklistMatch && method === 'POST') {
    return fieldController.submitChecklist(req, workerChecklistMatch[1], body);
  }

  const workerCompleteWorkMatch = path.match(/^\/api\/v1\/worker\/jobs\/([^/]+)\/complete-work$/);
  if (workerCompleteWorkMatch && method === 'POST') {
    return fieldController.completeWork(req, workerCompleteWorkMatch[1]);
  }

  const bookingReviewMatch = path.match(/^\/api\/v1\/bookings\/([^/]+)\/reviews$/);
  if (bookingReviewMatch && method === 'POST') {
    return fieldController.submitReview(req, bookingReviewMatch[1], body);
  }

  const bookingPinMatch = path.match(/^\/api\/v1\/bookings\/([^/]+)\/completion-pin$/);
  if (bookingPinMatch && method === 'GET') {
    return fieldController.getCompletionPin(req, bookingPinMatch[1]);
  }

  const workerCompleteMatch = path.match(/^\/api\/v1\/worker\/jobs\/([^/]+)\/complete$/);
  if (workerCompleteMatch && method === 'POST') {
    return fieldController.completeJob(req, workerCompleteMatch[1], body);
  }

  
  // --- Phase F: Payments, Earnings, Settlements & Ledger Endpoints ---
  if (path === '/api/v1/payments/intents' && method === 'POST') {
    return paymentsController.createIntent(req, body, meta);
  }

  const paymentIntentMatch = path.match(/^\/api\/v1\/payments\/intents\/([^/]+)$/);
  if (paymentIntentMatch && method === 'GET') {
    return paymentsController.getIntent(req, paymentIntentMatch[1]);
  }

  const webhookMatch = path.match(/^\/api\/v1\/payments\/webhooks\/([^/]+)$/);
  if (webhookMatch && method === 'POST') {
    return paymentsController.processWebhook(req, webhookMatch[1], body, meta);
  }

  const cashConfirmMatch = path.match(/^\/api\/v1\/worker\/jobs\/([^/]+)\/cash-confirm$/);
  if (cashConfirmMatch && method === 'POST') {
    return paymentsController.confirmCash(req, cashConfirmMatch[1], body, meta);
  }

  const receiptMatch = path.match(/^\/api\/v1\/payments\/([^/]+)\/receipt$/);
  if (receiptMatch && method === 'GET') {
    return paymentsController.getReceipt(req, receiptMatch[1]);
  }

  const refundMatch = path.match(/^\/api\/v1\/payments\/([^/]+)\/refund$/);
  if (refundMatch && method === 'POST') {
    return paymentsController.refundPayment(req, refundMatch[1], body);
  }

  if (path === '/api/v1/worker/earnings' && method === 'GET') {
    return paymentsController.getWorkerEarnings(req, Object.fromEntries(url.searchParams));
  }

  if (path === '/api/v1/worker/payouts' && method === 'GET') {
    return paymentsController.getWorkerPayouts(req, Object.fromEntries(url.searchParams));
  }

  if (path === '/api/v1/worker/payouts/instant' && method === 'POST') {
    return paymentsController.requestWorkerPayout(req, body, meta);
  }

  if (path === '/api/v1/admin/financials/summary' && method === 'GET') {
    return paymentsController.getAdminFinancials(req);
  }

  if (path === '/api/v1/admin/settlements' && method === 'GET') {
    return paymentsController.getAdminSettlements(req);
  }

  if (path === '/api/v1/admin/settlements/disburse' && method === 'POST') {
    return paymentsController.disburseSettlement(req, body);
  }

  if (path === '/api/v1/admin/ledger' && method === 'GET') {
    return paymentsController.getLedger(req);
  }

  
  // --- Phase G: Realtime, Telemetry & Background Processing Endpoints ---
  if (path === '/api/v1/realtime/join' && method === 'POST') {
    return realtimeController.joinRoom(req, body);
  }

  if (path === '/api/v1/worker/telemetry' && method === 'POST') {
    return realtimeController.sendTelemetry(req, body);
  }

  const trackingMatch = path.match(/^\/api\/v1\/tracking\/([^/]+)$/);
  if (trackingMatch && method === 'GET') {
    return realtimeController.getTracking(req, trackingMatch[1]);
  }

  if (path === '/api/v1/worker/emergency' && method === 'POST') {
    return realtimeController.sendEmergency(req, body);
  }

  if (path === '/api/v1/admin/queues' && method === 'GET') {
    return realtimeController.getAdminQueues(req);
  }

  if (path === '/api/v1/admin/jobs/enqueue' && method === 'POST') {
    return realtimeController.enqueueJob(req, body);
  }

  if (path === '/api/v1/admin/jobs/run' && method === 'POST') {
    return realtimeController.runJob(req, body);
  }

  if (path === '/api/v1/admin/telemetry/stream' && method === 'GET') {
    return realtimeController.getStreamTicks(req);
  }

  // --- Phase H: Admin Kernel, Compliance, PII Vault, Disputes & Audit Logs ---
  if (path === '/api/v1/config/public' && method === 'GET') {
    return adminController.getPublicConfig();
  }

  if (path === '/api/v1/admin/config' && method === 'GET') {
    return adminController.getConfig(req);
  }

  if (path === '/api/v1/admin/config' && method === 'PATCH') {
    return adminController.updateConfig(req, body);
  }

  if (path === '/api/v1/admin/pii/reveal' && method === 'POST') {
    return adminController.revealPii(req, body);
  }

  if (path === '/api/v1/disputes' && method === 'POST') {
    return adminController.createDispute(req, body);
  }

  if (path === '/api/v1/admin/disputes' && method === 'GET') {
    return adminController.getDisputes(req);
  }

  const disputeMatch = path.match(/^\/api\/v1\/disputes\/([^/]+)$/);
  if (disputeMatch && method === 'GET') {
    return adminController.getDisputeById(req, disputeMatch[1]);
  }

  const disputeResolveMatch = path.match(/^\/api\/v1\/admin\/disputes\/([^/]+)\/resolve$/);
  if (disputeResolveMatch && method === 'POST') {
    return adminController.resolveDispute(req, disputeResolveMatch[1], body);
  }

  if (path === '/api/v1/admin/audit-logs' && method === 'GET') {
    return adminController.getAuditLogs(req);
  }

  if (path === '/api/v1/admin/audit-logs/export' && method === 'GET') {
    return adminController.exportAuditLogs(req);
  }

  if (path === '/api/v1/admin/telemetry/overview' && method === 'GET') {
    return adminController.getTelemetryOverview(req);
  }

  if (path === '/api/v1/admin/services' && method === 'GET') {
    return adminController.getServicesAudit(req);
  }

  if (path === '/api/v1/admin/agencies/applications' && method === 'GET') {
    return adminController.getAgencyApplications(req);
  }

  const adminAgencyApproveMatch = path.match(/^\/api\/v1\/admin\/agencies\/([^/]+)\/approve$/);
  if (adminAgencyApproveMatch && method === 'POST') {
    return adminController.approveAgencyApplication(req, adminAgencyApproveMatch[1]);
  }

  const adminAgencyRejectMatch = path.match(/^\/api\/v1\/admin\/agencies\/([^/]+)\/reject$/);
  if (adminAgencyRejectMatch && method === 'POST') {
    return adminController.rejectAgencyApplication(req, adminAgencyRejectMatch[1], body);
  }

  const adminTechKycVerifyMatch = path.match(/^\/api\/v1\/admin\/technicians\/kyc\/([^/]+)\/verify$/);
  if (adminTechKycVerifyMatch && method === 'POST') {
    return adminController.verifyTechnicianKyc(req, adminTechKycVerifyMatch[1], body);
  }

  throw new HttpError(404, 'ROUTE_NOT_FOUND', `Cannot ${method} ${path}`);
}

