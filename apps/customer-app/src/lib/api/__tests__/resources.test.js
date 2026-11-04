import { describe, it, expect } from 'vitest';
import { api, auth, customers, bookings, worker, agency, payments, admin, httpClient } from '@pest-free/api-client';

describe('Phase J: API Client v2 Resource Modules', () => {
  it('exports universal api namespace and individual resource modules', () => {
    expect(api).toBeDefined();
    expect(api.auth).toBe(auth);
    expect(api.customers).toBe(customers);
    expect(api.bookings).toBe(bookings);
    expect(api.worker).toBe(worker);
    expect(api.agency).toBe(agency);
    expect(api.payments).toBe(payments);
    expect(api.admin).toBe(admin);
  });

  it('exposes expected auth resource methods', () => {
    expect(typeof auth.requestCustomerOtp).toBe('function');
    expect(typeof auth.verifyCustomerOtp).toBe('function');
    expect(typeof auth.workerLogin).toBe('function');
    expect(typeof auth.agencyLogin).toBe('function');
    expect(typeof auth.adminLogin).toBe('function');
    expect(typeof auth.getMe).toBe('function');
    expect(typeof auth.logout).toBe('function');
  });

  it('exposes expected booking resource methods', () => {
    expect(typeof bookings.create).toBe('function');
    expect(typeof bookings.getById).toBe('function');
    expect(typeof bookings.getTimeline).toBe('function');
    expect(typeof bookings.cancel).toBe('function');
    expect(typeof bookings.getStartOtp).toBe('function');
    expect(typeof bookings.getCompletionPin).toBe('function');
    expect(typeof bookings.submitReview).toBe('function');
  });

  it('exposes expected worker resource methods', () => {
    expect(typeof worker.acceptJob).toBe('function');
    expect(typeof worker.declineJob).toBe('function');
    expect(typeof worker.arrive).toBe('function');
    expect(typeof worker.startTreatment).toBe('function');
    expect(typeof worker.submitChecklist).toBe('function');
    expect(typeof worker.completeWork).toBe('function');
    expect(typeof worker.completeJob).toBe('function');
    expect(typeof worker.confirmCash).toBe('function');
    expect(typeof worker.requestInstantPayout).toBe('function');
    expect(typeof worker.getEarnings).toBe('function');
    expect(typeof worker.sendTelemetry).toBe('function');
  });

  it('exposes expected agency resource methods', () => {
    expect(typeof agency.getBookings).toBe('function');
    expect(typeof agency.approveBooking).toBe('function');
    expect(typeof agency.releaseContact).toBe('function');
    expect(typeof agency.getKycApplications).toBe('function');
    expect(typeof agency.approveKyc).toBe('function');
    expect(typeof agency.rejectKyc).toBe('function');
    expect(typeof agency.getServices).toBe('function');
    expect(typeof agency.updateService).toBe('function');
    expect(typeof agency.resetServices).toBe('function');
  });

  it('exposes expected admin resource methods', () => {
    expect(typeof admin.getConfig).toBe('function');
    expect(typeof admin.updateConfig).toBe('function');
    expect(typeof admin.getPublicConfig).toBe('function');
    expect(typeof admin.revealPii).toBe('function');
    expect(typeof admin.getDisputes).toBe('function');
    expect(typeof admin.resolveDispute).toBe('function');
    expect(typeof admin.getAuditLogs).toBe('function');
    expect(typeof admin.exportAuditLogs).toBe('function');
    expect(typeof admin.getTelemetryOverview).toBe('function');
    expect(typeof admin.getServices).toBe('function');
    expect(typeof admin.disburseSettlement).toBe('function');
  });

  it('allows setting and clearing token on httpClient', () => {
    expect(httpClient.getAuthToken()).toBeNull();
    httpClient.setAuthToken('test-token-jwt-123');
    expect(httpClient.getAuthToken()).toBe('test-token-jwt-123');
    httpClient.clearAuthToken();
    expect(httpClient.getAuthToken()).toBeNull();
  });
});

