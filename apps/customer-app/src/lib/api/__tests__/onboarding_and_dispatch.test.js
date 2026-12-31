import { describe, it, expect } from 'vitest';
import { routeRequest } from '../../../../../api/src/router.js';
import { allocateTechnicianForSlot } from '../../../../../../packages/shared-utils/booking.js';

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

describe('Slot-Based Technician Allocation Engine (3 Tiers)', () => {
  const workers = [
    {
      id: 'w-busy-near',
      name: 'Vikram Busy',
      lat: 12.9716,
      lng: 77.5946,
      activeLoad: 2,
      completedJobsCount: 40,
      status: 'On-Duty · Active Job',
      rating: 4.9,
      kycVerified: true,
      available: true,
    },
    {
      id: 'w-free-far',
      name: 'Arjun Free Far',
      lat: 13.0600,
      lng: 77.7200,
      activeLoad: 0,
      completedJobsCount: 95,
      status: 'Available · Standby',
      rating: 4.95,
      kycVerified: true,
      available: true,
    },
    {
      id: 'w-free-near',
      name: 'Anita Free Near',
      lat: 12.9722,
      lng: 77.5955,
      activeLoad: 0,
      completedJobsCount: 60,
      status: 'Available · Standby',
      rating: 4.85,
      kycVerified: true,
      available: true,
    },
    {
      id: 'w-least-working',
      name: 'Karthik Least Working',
      lat: 13.0100,
      lng: 77.6500,
      activeLoad: 0,
      completedJobsCount: 6,
      status: 'Available · Standby',
      rating: 4.7,
      kycVerified: true,
      available: true,
    },
  ];

  it('Tier 1 (<=4h slot): selects FREE + NEAREST technician', () => {
    const res = allocateTechnicianForSlot(workers, {
      time: 'Today, 4:00 PM',
      hoursUntilSlot: 1.5,
      coords: { lat: 12.9719, lng: 77.5950 },
    });
    expect(res.strategy).toBe('IMMEDIATE_FREE_NEAREST');
    expect(res.recommendedWorker.id).toBe('w-free-near');
  });

  it('Tier 2 (slot later same day with buffer): selects highest-rated FREE technician', () => {
    const res = allocateTechnicianForSlot(workers, {
      time: 'Today, 9:00 PM',
      hoursUntilSlot: 6.5,
      coords: { lat: 12.9719, lng: 77.5950 },
    });
    expect(res.strategy).toBe('SLOT_HAS_TIME_FREE');
    expect(res.recommendedWorker.isFree).toBe(true);
    expect(res.recommendedWorker.id).toBe('w-free-far');
  });

  it('Tier 3 (delayed 1-2+ days): selects LEAST WORKING technician to balance slots', () => {
    const res = allocateTechnicianForSlot(workers, {
      time: 'Tomorrow, 10:00 AM',
      day: 'tomorrow',
      coords: { lat: 12.9719, lng: 77.5950 },
    });
    expect(res.strategy).toBe('DELAYED_WORKLOAD_BALANCE');
    expect(res.recommendedWorker.id).toBe('w-least-working');
  });
});

