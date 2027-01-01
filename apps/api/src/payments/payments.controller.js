import { HttpError, authenticateRequest, authorizeRole } from '../auth/guards.js';
import {
  PaymentIntentCreateSchema,
  CashConfirmSchema,
  WorkerPayoutRequestSchema,
  RefundSchema,
} from '@pest-free/shared-types';
import { dataStore } from '../common/store.js';

/**
 * Payments, Earnings, Settlements, and Ledger Controller (Phase F / BIP Phase 4)
 */
export const paymentsController = {
  /**
   * 1. Create Payment Intent (UPI intent URI + QR payload)
   * POST /api/v1/payments/intents
   */
  async createIntent(req, body, meta) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['CUSTOMER', 'WORKER', 'AGENCY', 'ADMIN']);

    const parseResult = PaymentIntentCreateSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, 'VALIDATION_FAILED', parseResult.error.errors[0]?.message);
    }

    const { bookingId, amountPaise } = parseResult.data;
    const idempotencyKey = req.headers['idempotency-key'];

    const result = dataStore.createPaymentIntent(bookingId, amountPaise, { idempotencyKey });
    if (!result.success) {
      if (result.reason === 'AMOUNT_MISMATCH') {
        throw new HttpError(
          422,
          'AMOUNT_MISMATCH',
          `Payment amount (${amountPaise} paise) does not match booking total (${result.expected} paise).`
        );
      }
      if (result.reason === 'BOOKING_NOT_FOUND') {
        throw new HttpError(404, 'NOT_FOUND', 'Booking not found.');
      }
      throw new HttpError(400, 'PAYMENT_FAILED', result.reason);
    }

    return {
      ok: true,
      payment: result.payment,
      existing: !!result.existing,
      alreadyCaptured: !!result.alreadyCaptured,
    };
  },

  /**
   * 2. Get Payment Intent Status & QR Payload
   * GET /api/v1/payments/intents/:id
   */
  async getIntent(req, id) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['CUSTOMER', 'WORKER', 'AGENCY', 'ADMIN']);

    const payment = dataStore.getPayment(id) || dataStore.getPaymentForBooking(id);
    if (!payment) {
      throw new HttpError(404, 'NOT_FOUND', 'Payment intent not found.');
    }

    return { ok: true, payment };
  },

  /**
   * 3. Gateway Webhook Processing (Signature verification, Idempotent capture, Ledger posting)
   * POST /api/v1/payments/webhooks/:provider
   */
  async processWebhook(req, provider, body, meta) {
    const signature = req.headers['x-razorpay-signature'] || req.headers['x-webhook-signature'];

    if (process.env.NODE_ENV === 'production' && !signature) {
      throw new HttpError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Missing webhook signature header.');
    }

    const payload = body || {};
    const gatewayOrderId = payload.payload?.payment?.entity?.order_id || payload.orderId || payload.gatewayOrderId;
    const gatewayPaymentId = payload.payload?.payment?.entity?.id || payload.paymentId || payload.gatewayPaymentId;
    const targetId = gatewayOrderId || gatewayPaymentId || payload.paymentIntentId;

    if (!targetId) {
      throw new HttpError(400, 'INVALID_PAYLOAD', 'Missing order_id or payment_id in webhook payload.');
    }

    const payloadAmount = payload.payload?.payment?.entity?.amount || payload.amountPaise;

    const result = dataStore.capturePayment(targetId, {
      gatewayPaymentId,
      gatewaySignature: signature,
      paymentMethod: 'UPI',
    });

    if (!result.success) {
      if (result.reason === 'PAYMENT_NOT_FOUND') {
        throw new HttpError(404, 'NOT_FOUND', 'Matching payment intent not found.');
      }
      throw new HttpError(400, 'WEBHOOK_FAILED', result.reason);
    }

    if (payloadAmount && payloadAmount !== result.payment.amountPaise) {
      throw new HttpError(422, 'AMOUNT_MISMATCH', 'Webhook payment amount does not match intent amount.');
    }

    return {
      ok: true,
      received: true,
      captured: true,
      payment: result.payment,
      idempotentReplay: !!result.idempotentReplay,
    };
  },

  /**
   * 4. Confirm Cash Payment (Doorstep collection by assigned technician)
   * POST /api/v1/worker/jobs/:id/cash-confirm
   */
  async confirmCash(req, bookingId, body, meta) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'AGENCY', 'ADMIN']);

    const parseResult = CashConfirmSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, 'VALIDATION_FAILED', parseResult.error.errors[0]?.message);
    }

    const workerId = user.technicianId || user.sub || user.id;
    const { amountCollectedPaise } = parseResult.data;

    const result = dataStore.confirmCashPayment(bookingId, workerId, amountCollectedPaise);
    if (!result.success) {
      if (result.reason === 'UNAUTHORIZED_WORKER') {
        throw new HttpError(403, 'FORBIDDEN_ROLE', 'Only the assigned technician may confirm cash collection.');
      }
      if (result.reason === 'AMOUNT_MISMATCH') {
        throw new HttpError(
          422,
          'AMOUNT_MISMATCH',
          `Collected cash (${amountCollectedPaise} paise) does not match booking total (${result.expected} paise).`
        );
      }
      if (result.reason === 'BOOKING_NOT_FOUND') {
        throw new HttpError(404, 'NOT_FOUND', 'Booking not found.');
      }
      throw new HttpError(400, 'CASH_CONFIRM_FAILED', result.reason);
    }

    return { ok: true, payment: result.payment };
  },

  /**
   * 5. Payment Receipt with GST Breakdown and Warranty Certificate
   * GET /api/v1/payments/:id/receipt
   */
  async getReceipt(req, paymentId) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['CUSTOMER', 'WORKER', 'AGENCY', 'ADMIN']);

    const receipt = dataStore.getReceipt(paymentId);
    if (!receipt) {
      throw new HttpError(404, 'NOT_FOUND', 'Receipt or payment not found.');
    }

    return { ok: true, receipt };
  },

  /**
   * 6. Worker Earnings Query
   * GET /api/v1/worker/earnings
   */
  async getWorkerEarnings(req, query = {}) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'AGENCY', 'ADMIN']);

    const workerId = query.workerId || user.technicianId || user.sub || user.id;
    const earnings = dataStore.getWorkerEarnings(workerId);

    return { ok: true, earnings };
  },

  /**
   * 7. Worker Payouts List
   * GET /api/v1/worker/payouts
   */
  async getWorkerPayouts(req, query = {}) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'AGENCY', 'ADMIN']);

    const workerId = query.workerId || user.technicianId || user.sub || user.id;
    const summary = dataStore.getWorkerEarnings(workerId);

    return { ok: true, payouts: summary.payouts };
  },

  /**
   * 8. Instant Worker Payout Request (Balance check + UTR generation + Ledger posting)
   * POST /api/v1/worker/payouts/instant
   */
  async requestWorkerPayout(req, body, meta) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['WORKER', 'ADMIN']);

    const parseResult = WorkerPayoutRequestSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, 'VALIDATION_FAILED', parseResult.error.errors[0]?.message);
    }

    const { amountPaise, payoutMethod } = parseResult.data;
    const workerId = user.technicianId || user.sub || user.id;
    const idempotencyKey = req.headers['idempotency-key'];

    const result = dataStore.requestWorkerPayout(workerId, amountPaise, { payoutMethod, idempotencyKey });
    if (!result.success) {
      if (result.reason === 'INSUFFICIENT_BALANCE') {
        throw new HttpError(
          422,
          'INSUFFICIENT_BALANCE',
          `Requested payout (₹${(amountPaise / 100).toFixed(2)}) exceeds available balance (₹${(
            result.availableBalancePaise / 100
          ).toFixed(2)}).`
        );
      }
      throw new HttpError(400, 'PAYOUT_FAILED', result.reason);
    }

    return { ok: true, payout: result.payout };
  },

  /**
   * 9. Admin Financials Summary
   * GET /api/v1/admin/financials/summary
   */
  async getAdminFinancials(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const summary = dataStore.getAdminFinancialsSummary();
    return { ok: true, summary };
  },

  /**
   * 10. Admin Settlements List
   * GET /api/v1/admin/settlements
   */
  async getAdminSettlements(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const settlements = dataStore.getAdminSettlements();
    return { ok: true, settlements };
  },

  /**
   * 11. Disburse Agency Settlement
   * POST /api/v1/admin/settlements/disburse
   */
  async disburseSettlement(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const targetId = body?.settlementId || body?.agencyId || body?.name;
    if (!targetId) {
      throw new HttpError(400, 'VALIDATION_FAILED', 'Settlement ID, agency ID, or agency name is required.');
    }

    const result = dataStore.disburseAgencySettlement(targetId);
    if (!result.success) {
      throw new HttpError(404, 'NOT_FOUND', 'Settlement or agency not found.');
    }

    return { ok: true, settlement: result.settlement };
  },

  /**
   * 12. Refund Payment (Admin-only with ledger reversal)
   * POST /api/v1/payments/:id/refund
   */
  async refundPayment(req, paymentId, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const parseResult = RefundSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, 'VALIDATION_FAILED', parseResult.error.errors[0]?.message);
    }

    const { amountPaise, reason } = parseResult.data;
    const result = dataStore.refundPayment(paymentId, { amountPaise, reason });

    if (!result.success) {
      if (result.reason === 'PAYMENT_NOT_FOUND') {
        throw new HttpError(404, 'NOT_FOUND', 'Payment not found.');
      }
      if (result.reason === 'PAYMENT_NOT_CAPTURED') {
        throw new HttpError(409, 'PAYMENT_NOT_CAPTURED', 'Only captured payments can be refunded.');
      }
      throw new HttpError(400, 'REFUND_FAILED', result.reason);
    }

    return { ok: true, refund: result };
  },

  /**
   * 13. Double-Entry Accounting Ledger Inspector
   * GET /api/v1/admin/ledger
   */
  async getLedger(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['ADMIN']);

    const ledger = dataStore.getAccountingLedger();
    const balance = dataStore.getLedgerSum();

    return { ok: true, ledger, balance };
  },
};
