import { httpClient } from './http.js';

export const auth = {
  requestCustomerOtp(phone) {
    return httpClient.post('/auth/customer/otp', { phone });
  },
  verifyCustomerOtp(phone, otp, extra = {}) {
    return httpClient.post('/auth/customer/verify', { phone, otp, ...extra });
  },
  workerLogin(phone, password) {
    return httpClient.post('/auth/worker/login', { phone, password });
  },
  registerWorker(data) {
    return httpClient.post('/auth/worker/register', data);
  },
  getWorkerApplicationStatus(phone) {
    return httpClient.get(`/auth/worker/application-status?phone=${encodeURIComponent(phone)}`);
  },
  requestWorkerOtp(phone) {
    return httpClient.post('/auth/worker/otp', { phone });
  },
  verifyWorkerOtp(phone, otp) {
    return httpClient.post('/auth/worker/verify-otp', { phone, otp });
  },
  resolveAgencyCode(code) {
    return httpClient.get(`/agencies/resolve-code/${encodeURIComponent(code)}`);
  },
  agencyLogin(email, password) {
    return httpClient.post('/auth/agency/login', { email, password });
  },
  registerAgency(data) {
    return httpClient.post('/auth/agency/register', data);
  },
  getAgencyApplicationStatus(query = {}) {
    const qs = new URLSearchParams(query).toString();
    return httpClient.get(`/auth/agency/application-status${qs ? `?${qs}` : ''}`);
  },
  requestAgencyOtp(phone) {
    return httpClient.post('/auth/agency/otp', { phone });
  },
  verifyAgencyOtp(phone, otp) {
    return httpClient.post('/auth/agency/verify-otp', { phone, otp });
  },
  adminLogin(email, password, totpKey = null) {
    return httpClient.post('/auth/admin/login', { email, password, totpKey });
  },
  getMe() {
    return httpClient.get('/auth/me');
  },
  logout(refreshToken = null) {
    return httpClient.post('/auth/logout', { refreshToken });
  },
};

export const customers = {
  getProfile() {
    return httpClient.get('/customers/me');
  },
  updateProfile(data) {
    return httpClient.patch('/customers/me', data);
  },
  getAddresses() {
    return httpClient.get('/customers/me/addresses');
  },
  addAddress(addressData) {
    return httpClient.post('/customers/me/addresses', addressData);
  },
};

export const bookings = {
  create(payload, options = {}) {
    return httpClient.post('/bookings', payload, options);
  },
  getById(id) {
    return httpClient.get(`/bookings/${id}`);
  },
  getTimeline(id) {
    return httpClient.get(`/bookings/${id}/timeline`);
  },
  cancel(id, reason = 'Customer cancelled') {
    return httpClient.post(`/bookings/${id}/cancel`, { reason });
  },
  getStartOtp(id) {
    return httpClient.get(`/bookings/${id}/otp`);
  },
  getCompletionPin(id) {
    return httpClient.get(`/bookings/${id}/completion-pin`);
  },
  submitReview(id, rating, comment = '') {
    return httpClient.post(`/bookings/${id}/reviews`, { rating: Number(rating), comment });
  },
};