describe('Dynamic Customer Checkout OTP + Agency & Technician Dual-KYC Flow', () => {
  const customerPhone = '+919899887766';
  const agencyPhone = '+919766554433';
  const agencyEmail = 'ops@breezepest.in';
  const techPhone = '+919655443322';
  let adminToken = '';
  let agencyAppId = '';
  let agencyUniqueCode = '';
  let agencyToken = '';
  let techAppId = '';

  it('persists Name and Email when verifying customer checkout OTP', async () => {
    const otpReq = createMockReq('/api/v1/auth/customer/otp', 'POST');
    const otpRes = await routeRequest(otpReq, { phone: customerPhone });
    expect(otpRes.ok).toBe(true);

    const verifyReq = createMockReq('/api/v1/auth/customer/verify', 'POST');
    const verifyRes = await routeRequest(verifyReq, {
      phone: customerPhone,
      otp: otpRes.demoOtp,
      name: 'Riya Deshmukh',
      email: 'riya.deshmukh@example.com',
    });

    expect(verifyRes.ok).toBe(true);
    expect(verifyRes.token).toBeTruthy();
    expect(verifyRes.user.profile.fullName).toBe('Riya Deshmukh');
    expect(verifyRes.user.email).toBe('riya.deshmukh@example.com');
  });

  it('registers new agency with GSTIN/Reg ID, blocks OTP before approval, then Admin approves + sends SMS & Email + issues Unique Code', async () => {
    const regReq = createMockReq('/api/v1/auth/agency/register', 'POST');
    const regRes = await routeRequest(regReq, {
      agencyName: 'BreezeShield Pest Labs',
      ownerName: 'Harsha Vardhan',
      gstNumber: '29AAACB9999K1Z5',
      registrationId: 'CIB-KA-99887',
      city: 'Bangalore',
      phone: agencyPhone,
      email: agencyEmail,
    });
    expect(regRes.ok).toBe(true);
    agencyAppId = regRes.application.id;
    expect(regRes.application.status).toBe('Pending Review');

    // Agency cannot login via OTP before admin approval
    const blockedOtpReq = createMockReq('/api/v1/auth/agency/otp', 'POST');
    await expect(routeRequest(blockedOtpReq, { phone: agencyPhone })).rejects.toThrow(/awaiting/i);

    // Admin signs in & approves agency
    const adminLoginReq = createMockReq('/api/v1/auth/admin/login', 'POST');
    const adminLoginRes = await routeRequest(adminLoginReq, {
      email: 'admin@easyhicare.com',
      password: 'adminpassword',
      totp: '123456',
    });
    adminToken = adminLoginRes.token;
    expect(adminToken).toBeTruthy();

    const approveReq = createMockReq(`/api/v1/admin/agencies/${agencyAppId}/approve`, 'POST', {
      authorization: `Bearer ${adminToken}`,
    });
    const approveRes = await routeRequest(approveReq, {});
    expect(approveRes.ok).toBe(true);
    agencyUniqueCode = approveRes.application.uniqueRegistrationCode;
    expect(agencyUniqueCode).toMatch(/^EHC-AGY-/);
    expect(approveRes.notifications.some(n => n.channel === 'SMS' && n.message.includes(agencyUniqueCode))).toBe(true);
    expect(approveRes.notifications.some(n => n.channel === 'EMAIL' && n.message.includes(agencyUniqueCode))).toBe(true);

    // Now agency can sign in with Mobile Number + OTP
    const agOtpReq = createMockReq('/api/v1/auth/agency/otp', 'POST');
    const agOtpRes = await routeRequest(agOtpReq, { phone: agencyPhone });
    expect(agOtpRes.ok).toBe(true);

    const agVerifyReq = createMockReq('/api/v1/auth/agency/verify-otp', 'POST');
    const agVerifyRes = await routeRequest(agVerifyReq, {
      phone: agencyPhone,
      otp: agOtpRes.demoOtp,
    });
    expect(agVerifyRes.ok).toBe(true);
    agencyToken = agVerifyRes.token;
    expect(agVerifyRes.user.agency.uniqueRegistrationCode).toBe(agencyUniqueCode);
  });

  it('auto-maps technician via unique agency code and unlocks login only after BOTH Agency & Admin KYC approval', async () => {
    const resolveReq = createMockReq(`/api/v1/agencies/resolve-code/${agencyUniqueCode}`, 'GET');
    const resolveRes = await routeRequest(resolveReq);
    expect(resolveRes.ok).toBe(true);
    expect(resolveRes.agency.name).toBe('BreezeShield Pest Labs');

    const regReq = createMockReq('/api/v1/auth/worker/register', 'POST');
    const regRes = await routeRequest(regReq, {
      fullName: 'Nikhil Rao',
      phone: techPhone,
      email: 'nikhil.rao@breezepest.in',
      city: 'Bangalore',
      specialization: 'General Pest Control',
      experience: '3 Years',
      pin: '4321',
      agencyCode: agencyUniqueCode,
      aadhaarLast4: '4321',
      panLast4: 'ABCDE1234F',
      pestLicense: 'CIB-TECH-5511',
      documentNames: ['aadhaar_front.pdf', 'cib_permit.pdf'],
    });
    expect(regRes.ok).toBe(true);
    techAppId = regRes.application.id;
    expect(regRes.application.agencyApprovalStatus).toBe('PENDING');
    expect(regRes.application.adminKycStatus).toBe('PENDING');

    // Technician OTP login blocked while pending
    const blockedReq = createMockReq('/api/v1/auth/worker/otp', 'POST');
    await expect(routeRequest(blockedReq, { phone: techPhone })).rejects.toThrow();

    // Step A: Agency approves technician
    const agApproveReq = createMockReq(`/api/v1/agency/kyc/applications/${techAppId}/approve`, 'POST', {
      authorization: `Bearer ${agencyToken}`,
    });
    const agApproveRes = await routeRequest(agApproveReq, {});
    expect(agApproveRes.ok).toBe(true);
    expect(agApproveRes.application.agencyApprovalStatus).toBe('APPROVED');
    expect(agApproveRes.application.adminKycStatus).toBe('PENDING');

    // Still blocked until Admin KYC verifies!
    await expect(routeRequest(createMockReq('/api/v1/auth/worker/otp', 'POST'), { phone: techPhone })).rejects.toThrow();

    // Step B: Admin KYC approves technician
    const adminVerifyReq = createMockReq(`/api/v1/admin/technicians/kyc/${techAppId}/verify`, 'POST', {
      authorization: `Bearer ${adminToken}`,
    });
    const adminVerifyRes = await routeRequest(adminVerifyReq, { decision: 'APPROVED' });
    expect(adminVerifyRes.ok).toBe(true);
    expect(adminVerifyRes.application.adminKycStatus).toBe('APPROVED');
    expect(adminVerifyRes.application.status).toBe('APPROVED');

    // Now technician can sign in via Mobile OTP & appears in Agency fleet
    const techOtpRes = await routeRequest(createMockReq('/api/v1/auth/worker/otp', 'POST'), { phone: techPhone });
    expect(techOtpRes.ok).toBe(true);
    const techVerifyRes = await routeRequest(createMockReq('/api/v1/auth/worker/verify-otp', 'POST'), {
      phone: techPhone,
      otp: techOtpRes.demoOtp,
    });
    expect(techVerifyRes.ok).toBe(true);
    expect(techVerifyRes.user.technician.name).toBe('Nikhil Rao');
    expect(techVerifyRes.user.technician.agencyCode).toBe(agencyUniqueCode);
  });
});
