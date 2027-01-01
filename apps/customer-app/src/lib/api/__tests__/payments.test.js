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
      'user-agent': 'Vitest-Test-Runner',
      ...headers,
    },
    socket: { remoteAddress: '127.0.0.1' },
  };
}

describe('Phase F — Payments, Settlements, and Ledger Test Suite', () => {
  let customerToken;
  let workerToken;
  let agencyToken;
  let adminToken;
  let otherWorkerToken;

  let testBooking;

  beforeEach(() => {
    // Generate authorized tokens for all roles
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

    // Create an end-to-end completed test booking with calculated pricing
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
          offerDiscountPercent: 15,
        },
      ],
      subtotalAmountPaise: 79900,
      bundleDiscountAmountPaise: 0,
      offerDiscountAmountPaise: 11985,
      gstAmountPaise: 12225,
      totalAmountPaise: 80140, // ₹801.40
    });

    // Assign worker
    dataStore.assignTechnician(testBooking.id, 'usr-tech-001');
  });

  it('F-1: creates payment intent with stub UPI URI and QR data matching booking total', async () => {
    const req = createMockReq('/api/v1/payments/intents', 'POST', {
      authorization: `Bearer ${customerToken}`,
      'idempotency-key': 'idem-pay-001',
    });
    const res = await routeRequest(req, {
      bookingId: testBooking.id,
      amountPaise: 80140,
    });

    expect(res.ok).toBe(true);
    expect(res.payment).toBeDefined();
    expect(res.payment.bookingId).toBe(testBooking.id);
    expect(res.payment.status).toBe('PENDING');
    expect(res.payment.amountPaise).toBe(80140);
    expect(res.payment.gatewayOrderId).toMatch(/^order_/);
    expect(res.payment.upiIntentUri).toContain('easyhicare.ops@icici');
    expect(res.payment.upiIntentUri).toContain('am=801.40');
    expect(res.payment.qrDataString).toBe(res.payment.upiIntentUri);

    // Verify 15/55/30 split calculation
    expect(res.payment.splitPlatformPaise).toBe(Math.round(80140 * 0.15));
    expect(res.payment.splitWorkerPaise).toBe(Math.round(80140 * 0.55));
    expect(
      res.payment.splitPlatformPaise + res.payment.splitWorkerPaise + res.payment.splitAgencyPaise
    ).toBe(80140);
  });

  it('F-2: rejects payment intent creation when client attempts to forge or tamper amount', async () => {
    const req = createMockReq('/api/v1/payments/intents', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });
    await expect(
      routeRequest(req, {
        bookingId: testBooking.id,
        amountPaise: 10000, // Client tampered ₹100 instead of ₹801.40
      })
    ).rejects.toThrow(/AMOUNT_MISMATCH/);
  });

  it('F-3: captures payment via gateway webhook and rejects replay without duplicate ledger rows', async () => {
    // 1. Create intent
    const intentReq = createMockReq('/api/v1/payments/intents', 'POST', {
      authorization: `Bearer ${customerToken}`,
    });
    const intentRes = await routeRequest(intentReq, {
      bookingId: testBooking.id,
      amountPaise: 80140,
    });

    const initialLedger = dataStore.getAccountingLedger().length;

    // 2. Process webhook capture
    const webhookReq1 = createMockReq('/api/v1/payments/webhooks/razorpay', 'POST', {
      'x-razorpay-signature': 'sig_test_razorpay_mock_123',
    });
    const webhookRes1 = await routeRequest(webhookReq1, {
      event: 'payment.captured',
      orderId: intentRes.payment.gatewayOrderId,
      paymentId: 'pay_rzp_mock_999',
      amountPaise: 80140,
    });

    expect(webhookRes1.ok).toBe(true);
    expect(webhookRes1.captured).toBe(true);
    expect(webhookRes1.payment.status).toBe('CAPTURED');
    expect(webhookRes1.idempotentReplay).toBe(false);

    // Verify booking payment status updated
    const updatedBooking = dataStore.getBooking(testBooking.id);
    expect(updatedBooking.paymentStatus).toBe('CAPTURED');

    const ledgerAfterFirstCapture = dataStore.getAccountingLedger().length;
    expect(ledgerAfterFirstCapture).toBe(initialLedger + 4); // 1 debit + 3 credits

    // 3. Replay exact same webhook (Idempotency test)
    const webhookReq2 = createMockReq('/api/v1/payments/webhooks/razorpay', 'POST', {
      'x-razorpay-signature': 'sig_test_razorpay_mock_123',
    });
    const webhookRes2 = await routeRequest(webhookReq2, {
      event: 'payment.captured',
      orderId: intentRes.payment.gatewayOrderId,
      paymentId: 'pay_rzp_mock_999',
      amountPaise: 80140,
    });

    expect(webhookRes2.ok).toBe(true);
    expect(webhookRes2.idempotentReplay).toBe(true);

    // Ledger count must NOT increase on replay!
    const ledgerAfterReplay = dataStore.getAccountingLedger().length;
    expect(ledgerAfterReplay).toBe(ledgerAfterFirstCapture);
  });

  it('F-4: confirms cash payment by assigned worker and posts balanced double-entry ledger entries', async () => {
    const initialLedger = dataStore.getAccountingLedger().length;

    const req = createMockReq(`/api/v1/worker/jobs/${testBooking.id}/cash-confirm`, 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    const res = await routeRequest(req, {
      amountCollectedPaise: 80140,
    });

    expect(res.ok).toBe(true);
    expect(res.payment.status).toBe('CAPTURED');
    expect(res.payment.paymentMethod).toBe('CASH');

    const booking = dataStore.getBooking(testBooking.id);
    expect(booking.paymentStatus).toBe('CAPTURED');

    const newLedger = dataStore.getAccountingLedger();
    expect(newLedger.length).toBe(initialLedger + 4);

    // Verify ledger contains Debit to CASH_IN_HAND
    const cashEntry = newLedger.find(
      e => e.bookingId === testBooking.id && e.account === 'CASH_IN_HAND'
    );
    expect(cashEntry).toBeDefined();
    expect(cashEntry.entryType).toBe('DEBIT');
    expect(cashEntry.amountPaise).toBe(80140);
  });

  it('F-5: rejects cash confirmation from an unassigned worker', async () => {
    const req = createMockReq(`/api/v1/worker/jobs/${testBooking.id}/cash-confirm`, 'POST', {
      authorization: `Bearer ${otherWorkerToken}`,
    });
    await expect(
      routeRequest(req, {
        amountCollectedPaise: 80140,
      })
    ).rejects.toThrow(/FORBIDDEN_ROLE/);
  });

  it('F-6: verifies double-entry accounting ledger balance invariant (algebraic sum strictly equals 0)', async () => {
    const balance = dataStore.getLedgerSum();
    expect(balance.isBalanced).toBe(true);
    expect(balance.difference).toBe(0);
    expect(balance.totalDebits).toBe(balance.totalCredits);
  });

  it('F-7: accrues worker earnings on completion and allows instant payout with balance deduction', async () => {
    // 1. Customer submits review & worker verifies PIN to complete job
    dataStore.saveReview(testBooking.id, { customerId: 'usr-cust-001', rating: 5, comment: 'Excellent thorough pest extermination' });
    dataStore.verifyCompletionPin(testBooking.id, testBooking.completionPinPlain || '1666', {
      actorId: 'usr-tech-001',
      actorRole: 'WORKER',
    });

    // 2. Pay for the job
    dataStore.confirmCashPayment(testBooking.id, 'usr-tech-001', 80140);

    // 3. Query worker earnings
    const earnReq = createMockReq('/api/v1/worker/earnings', 'GET', {
      authorization: `Bearer ${workerToken}`,
    });
    const earnRes = await routeRequest(earnReq);

    expect(earnRes.ok).toBe(true);
    expect(earnRes.earnings.availableBalancePaise).toBeGreaterThan(0);
    const initialBalance = earnRes.earnings.availableBalancePaise;

    // 4. Request instant payout of ₹400 (40,000 paise)
    const payoutReq = createMockReq('/api/v1/worker/payouts/instant', 'POST', {
      authorization: `Bearer ${workerToken}`,
      'idempotency-key': 'idem-po-test-01',
    });
    const payoutRes = await routeRequest(payoutReq, {
      amountPaise: 40000,
      payoutMethod: 'UPI',
    });

    expect(payoutRes.ok).toBe(true);
    expect(payoutRes.payout.status).toBe('SETTLED');
    expect(payoutRes.payout.utr).toMatch(/^UTR-IMPS-/);

    // 5. Query updated balance
    const updatedEarnReq = createMockReq('/api/v1/worker/earnings', 'GET', {
      authorization: `Bearer ${workerToken}`,
    });
    const updatedEarnRes = await routeRequest(updatedEarnReq);

    expect(updatedEarnRes.earnings.availableBalancePaise).toBe(initialBalance - 40000);
  });

  it('F-8: rejects instant payout request that exceeds available balance', async () => {
    const req = createMockReq('/api/v1/worker/payouts/instant', 'POST', {
      authorization: `Bearer ${workerToken}`,
    });
    await expect(
      routeRequest(req, {
        amountPaise: 999999999, // Unreasonable amount exceeding available balance
        payoutMethod: 'UPI',
      })
    ).rejects.toThrow(/INSUFFICIENT_BALANCE/);
  });

  it('F-9: admin dispatches agency settlement with generated UTR', async () => {
    const req = createMockReq('/api/v1/admin/settlements/disburse', 'POST', {
      authorization: `Bearer ${adminToken}`,
    });
    const res = await routeRequest(req, {
      settlementId: 'as-002', // Apex Pest Bangalore
    });

    expect(res.ok).toBe(true);
    expect(res.settlement.status).toBe('DISBURSED');
    expect(res.settlement.utr).toMatch(/^UTR-RAZORPAYX-/);
  });

  it('F-10: generates tax receipt with 18% GST breakdown and warranty certificate', async () => {
    // Confirm payment first
    const payRes = dataStore.confirmCashPayment(testBooking.id, 'usr-tech-001', 80140);

    const receiptReq = createMockReq(`/api/v1/payments/${payRes.payment.id}/receipt`, 'GET', {
      authorization: `Bearer ${customerToken}`,
    });
    const receiptRes = await routeRequest(receiptReq);

    expect(receiptRes.ok).toBe(true);
    expect(receiptRes.receipt.receiptNo).toMatch(/^INV-2026-/);
    expect(receiptRes.receipt.warrantyCertificateNo).toMatch(/^WC-2026-/);
    expect(receiptRes.receipt.taxBreakdown.gstRatePercent).toBe(18);
    expect(receiptRes.receipt.taxBreakdown.cgstPaise + receiptRes.receipt.taxBreakdown.sgstPaise).toBeGreaterThan(0);
  });

  it('F-11: admin refunds payment with double-entry ledger reversal and balance preservation', async () => {
    const payRes = dataStore.confirmCashPayment(testBooking.id, 'usr-tech-001', 80140);
    const balanceBeforeRefund = dataStore.getLedgerSum();
    expect(balanceBeforeRefund.isBalanced).toBe(true);

    const refundReq = createMockReq(`/api/v1/payments/${payRes.payment.id}/refund`, 'POST', {
      authorization: `Bearer ${adminToken}`,
    });
    const refundRes = await routeRequest(refundReq, {
      reason: 'Customer cancelled after inspection',
    });

    expect(refundRes.ok).toBe(true);
    expect(refundRes.refund.payment.status).toBe('REFUNDED');

    // Double-entry ledger must remain balanced after refund reversal!
    const balanceAfterRefund = dataStore.getLedgerSum();
    expect(balanceAfterRefund.isBalanced).toBe(true);
    expect(balanceAfterRefund.difference).toBe(0);
  });
});