export const worker = {
  acceptJob(id) {
    return httpClient.post(`/worker/jobs/${id}/accept`);
  },
  declineJob(id, reason = 'Technician unavailable') {
    return httpClient.post(`/worker/jobs/${id}/decline`, { reason });
  },
  arrive(id, workerCoordinates) {
    return httpClient.post(`/worker/jobs/${id}/arrive`, { workerCoordinates });
  },
  startTreatment(id, otp) {
    return httpClient.post(`/worker/jobs/${id}/start`, { otp });
  },
  submitChecklist(id, checklist) {
    return httpClient.post(`/worker/jobs/${id}/checklist`, checklist);
  },
  completeWork(id) {
    return httpClient.post(`/worker/jobs/${id}/complete-work`);
  },
  completeJob(id, pin, afterPhotoDataUrl) {
    return httpClient.post(`/worker/jobs/${id}/complete`, { pin, afterPhotoDataUrl });
  },
  confirmCash(id, amountCollectedPaise) {
    return httpClient.post(`/worker/jobs/${id}/cash-confirm`, { amountCollectedPaise });
  },
  requestInstantPayout(amountPaise, payoutMethod = 'UPI') {
    return httpClient.post('/worker/payouts/instant', { amountPaise, payoutMethod });
  },
  getEarnings() {
    return httpClient.get('/worker/earnings');
  },
  sendTelemetry(ping) {
    return httpClient.post('/worker/telemetry', ping);
  },
  sendEmergency(data) {
    return httpClient.post('/worker/emergency', data);
  },
};

export const agency = {
  getBookings() {
    return httpClient.get('/agency/bookings');
  },
  approveBooking(id, workerId) {
    return httpClient.post(`/agency/bookings/${id}/approve`, { workerId });
  },
  releaseContact(id) {
    return httpClient.post(`/agency/bookings/${id}/release-contact`);
  },
  getKycApplications() {
    return httpClient.get('/agency/kyc/applications');
  },
  approveKyc(id) {
    return httpClient.post(`/agency/kyc/applications/${id}/approve`);
  },
  rejectKyc(id, reason) {
    return httpClient.post(`/agency/kyc/applications/${id}/reject`, { reason });
  },
  getServices() {
    return httpClient.get('/agency/services');
  },
  updateService(id, data) {
    return httpClient.patch(`/agency/services/${id}`, data);
  },
  resetServices() {
    return httpClient.post('/agency/services/reset');
  },
  getWorkers() {
    return httpClient.get('/agency/workers');
  },
};

export const payments = {
  createIntent(bookingId, amountPaise) {
    return httpClient.post('/payments/intents', { bookingId, amountPaise });
  },
  getReceipt(id) {
    return httpClient.get(`/payments/${id}/receipt`);
  },
};

export const admin = {
  getConfig() {
    return httpClient.get('/admin/config');
  },
  updateConfig(key, value, description) {
    return httpClient.patch('/admin/config', { key, value, description });
  },
  getPublicConfig() {
    return httpClient.get('/config/public');
  },
  revealPii(targetUserId, reason, stepUpCode) {
    return httpClient.post('/admin/pii/reveal', { targetUserId, reason, stepUpCode });
  },
  getDisputes(status) {
    return httpClient.get('/admin/disputes' + (status ? `?status=${status}` : ''));
  },
  resolveDispute(id, resolution) {
    return httpClient.post(`/admin/disputes/${id}/resolve`, resolution);
  },
  getAuditLogs(query = {}) {
    const qs = new URLSearchParams(query).toString();
    return httpClient.get('/admin/audit-logs' + (qs ? `?${qs}` : ''));
  },
  exportAuditLogs() {
    return httpClient.get('/admin/audit-logs/export');
  },
  getTelemetryOverview() {
    return httpClient.get('/admin/telemetry/overview');
  },
  getServices() {
    return httpClient.get('/admin/services');
  },
  disburseSettlement(settlementId) {
    return httpClient.post('/admin/settlements/disburse', { settlementId });
  },
  getAgencyApplications() {
    return httpClient.get('/admin/agencies/applications');
  },
  approveAgencyApplication(id) {
    return httpClient.post(`/admin/agencies/${id}/approve`);
  },
  rejectAgencyApplication(id, reason) {
    return httpClient.post(`/admin/agencies/${id}/reject`, { reason });
  },
  verifyTechnicianKyc(id, decision, reason = null) {
    return httpClient.post(`/admin/technicians/kyc/${id}/verify`, { decision, reason });
  },
};

export const api = {
  auth,
  customers,
  bookings,
  worker,
  agency,
  payments,
  admin,
};

export default api;

