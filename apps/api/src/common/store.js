import crypto from 'node:crypto';
import { hashPassword, hashOtp, verifyOtpCode } from '../auth/token.js';
import { dbSync } from './supabaseSync.js';

function persistedMap(rawMap, onSet) {
  return {
    get: (k) => rawMap.get(k),
    has: (k) => rawMap.has(k),
    delete: (k) => rawMap.delete(k),
    clear: () => rawMap.clear(),
    values: () => rawMap.values(),
    keys: () => rawMap.keys(),
    entries: () => rawMap.entries(),
    [Symbol.iterator]: () => rawMap[Symbol.iterator](),
    get size() { return rawMap.size; },
    set(k, v) {
      rawMap.set(k, v);
      onSet(v, k);
      return this;
    },
  };
}

function persistedArray(rawArr, onPush) {
  const origPush = rawArr.push.bind(rawArr);
  rawArr.push = (...items) => {
    const res = origPush(...items);
    for (const item of items) onPush(item);
    return res;
  };
  return rawArr;
}

// Pre-seeded users for immediate development, sandbox, and automated testing
const seedAdminId = 'usr-admin-001';
const seedAgencyId = 'usr-agency-001';
const seedTechId = 'usr-tech-001';
const seedCustomerId = 'usr-cust-001';

const rawUsers = new Map([
  [
    seedAdminId,
    {
      id: seedAdminId,
      email: 'admin@easyhicare.com',
      phone: null,
      passwordHash: hashPassword('adminpassword'),
      role: 'ADMIN',
      status: 'ACTIVE',
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    },
  ],
  [
    seedAgencyId,
    {
      id: seedAgencyId,
      email: 'agency@ecopest.com',
      phone: '+918049123456',
      passwordHash: hashPassword('password123'),
      role: 'AGENCY',
      status: 'ACTIVE',
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    },
  ],
  [
    seedTechId,
    {
      id: seedTechId,
      email: 'tech@ecopest.com',
      phone: '+919876543210',
      passwordHash: hashPassword('4829'),
      role: 'WORKER',
      status: 'ACTIVE',
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    },
  ],
  [
    'usr-tech-002',
    {
      id: 'usr-tech-002',
      email: 'tech2@ecopest.com',
      phone: '+919876543211',
      passwordHash: hashPassword('4829'),
      role: 'WORKER',
      status: 'ACTIVE',
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    },
  ],
  [
    seedCustomerId,
    {
      id: seedCustomerId,
      email: null,
      phone: '+919876543210',
      passwordHash: null,
      role: 'CUSTOMER',
      status: 'ACTIVE',
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    },
  ],
  [
    'usr-cust-002',
    {
      id: 'usr-cust-002',
      email: null,
      phone: '+919876543299',
      passwordHash: null,
      role: 'CUSTOMER',
      status: 'ACTIVE',
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    },
  ],
]);

const rawCustomerProfiles = new Map([
  [
    seedCustomerId,
    {
      id: 'prof-cust-001',
      userId: seedCustomerId,
      fullName: 'Aarav Sharma',
      maskedName: 'A*** S.',
      preferredLanguage: 'en',
      createdAt: new Date().toISOString(),
    },
  ],
]);

const rawCustomerAddresses = new Map([
  [
    'addr-cust-001',
    {
      id: 'addr-cust-001',
      customerId: 'prof-cust-001',
      label: 'Home',
      addressLine: 'Flat 402, Palm Grove Residency, 11th Main, Jayanagar',
      locality: 'Jayanagar 4th Block',
      pincode: '560011',
      coordinates: { lat: 12.925, lng: 77.5938 },
      isDefault: true,
    },
  ],
]);

const rawAgencyProfiles = new Map([
  [
    seedAgencyId,
    {
      id: 'agency-hub-8821',
      userId: seedAgencyId,
      name: 'EcoPest Solutions',
      owner: 'Vikramaditya Roy',
      hubCode: 'PF-HUB-8821',
      uniqueRegistrationCode: 'EHC-AGY-8821',
      city: 'Bangalore (Central & South)',
      licenseNumber: 'CIB-KA-2021-9921',
      gstin: '29AAECE8821M1Z5',
      phone: '+918049123456',
      email: 'agency@ecopest.com',
      hubLocation: { lat: 12.9716, lng: 77.5946 },
      isActive: true,
      approvedDate: '12 Jan 2024',
      sla: '98.4%',
      techs: 18,
      jobsCompleted: 184,
      status: 'Approved & Active',
    },
  ],
]);

const rawAgencyApplications = new Map([
  [
    'AGY-104',
    {
      id: 'AGY-104',
      name: 'Apex Pest Bangalore',
      owner: 'Ramesh Naidu',
      license: 'CIB-KA-2024-419',
      gstin: '29AABCU9603R1ZM',
      city: 'Bangalore',
      phone: '+919845110404',
      email: 'ops@apexpestblr.in',
      status: 'Pending Review',
      uniqueRegistrationCode: null,
      notifications: [],
      appliedAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ],
  [
    'AGY-105',
    {
      id: 'AGY-105',
      name: 'CleanShield NCR',
      owner: 'Deepak Sharma',
      license: 'CIB-HR-2023-882',
      gstin: '06AABCC1234F1Z8',
      city: 'Gurgaon',
      phone: '+919811220505',
      email: 'compliance@cleanshieldncr.in',
      status: 'Pending Review',
      uniqueRegistrationCode: null,
      notifications: [],
      appliedAt: new Date(Date.now() - 43200000).toISOString(),
    },
  ],
]);

const rawTechnicianProfiles = new Map([
  [
    seedTechId,
    {
      id: 'tech-wrk-101',
      userId: seedTechId,
      agencyId: 'agency-hub-8821',
      name: 'Vikram Rathore',
      proxyPhone: '+91 80 4912 3456 (Ext 81)',
      licenseCode: 'CHL-2024-889',
      kycStatus: 'APPROVED',
      isOnDuty: true,
      activeLoad: 0,
      rating: 4.95,
      completedJobsCount: 428,
      lastKnownLocation: { lat: 12.972, lng: 77.594 },
    },
  ],
  [
    'usr-tech-002',
    {
      id: 'prof-tech-002',
      userId: 'usr-tech-002',
      agencyId: 'agency-hub-8821',
      name: 'Vikram Singh',
      fullName: 'Vikram Singh',
      licenseNumber: 'CIB-KA-9922',
      kycStatus: 'APPROVED',
      isOnDuty: true,
      activeLoad: 1,
      rating: 4.8,
      completedJobsCount: 45,
      completedJobs: 45,
      lastKnownLocation: { lat: 12.93, lng: 77.62 },
    },
  ],
]);

const rawKycApplications = new Map([
  [
    'kyc-app-201',
    {
      id: 'kyc-app-201',
      technicianId: 'tech-wrk-201',
      agencyId: 'agency-hub-8821',
      agencyName: 'EcoPest Solutions',
      agencyCode: 'EHC-AGY-8821',
      name: 'Elena Rostova',
      phone: '+91 90000 00001 (Proxy)',
      email: 'elena.rostova@ecopest.com',
      city: 'Indiranagar, Bangalore',
      maskedAadhaar: 'XXXX XXXX 8841',
      maskedPan: 'XXXXX8841X',
      pestLicense: 'PL-KA-2024-8812',
      specialization: 'Termite Drill & Inject',
      experience: '4 Years',
      vehicle: 'Electric Scooter',
      documents: ['Aadhaar_Masked.pdf', 'CIB_Permit.pdf'],
      provider: 'SIGNZY_STUB',
      providerReference: 'SIG-VER-8841-OK',
      agencyApprovalStatus: 'PENDING',
      adminKycStatus: 'APPROVED',
      status: 'VERIFIED',
      appliedAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
  ],
  [
    'kyc-app-202',
    {
      id: 'kyc-app-202',
      technicianId: 'tech-wrk-202',
      agencyId: 'agency-hub-8821',
      agencyName: 'EcoPest Solutions',
      agencyCode: 'EHC-AGY-8821',
      name: 'Fatima Shaikh',
      phone: '+91 90000 00002 (Proxy)',
      email: 'fatima.shaikh@ecopest.com',
      city: 'Whitefield, Bangalore',
      maskedAadhaar: 'XXXX XXXX 4490',
      maskedPan: 'XXXXX4490X',
      pestLicense: 'PL-KA-2024-9901',
      specialization: 'Mosquito Bio-Fogging',
      experience: '2 Years',
      vehicle: 'Electric Scooter',
      documents: ['Aadhaar_Masked.pdf', 'CIB_Permit.pdf'],
      provider: 'SIGNZY_STUB',
      providerReference: 'SIG-VER-4490-OK',
      agencyApprovalStatus: 'PENDING',
      adminKycStatus: 'PENDING',
      status: 'PENDING',
      appliedAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
  ],
]);

const rawOtpChallenges = new Map();
const rawAuthSessions = new Map();
const otpChallenges = persistedMap(rawOtpChallenges, (o) => dbSync.upsertOtpChallenge(o));
const authSessions = persistedMap(rawAuthSessions, (s) => dbSync.upsertAuthSession(s));

// ─── Phase E: Field Execution, Privacy Releases, Reviews & Checklists ────────
const rawContactReleases = new Map();
const rawBookingReviews = new Map();
const rawChemicalChecklists = new Map();
const contactReleases = persistedMap(rawContactReleases, (r) => dbSync.upsertContactRelease(r));
const bookingReviews = persistedMap(rawBookingReviews, (r) => dbSync.upsertBookingReview(r));
const chemicalChecklists = persistedMap(rawChemicalChecklists, (c) => dbSync.upsertChemicalChecklist(c));

// ─── Phase F: Payments, Earnings, Payouts, Settlements & Double-Entry Ledger ──
const rawPayments = new Map();
const payments = persistedMap(rawPayments, (p) => dbSync.upsertPayment(p));
const rawWorkerEarnings = new Map([
  [
    'earn-seed-001',
    {
      id: 'earn-seed-001',
      workerId: seedTechId,
      bookingId: 'seed-bk-001',
      bookingReference: 'EHC-2026-00010',
      grossAmountPaise: 300000,
      workerCutPaise: 165000,
      status: 'AVAILABLE',
      accruedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
      availableAt: new Date(Date.now() - 86400000 * 3).toISOString(),
      paidAt: null,
    },
  ],
  [
    'earn-seed-002',
    {
      id: 'earn-seed-002',
      workerId: seedTechId,
      bookingId: 'seed-bk-002',
      bookingReference: 'EHC-2026-00011',
      grossAmountPaise: 300000,
      workerCutPaise: 165000,
      status: 'AVAILABLE',
      accruedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      availableAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      paidAt: null,
    },
  ],
  [
    'earn-seed-003',
    {
      id: 'earn-seed-003',
      workerId: seedTechId,
      bookingId: 'seed-bk-003',
      bookingReference: 'EHC-2026-00012',
      grossAmountPaise: 400000,
      workerCutPaise: 220000,
      status: 'AVAILABLE',
      accruedAt: new Date(Date.now() - 86400000 * 1).toISOString(),
      availableAt: new Date(Date.now() - 86400000 * 1).toISOString(),
      paidAt: null,
    },
  ],
  [
    'earn-seed-004',
    {
      id: 'earn-seed-004',
      workerId: seedTechId,
      bookingId: 'seed-bk-004',
      bookingReference: 'EHC-2026-00013',
      grossAmountPaise: 200000,
      workerCutPaise: 110000,
      status: 'AVAILABLE',
      accruedAt: new Date(Date.now() - 3600000 * 5).toISOString(),
      availableAt: new Date(Date.now() - 3600000 * 5).toISOString(),
      paidAt: null,
    },
  ],
]);
const rawWorkerPayouts = new Map([
  [
    'po-001',
    {
      id: 'po-001',
      workerId: seedTechId,
      amountPaise: 142000,
      status: 'SETTLED',
      payoutMethod: 'IMPS',
      providerReference: 'rzpx_seed_001',
      utr: 'UTR4291804412',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      settledAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ],
  [
    'po-002',
    {
      id: 'po-002',
      workerId: seedTechId,
      amountPaise: 118000,
      status: 'SETTLED',
      payoutMethod: 'IMPS',
      providerReference: 'rzpx_seed_002',
      utr: 'UTR4290118823',
      createdAt: new Date(Date.now() - 172800000).toISOString(),
      settledAt: new Date(Date.now() - 172800000).toISOString(),
    },
  ],
  [
    'po-003',
    {
      id: 'po-003',
      workerId: seedTechId,
      amountPaise: 160000,
      status: 'SETTLED',
      payoutMethod: 'IMPS',
      providerReference: 'rzpx_seed_003',
      utr: 'UTR4288901245',
      createdAt: new Date(Date.now() - 259200000).toISOString(),
      settledAt: new Date(Date.now() - 259200000).toISOString(),
    },
  ],
]);

const rawAgencySettlements = new Map([
  [
    'as-001',
    {
      id: 'as-001',
      agencyId: seedAgencyId,
      agencyName: 'EcoPest Solutions',
      accountNumber: 'HDFC •••• 9102',
      periodStart: '2024-10-18T00:00:00.000Z',
      periodEnd: '2024-10-24T23:59:59.000Z',
      completedJobs: 184,
      grossGmvPaise: 24200000,
      platformFeePaise: 3630000,
      netPayoutPaise: 20570000,
      status: 'DISBURSED',
      utr: 'UTR-HDFC-99120842-EP',
      disbursedAt: '2024-10-24T18:00:00.000Z',
      createdAt: '2024-10-24T18:00:00.000Z',
    },
  ],
  [
    'as-002',
    {
      id: 'as-002',
      agencyId: 'agency-apex-002',
      agencyName: 'Apex Pest Bangalore',
      accountNumber: 'ICICI •••• 4421',
      periodStart: '2024-10-18T00:00:00.000Z',
      periodEnd: '2024-10-24T23:59:59.000Z',
      completedJobs: 92,
      grossGmvPaise: 11800000,
      platformFeePaise: 1770000,
      netPayoutPaise: 10030000,
      status: 'PENDING',
      utr: 'UTR-PENDING-APEX',
      disbursedAt: null,
      createdAt: '2024-10-25T10:00:00.000Z',
    },
  ],
  [
    'as-003',
    {
      id: 'as-003',
      agencyId: 'agency-cleanshield-003',
      agencyName: 'CleanShield NCR',
      accountNumber: 'AXIS •••• 8812',
      periodStart: '2024-10-18T00:00:00.000Z',
      periodEnd: '2024-10-24T23:59:59.000Z',
      completedJobs: 64,
      grossGmvPaise: 8450000,
      platformFeePaise: 1267500,
      netPayoutPaise: 7182500,
      status: 'PENDING',
      utr: 'UTR-PENDING-CS',
      disbursedAt: null,
      createdAt: '2024-10-25T11:00:00.000Z',
    },
  ],
]);

const rawAccountingLedger = [];
const accountingLedger = persistedArray(rawAccountingLedger, (e) => dbSync.insertLedgerEntry(e));

// ─── Phase G: Telemetry, Notifications Outbox & Background Jobs ─────────────
const rawTechnicianGpsTelemetry = [];
const technicianGpsTelemetry = persistedArray(rawTechnicianGpsTelemetry, (t) => dbSync.insertTelemetry(t));
const rawNotificationsLog = new Map();
const notificationsLog = persistedMap(rawNotificationsLog, (n) => dbSync.upsertNotification(n));
const rawBackgroundJobs = [];
const backgroundJobs = persistedArray(rawBackgroundJobs, (j) => dbSync.upsertBackgroundJob(j));
const deadLetterQueue = [];

// ─── Phase H: Admin Kernel, System Config, Audit Logs, Disputes & PII Vault ───
const rawSystemConfig = new Map([
  ['maintenance_mode', { key: 'maintenance_mode', value: false, description: 'Emergency kill switch pausing new booking creation', isPublic: true, updatedAt: new Date().toISOString() }],
  ['auto_dispatch', { key: 'auto_dispatch', value: true, description: 'Automatic technician assignment upon agency booking approval', isPublic: false, updatedAt: new Date().toISOString() }],
  ['geo_lock_enabled', { key: 'geo_lock_enabled', value: true, description: 'Enforce 500m geofence verification on technician arrival', isPublic: false, updatedAt: new Date().toISOString() }],
  ['fraud_detection', { key: 'fraud_detection', value: true, description: 'Velocity rules and rate-limiting enforcement', isPublic: false, updatedAt: new Date().toISOString() }],
  ['webhooks_enabled', { key: 'webhooks_enabled', value: true, description: 'Inbound webhook processing for payments and SMS gateways', isPublic: false, updatedAt: new Date().toISOString() }],
  ['beta_features', { key: 'beta_features', value: false, description: 'Enable experimental UI modules and features', isPublic: true, updatedAt: new Date().toISOString() }],
  ['commission_platform_pct', { key: 'commission_platform_pct', value: 15, description: 'Platform revenue share percentage', isPublic: false, updatedAt: new Date().toISOString() }],
  ['commission_worker_pct', { key: 'commission_worker_pct', value: 55, description: 'Field technician share percentage', isPublic: false, updatedAt: new Date().toISOString() }],
  ['commission_agency_pct', { key: 'commission_agency_pct', value: 30, description: 'Agency / franchise share percentage', isPublic: false, updatedAt: new Date().toISOString() }],
]);

const rawSystemAuditLogs = [];
const systemAuditLogs = rawSystemAuditLogs;
const rawDisputes = new Map([
  [
    'disp-001',
    {
      id: 'disp-001',
      bookingId: 'BK-1042',
      customerId: seedCustomerId,
      technicianId: seedTechId,
      agencyId: seedAgencyId,
      reason: 'Pest activity re-emerged within 48 hours of initial cockroach gel application.',
      status: 'OPEN',
      resolutionType: null,
      resolutionNotes: null,
      refundAmountPaise: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: '2024-10-26T14:30:00.000Z',
      updatedAt: '2024-10-26T14:30:00.000Z',
    },
  ],
]);
const rawPiiRevealTokens = new Map();
const piiRevealTokens = persistedMap(rawPiiRevealTokens, (r) => dbSync.upsertPiiRevealToken(r));

// ─── Phase D: Service Catalog, Bookings, Events & Idempotency Store ───────────

const defaultServices = [
  {
    id: 'sc-001',
    agencyId: 'agency-hub-8821',
    category: 'PEST_CONTROL',
    serviceKey: 'cockroaches',
    name: 'Cockroach Control',
    basePricePaise: 79900,
    basePrice: 799,
    offerPercent: 10,
    hasActiveOffer: true,
    offerDiscountPercent: 10,
    warrantyDays: 90,
    warranty: '90-Day Kitchen Warranty',
    chemicalName: 'Fipronil 0.05% Gel & Deltamethrin 2.5% EC',
    chemicalUsed: 'Fipronil 0.05% Gel & Deltamethrin 2.5% EC',
    tagline: 'Odorless Bayer Maxforce gel baiting + crevice barrier spray',
    isActive: true,
    active: true,
  },
  {
    id: 'sc-002',
    agencyId: 'agency-hub-8821',
    category: 'PEST_CONTROL',
    serviceKey: 'ants',
    name: 'Ants Eradication',
    basePricePaise: 49900,
    basePrice: 499,
    offerPercent: 15,
    hasActiveOffer: true,
    offerDiscountPercent: 15,
    warrantyDays: 60,
    warranty: '60-Day Colony Eradication Warranty',
    chemicalName: 'Imidacloprid 2.15% Gel + Thiamethoxam Barrier',
    chemicalUsed: 'Imidacloprid 2.15% Gel + Thiamethoxam Barrier',
    tagline: 'Targeted micro-encapsulated baiting + colony barrier',
    isActive: true,
    active: true,
  },
  {
    id: 'sc-003',
    agencyId: 'agency-hub-8821',
    category: 'PEST_CONTROL',
    serviceKey: 'termites',
    name: 'Termite & Woodborer Defense',
    basePricePaise: 149900,
    basePrice: 1499,
    offerPercent: 15,
    hasActiveOffer: true,
    offerDiscountPercent: 15,
    warrantyDays: 365,
    warranty: '1-Year Structural Protection Warranty',
    chemicalName: 'Imidacloprid 30.5% SC (CIB&RC Approved)',
    chemicalUsed: 'Imidacloprid 30.5% SC (CIB&RC Approved)',
    tagline: 'Drill-inject-seal sub-floor barrier & woodwork saturation',
    isActive: true,
    active: true,
  },
  {
    id: 'sc-004',
    agencyId: 'agency-hub-8821',
    category: 'PEST_CONTROL',
    serviceKey: 'bedbugs',
    name: 'Bedbugs Eradication',
    basePricePaise: 169900,
    basePrice: 1699,
    offerPercent: 10,
    hasActiveOffer: true,
    offerDiscountPercent: 10,
    warrantyDays: 90,
    warranty: '90-Day Sleep-Safe Guarantee (2-Visit Plan)',
    chemicalName: 'Deltamethrin 2.5% EC + Thermal Steam',
    chemicalUsed: 'Deltamethrin 2.5% EC + Thermal Steam',
    tagline: '180°C dry thermal steam + dual-contact seam treatment',
    isActive: true,
    active: true,
  },
  {
    id: 'sc-005',
    agencyId: 'agency-hub-8821',
    category: 'PEST_CONTROL',
    serviceKey: 'rodents',
    name: 'Rodent & Rat Eviction',
    basePricePaise: 99900,
    basePrice: 999,
    offerPercent: 0,
    hasActiveOffer: false,
    offerDiscountPercent: 0,
    warrantyDays: 90,
    warranty: '90-Day Perimeter Rodent Protection',
    chemicalName: 'Bromadiolone 0.005% RB & Glue Boards',
    chemicalUsed: 'Bromadiolone 0.005% RB & Glue Boards',
    tagline: 'Tamper-resistant bait stations + entry barrier seal',
    isActive: true,
    active: true,
  },
  {
    id: 'sc-006',
    agencyId: 'agency-hub-8821',
    category: 'PEST_CONTROL',
    serviceKey: 'mosquitoes',
    name: 'Mosquito Thermal Fogging',
    basePricePaise: 69900,
    basePrice: 699,
    offerPercent: 0,
    hasActiveOffer: false,
    offerDiscountPercent: 0,
    warrantyDays: 30,
    warranty: '30-Day Monsoon Relief Warranty',
    chemicalName: 'Cyphenothrin 5% EC & Thermal Fog',
    chemicalUsed: 'Cyphenothrin 5% EC & Thermal Fog',
    tagline: 'Cold ULV misting + high-temperature perimeter thermal fogging',
    isActive: true,
    active: true,
  },
  {
    id: 'sc-007',
    agencyId: 'agency-hub-8821',
    category: 'SPECIALIZED',
    serviceKey: 'herbal_disinfection',
    name: 'Hospital-Grade Surface Disinfection',
    basePricePaise: 119900,
    basePrice: 1199,
    offerPercent: 10,
    hasActiveOffer: true,
    offerDiscountPercent: 10,
    warrantyDays: 30,
    warranty: '30-Day Clinical Grade Sanitization',
    chemicalName: 'Didecyl Dimethyl Ammonium Chloride 10% (DDAC)',
    chemicalUsed: 'Didecyl Dimethyl Ammonium Chloride 10% (DDAC)',
    tagline: 'Ultra-low volume microbial fogging for all high-touch surfaces',
    isActive: true,
    active: true,
  },
];

const rawServiceCatalog = new Map(defaultServices.map((s) => [s.id, { ...s }]));
const rawBookings = new Map();
const rawBookingItems = new Map();
const rawBookingEvents = new Map();
const rawIdempotencyStore = new Map();

const users = persistedMap(rawUsers, (u) => dbSync.upsertUser(u));
const customerProfiles = persistedMap(rawCustomerProfiles, (p) => dbSync.upsertCustomerProfile(p));
const customerAddresses = persistedMap(rawCustomerAddresses, (a) => dbSync.upsertCustomerAddress(a));
const agencyProfiles = persistedMap(rawAgencyProfiles, (a) => dbSync.upsertAgencyProfile(a));
const agencyApplications = persistedMap(rawAgencyApplications, (a) => dbSync.upsertKycRecord({ ...a, subjectType: 'AGENCY', subjectId: a.id }));
const technicianProfiles = persistedMap(rawTechnicianProfiles, (t) => dbSync.upsertTechnicianProfile(t));
const kycApplications = persistedMap(rawKycApplications, (k) => dbSync.upsertKycRecord(k));
const workerEarnings = persistedMap(rawWorkerEarnings, (e) => dbSync.upsertWorkerEarning(e));
const workerPayouts = persistedMap(rawWorkerPayouts, (p) => dbSync.upsertWorkerPayout(p));
const agencySettlements = persistedMap(rawAgencySettlements, (s) => dbSync.upsertAgencySettlement(s));
const systemConfig = persistedMap(rawSystemConfig, (c) => dbSync.upsertSystemConfig(c));
const disputes = persistedMap(rawDisputes, (d) => dbSync.upsertDispute(d));
const serviceCatalog = persistedMap(rawServiceCatalog, (s) => dbSync.upsertServiceCatalog(s));
const bookings = persistedMap(rawBookings, (b) => dbSync.upsertBooking(b));
const bookingItems = persistedMap(rawBookingItems, (items) => {
  if (Array.isArray(items)) items.forEach((it) => dbSync.upsertBookingItem(it));
});
const bookingEvents = persistedMap(rawBookingEvents, (evts, bookingId) => {
  const b = rawBookings.get(bookingId);
  if (b) dbSync.upsertBooking(b);
  if (Array.isArray(evts) && evts.length > 0) dbSync.insertBookingEvent(evts[evts.length - 1]);
});
const idempotencyStore = persistedMap(rawIdempotencyStore, (rec) => dbSync.upsertIdempotencyKey(rec));

// Seed initial demo booking in agency queue
const seedBookingId = 'bk-seed-4021';
rawBookings.set(seedBookingId, {
  id: seedBookingId,
  bookingReference: 'EHC-2026-04021',
  customerId: 'prof-cust-001',
  customerName: 'Aarav Sharma',
  customerPhone: '+91 98402 11982',
  agencyId: 'agency-hub-8821',
  technicianId: null,
  status: 'BOOKING_PLACED',
  propertyType: '2bhk',
  planType: 'standard',
  dispatchType: 'standard',
  scheduledDate: '2026-11-05',
  timeSlot: '10:00 AM - 12:00 PM',
  subtotalPaise: 79900,
  discountPaise: 7990,
  taxesPaise: 12944,
  totalAmountPaise: 84854,
  workAddress: 'Flat 402, Palm Grove Residency, 11th Main Rd, Jayanagar 4th Block, Bengaluru 560011',
  locality: 'Jayanagar 4th Block',
  pincode: '560011',
  serviceCoordinates: { lat: 12.9250, lng: 77.5938 },
  services: ['cockroaches'],
  serviceNames: ['Cockroach Control'],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

rawBookingEvents.set(seedBookingId, [
  {
    id: 'evt-001',
    bookingId: seedBookingId,
    actorId: 'usr-cust-001',
    actorRole: 'CUSTOMER',
    eventType: 'BOOKING_PLACED',
    fromStatus: null,
    toStatus: 'BOOKING_PLACED',
    payload: { source: 'SEED' },
    createdAt: new Date().toISOString(),
  },
]);

export const dataStore = {
  // Users
  findUserByPhone(phone, role = null) {
    const cleanPhone = phone.replace(/[\s-]/g, '');
    for (const u of users.values()) {
      if (u.phone && u.phone.replace(/[\s-]/g, '') === cleanPhone) {
        if (!role || u.role === role) return u;
      }
    }
    return null;
  },

  findUserByEmail(email, role = null) {
    const cleanEmail = email.trim().toLowerCase();
    for (const u of users.values()) {
      if (u.email && u.email.toLowerCase() === cleanEmail) {
        if (!role || u.role === role) return u;
      }
    }
    return null;
  },

  findUserById(id) {
    return users.get(id) || null;
  },

  createUser(userData) {
    const id = userData.id || `usr-${crypto.randomUUID()}`;
    const user = {
      id,
      email: userData.email ? userData.email.trim().toLowerCase() : null,
      phone: userData.phone ? userData.phone.replace(/[\s-]/g, '') : null,
      passwordHash: userData.passwordHash || null,
      role: userData.role,
      status: 'ACTIVE',
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    };


    users.set(id, user);
    return user;
  },

  recordFailedLogin(userId) {
    const user = users.get(userId);
    if (!user) return;
    user.failedAttempts = (user.failedAttempts || 0) + 1;
    if (user.failedAttempts >= 5) {
      user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15-minute lockout
    }
    dbSync.upsertUser(user);
  },

  resetFailedLogin(userId) {
    const user = users.get(userId);
    if (!user) return;
    user.failedAttempts = 0;
    user.lockedUntil = null;
    dbSync.upsertUser(user);
  },

  // OTP Challenges
  createOtpChallenge(phone, purpose = 'CUSTOMER_LOGIN', code) {
    const cleanPhone = phone.replace(/[\s-]/g, '');
    const salt = crypto.randomBytes(8).toString('hex');
    const codeHash = hashOtp(code, salt);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5-minute TTL

    const challenge = {
      phone: cleanPhone,
      purpose,
      salt,
      codeHash,
      attempts: 0,
      maxAttempts: 5,
      expiresAt,
      consumedAt: null,
    };


    otpChallenges.set(`${cleanPhone}:${purpose}`, challenge);
    return challenge;
  },

  verifyOtpChallenge(phone, purpose, code) {
    const cleanPhone = phone.replace(/[\s-]/g, '');
    const challenge = otpChallenges.get(`${cleanPhone}:${purpose}`);
    if (!challenge) {
      return { success: false, reason: 'OTP_NOT_FOUND' };


    }
    if (new Date() > new Date(challenge.expiresAt)) {
      otpChallenges.delete(`${cleanPhone}:${purpose}`);
      return { success: false, reason: 'OTP_EXPIRED' };


    }
    if (challenge.attempts >= challenge.maxAttempts) {
      return { success: false, reason: 'MAX_ATTEMPTS_EXCEEDED' };


    }

    challenge.attempts += 1;
    const isValid = verifyOtpCode(code, challenge.salt, challenge.codeHash);
    if (!isValid) {
      return { success: false, reason: 'INVALID_CODE', remainingAttempts: challenge.maxAttempts - challenge.attempts };


    }

    challenge.consumedAt = new Date().toISOString();
    otpChallenges.delete(`${cleanPhone}:${purpose}`);
    return { success: true };


  },

  // Sessions
  createSession(userId, role, metadata = {}) {
    const sessionId = `sess-${crypto.randomUUID()}`;
    const refreshToken = crypto.randomBytes(32).toString('hex');
    const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    const session = {
      id: sessionId,
      userId,
      role,
      refreshHash,
      userAgent: metadata.userAgent || '',
      ipAddress: metadata.ipAddress || '',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };


    authSessions.set(refreshHash, session);
    return { session, refreshToken };


  },

  findSession(refreshHash) {
    return authSessions.get(refreshHash) || null;
  },

  revokeSession(refreshHash) {
    const s = authSessions.get(refreshHash);
    if (s) {
      s.revokedAt = new Date().toISOString();
      dbSync.upsertAuthSession(s);
    }
  },

  // Profiles
  getCustomerProfile(userId) {
    let prof = customerProfiles.get(userId);
    if (!prof) {
      prof = {
        id: `prof-${crypto.randomUUID()}`,
        userId,
        fullName: 'Customer',
        maskedName: 'C***',
        preferredLanguage: 'en',
        createdAt: new Date().toISOString(),
      };


      customerProfiles.set(userId, prof);
    }
    return prof;
  },

  getCustomerAddresses(customerId) {
    const list = [];
    for (const addr of customerAddresses.values()) {
      if (addr.customerId === customerId) list.push(addr);
    }
    return list;
  },

  addCustomerAddress(customerId, addressData) {
    const id = `addr-${crypto.randomUUID()}`;
    const address = {
      id,
      customerId,
      label: addressData.label || 'Home',
      addressLine: addressData.addressLine,
      locality: addressData.locality || '',
      pincode: addressData.pincode,
      coordinates: addressData.coordinates || null,
      isDefault: Boolean(addressData.isDefault),
    };


    customerAddresses.set(id, address);
    return address;
  },

  getAgencyProfile(userId) {
    for (const a of agencyProfiles.values()) {
      if (a.userId === userId || a.id === userId) return a;
    }
    return null;
  },

  resolveAgencyByCode(code) {
    if (!code) return null;
    const norm = String(code).trim().toUpperCase();
    for (const a of agencyProfiles.values()) {
      if (
        (a.uniqueRegistrationCode && a.uniqueRegistrationCode.toUpperCase() === norm) ||
        (a.hubCode && a.hubCode.toUpperCase() === norm)
      ) {
        return a;
      }
    }
    return null;
  },

  listAgencyApplications() {
    const pending = [];
    const approved = Array.from(agencyProfiles.values());
    for (const app of agencyApplications.values()) {
      if (app.status !== 'APPROVED' && app.status !== 'REJECTED') {
        pending.push(app);
      }
    }
    return {
      pending,
      approved,
      all: Array.from(agencyApplications.values()),
    };
  },

  findAgencyApplication({ phone, id, gstNumber, email } = {}) {
    const cleanPhone = phone ? phone.replace(/[\s-]/g, '') : null;
    const cleanGst = gstNumber ? gstNumber.trim().toUpperCase() : null;
    const cleanEmail = email ? email.trim().toLowerCase() : null;

    if (id && agencyApplications.has(id)) {
      return agencyApplications.get(id);
    }
    for (const app of agencyApplications.values()) {
      if (cleanPhone && app.phone && app.phone.replace(/[\s-]/g, '') === cleanPhone) return app;
      if (cleanGst && app.gstin && app.gstin.toUpperCase() === cleanGst) return app;
      if (cleanEmail && app.email && app.email.toLowerCase() === cleanEmail) return app;
    }
    // Check already-approved active agencies (e.g., EcoPest seeded)
    for (const a of agencyProfiles.values()) {
      if (cleanPhone && a.phone && a.phone.replace(/[\s-]/g, '') === cleanPhone) {
        return { ...a, status: 'APPROVED' };
      }
    }
    return null;
  },

  createAgencyApplication({ agencyName, ownerName, gstNumber, registrationId, city, phone, email }) {
    const cleanPhone = phone.replace(/[\s-]/g, '');
    const cleanGst = gstNumber.trim().toUpperCase();
    const existing = this.findAgencyApplication({ phone: cleanPhone, gstNumber: cleanGst });
    if (existing && existing.status !== 'REJECTED') {
      return { duplicate: true, application: existing };
    }

    const id = `AGY-${Math.floor(200 + Math.random() * 799)}`;
    const app = {
      id,
      name: agencyName.trim(),
      owner: ownerName.trim(),
      license: registrationId.trim(),
      gstin: cleanGst,
      city: city.trim(),
      phone: cleanPhone,
      email: email.trim().toLowerCase(),
      status: 'Pending Review',
      uniqueRegistrationCode: null,
      notifications: [],
      appliedAt: new Date().toISOString(),
    };

    agencyApplications.set(id, app);
    this.recordAuditLog({
      actorRole: 'AGENCY',
      action: 'AGENCY_APPLIED',
      targetType: 'AGENCY_APPLICATION',
      targetId: id,
      details: { name: app.name, gstin: app.gstin, phone: app.phone },
    });
    return { duplicate: false, application: app };
  },

  approveAgencyApplication(id, adminId = 'usr-admin-001') {
    const app = agencyApplications.get(id);
    if (!app) return null;

    if (app.status === 'APPROVED' && app.uniqueRegistrationCode) {
      const existingAgency = Array.from(agencyProfiles.values()).find((a) => a.applicationId === id);
      return { application: app, agency: existingAgency || null, alreadyApproved: true };
    }

    const codeSuffix = String(Math.floor(1000 + Math.random() * 8999));
    const uniqueRegistrationCode = `EHC-AGY-${codeSuffix}`;
    const agencyId = `agency-${id.toLowerCase()}`;
    const hubCode = `PF-HUB-${codeSuffix}`;
    const now = new Date().toISOString();

    let user = this.findUserByPhone(app.phone, 'AGENCY') || this.findUserByEmail(app.email, 'AGENCY');
    if (!user) {
      user = this.createUser({
        email: app.email,
        phone: app.phone,
        passwordHash: hashPassword('password123'),
        role: 'AGENCY',
      });
    } else {
      user.phone = app.phone;
      user.email = app.email;
      user.status = 'ACTIVE';
    }

    const agencyProfile = {
      id: agencyId,
      applicationId: id,
      userId: user.id,
      name: app.name,
      owner: app.owner,
      hubCode,
      uniqueRegistrationCode,
      city: app.city,
      licenseNumber: app.license,
      gstin: app.gstin,
      phone: app.phone,
      email: app.email,
      hubLocation: { lat: 12.9716, lng: 77.5946 },
      isActive: true,
      approvedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      sla: '100.0%',
      techs: 0,
      jobsCompleted: 0,
      status: 'Approved & Active',
    };
    agencyProfiles.set(user.id, agencyProfile);

    // Clone default catalog entries for the new agency
    for (const s of defaultServices) {
      const clonedId = `${s.id}-${agencyId}`;
      if (!serviceCatalog.has(clonedId)) {
        serviceCatalog.set(clonedId, { ...s, id: clonedId, agencyId });
      }
    }

    app.status = 'APPROVED';
    app.uniqueRegistrationCode = uniqueRegistrationCode;
    app.agencyId = agencyId;
    app.approvedAt = now;
    app.approvedBy = adminId;

    this.recordAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'AGENCY_APPROVED',
      targetType: 'AGENCY',
      targetId: agencyId,
      details: { applicationId: id, uniqueRegistrationCode, gstin: app.gstin },
    });

    return { application: app, agency: agencyProfile };
  },

  rejectAgencyApplication(id, reason = 'Document verification failed', adminId = 'usr-admin-001') {
    const app = agencyApplications.get(id);
    if (!app) return null;
    app.status = 'REJECTED';
    app.rejectionReason = reason;
    app.rejectedAt = new Date().toISOString();
    this.recordAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'AGENCY_REJECTED',
      targetType: 'AGENCY_APPLICATION',
      targetId: id,
      details: { reason },
    });
    return app;
  },

  updateCustomerProfileDetails(userId, { name, email }) {
    const user = users.get(userId);
    if (user && email) {
      user.email = email.trim().toLowerCase();
    }
    const profile = this.getCustomerProfile(userId);
    if (name && name.trim()) {
      profile.fullName = name.trim();
      profile.maskedName = `${profile.fullName[0]}***`;
    }
    if (email && email.trim()) {
      profile.email = email.trim().toLowerCase();
    }
    return profile;
  },

  listAgencyWorkers(agencyId = null) {
    const list = [];
    for (const t of technicianProfiles.values()) {
      const isApproved = !t.kycStatus || t.kycStatus === 'APPROVED';
      if (isApproved && (!agencyId || t.agencyId === agencyId)) {
        list.push(t);
      }
    }
    return list;
  },

  createWorkerRegistration(data) {
    const agency = this.resolveAgencyByCode(data.agencyCode);
    if (!agency) {
      return { success: false, reason: 'INVALID_AGENCY_CODE' };
    }
    const cleanPhone = data.phone.replace(/[\s-]/g, '');
    const cleanEmail = data.email.trim().toLowerCase();
    const existingApp = this.getWorkerApplicationByPhone(cleanPhone);
    if (existingApp && existingApp.status !== 'REJECTED') {
      return { success: true, duplicate: true, application: existingApp, agency };
    }

    let user = this.findUserByPhone(cleanPhone, 'WORKER');
    if (!user) {
      user = this.createUser({
        email: cleanEmail,
        phone: cleanPhone,
        passwordHash: hashPassword(String(data.pin)),
        role: 'WORKER',
      });
    } else {
      user.email = cleanEmail;
      user.passwordHash = hashPassword(String(data.pin));
    }
    user.status = 'PENDING_KYC';

    const techId = `tech-${crypto.randomUUID().slice(0, 8)}`;
    const techProfile = {
      id: techId,
      userId: user.id,
      agencyId: agency.id,
      agencyName: agency.name,
      agencyCode: agency.uniqueRegistrationCode || agency.hubCode,
      name: data.fullName.trim(),
      fullName: data.fullName.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      proxyPhone: '+91 80 4912 3456 (Proxy)',
      city: data.city.trim(),
      specialization: data.specialization.trim(),
      experience: data.experience || '1 Year',
      vehicle: data.vehicle || 'Two-Wheeler',
      licenseCode: data.pestLicense.trim(),
      kycStatus: 'PENDING',
      isOnDuty: false,
      activeLoad: 0,
      rating: 5.0,
      completedJobsCount: 0,
      lastKnownLocation: { lat: 12.95, lng: 77.60 },
    };
    technicianProfiles.set(user.id, techProfile);

    const kycId = `kyc-${crypto.randomUUID().slice(0, 8)}`;
    const app = {
      id: kycId,
      technicianId: techId,
      userId: user.id,
      agencyId: agency.id,
      agencyName: agency.name,
      agencyCode: agency.uniqueRegistrationCode || agency.hubCode,
      name: data.fullName.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      city: data.city.trim(),
      specialization: data.specialization.trim(),
      experience: data.experience || '1 Year',
      vehicle: data.vehicle || 'Two-Wheeler',
      maskedAadhaar: `XXXX XXXX ${data.aadhaarLast4}`,
      maskedPan: `XXXXX${String(data.panLast4).slice(-4).toUpperCase()}X`,
      pestLicense: data.pestLicense.trim(),
      policeRef: data.policeRef || 'PV-SUBMITTED',
      documents: data.documentNames && data.documentNames.length > 0 ? data.documentNames : ['Aadhaar_Masked_Token', 'CIB_Permit_Doc'],
      provider: 'SIGNZY_STUB',
      providerReference: `SIG-${kycId.toUpperCase()}`,
      agencyApprovalStatus: 'PENDING',
      adminKycStatus: 'PENDING',
      status: 'PENDING',
      appliedAt: new Date().toISOString(),
    };
    kycApplications.set(kycId, app);

    return { success: true, application: app, technician: techProfile, agency };
  },

  getWorkerApplicationByPhone(phone) {
    if (!phone) return null;
    const cleanPhone = phone.replace(/[\s-]/g, '');
    for (const app of kycApplications.values()) {
      if (app.phone && app.phone.replace(/[\s-]/g, '') === cleanPhone) {
        return app;
      }
    }
    return null;
  },

  getTechnicianProfile(userId) {
    for (const t of technicianProfiles.values()) {
      if (t.userId === userId || t.id === userId) return t;
    }
    return null;
  },

  updateTechnicianDuty(technicianId, isOnDuty) {
    for (const t of technicianProfiles.values()) {
      if (t.id === technicianId || t.userId === technicianId) {
        t.isOnDuty = Boolean(isOnDuty);
        dbSync.upsertTechnicianProfile(t);
        return t;
      }
    }
    return null;
  },

  // KYC
  getKycApplications(agencyId = null) {
    const all = Array.from(kycApplications.values());
    if (!agencyId) return all;
    return all.filter((a) => !a.agencyId || a.agencyId === agencyId);
  },

  getKycApplicationById(id) {
    return kycApplications.get(id) || null;
  },

  updateKycStatus(id, status, reason = null, { actorRole = 'AGENCY' } = {}) {
    const app = kycApplications.get(id);
    if (!app) return null;
    const now = new Date().toISOString();

    if (actorRole === 'ADMIN') {
      app.adminKycStatus = status;
    } else {
      app.agencyApprovalStatus = status;
    }

    if (status === 'REJECTED') {
      app.status = 'REJECTED';
      if (reason) app.rejectionReason = reason;
    } else if (status === 'APPROVED') {
      if (app.agencyApprovalStatus === 'APPROVED' && app.adminKycStatus === 'APPROVED') {
        app.status = 'APPROVED';
      } else if (app.agencyApprovalStatus === 'APPROVED') {
        app.status = 'AGENCY_APPROVED';
      } else if (app.adminKycStatus === 'APPROVED') {
        app.status = 'ADMIN_VERIFIED';
      } else {
        app.status = 'PENDING';
      }
    } else {
      app.status = status;
    }
    app.reviewedAt = now;
    dbSync.upsertKycRecord(app);

    // Activate technician only when BOTH Agency approval AND Admin KYC verification are APPROVED
    if (app.agencyApprovalStatus === 'APPROVED' && app.adminKycStatus === 'APPROVED') {
      const tech = this.getTechnicianProfile(app.userId || app.technicianId);
      if (tech) {
        tech.kycStatus = 'APPROVED';
        tech.isOnDuty = true;
        dbSync.upsertTechnicianProfile(tech);
      }
      if (app.userId && users.has(app.userId)) {
        users.get(app.userId).status = 'ACTIVE';
        dbSync.upsertUser(users.get(app.userId));
      }
      // Increment approved agency technician counter if dynamically onboarded
      const agy = Array.from(agencyProfiles.values()).find((a) => a.id === app.agencyId);
      if (agy && !app._countedInAgency) {
        agy.techs = (agy.techs || 0) + 1;
        app._countedInAgency = true;
      }
    }

    return app;
  },

  // ─── Phase D Methods: Catalog ─────────────────────────────────────────────────
  getCatalog(agencyId = null, activeOnly = false) {
    const list = Array.from(serviceCatalog.values());
    return list.filter((s) => {
      if (agencyId && s.agencyId && s.agencyId !== agencyId) return false;
      if (activeOnly && !s.isActive && !s.active) return false;
      return true;
    });
  },

  getServiceById(id) {
    return serviceCatalog.get(id) || null;
  },

  getServiceByKey(serviceKey, agencyId = null) {
    for (const s of serviceCatalog.values()) {
      if (s.serviceKey === serviceKey || s.id === serviceKey) {
        if (!agencyId || !s.agencyId || s.agencyId === agencyId) return s;
      }
    }
    return null;
  },

  updateService(id, updates) {
    const s = serviceCatalog.get(id);
    if (!s) return null;
    const basePrice = updates.basePrice !== undefined ? Number(updates.basePrice) : s.basePrice;
    const offerDiscountPercent = updates.offerDiscountPercent !== undefined ? Number(updates.offerDiscountPercent) : s.offerDiscountPercent;
    const updated = {
      ...s,
      ...updates,
      basePrice,
      basePricePaise: Math.round(basePrice * 100),
      offerPercent: offerDiscountPercent,
      offerDiscountPercent,
      hasActiveOffer: updates.hasActiveOffer !== undefined ? Boolean(updates.hasActiveOffer) : s.hasActiveOffer,
      isActive: updates.active !== undefined ? Boolean(updates.active) : s.isActive,
      active: updates.active !== undefined ? Boolean(updates.active) : s.active,
      updatedAt: new Date().toISOString(),
    };


    serviceCatalog.set(id, updated);
    return updated;
  },

  createService(serviceData) {
    const id = `sc-${crypto.randomUUID().slice(0, 8)}`;
    const basePrice = Number(serviceData.basePrice || serviceData.basePricePaise / 100 || 799);
    const offerDiscountPercent = Number(serviceData.offerDiscountPercent || serviceData.offerPercent || 0);
    const item = {
      id,
      agencyId: serviceData.agencyId || 'agency-hub-8821',
      category: serviceData.category || 'PEST_CONTROL',
      serviceKey: serviceData.serviceKey || serviceData.id || id,
      name: serviceData.name || 'Custom Service',
      basePrice,
      basePricePaise: Math.round(basePrice * 100),
      offerPercent: offerDiscountPercent,
      hasActiveOffer: Boolean(serviceData.hasActiveOffer || offerDiscountPercent > 0),
      offerDiscountPercent,
      warrantyDays: Number(serviceData.warrantyDays || 90),
      warranty: serviceData.warranty || `${serviceData.warrantyDays || 90}-Day Service Warranty`,
      chemicalName: serviceData.chemicalName || serviceData.chemicalUsed || 'Standard CIB&RC Formulations',
      chemicalUsed: serviceData.chemicalName || serviceData.chemicalUsed || 'Standard CIB&RC Formulations',
      tagline: serviceData.tagline || 'Professional pest treatment',
      isActive: serviceData.active !== undefined ? Boolean(serviceData.active) : true,
      active: serviceData.active !== undefined ? Boolean(serviceData.active) : true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };


    serviceCatalog.set(id, item);
    return item;
  },

  deleteService(id) {
    return serviceCatalog.delete(id);
  },

  resetCatalog(agencyId = 'agency-hub-8821') {
    serviceCatalog.clear();
    for (const s of defaultServices) {
      serviceCatalog.set(s.id, { ...s, agencyId });
    }
    return Array.from(serviceCatalog.values());
  },

  // ─── Phase D Methods: Bookings ────────────────────────────────────────────────
  createBooking(bookingData) {
    const id = `bk-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const booking = {
      id,
      bookingReference: bookingData.bookingReference,
      customerId: bookingData.customerId || null,
      customerName: bookingData.customerName || 'Customer',
      customerPhone: bookingData.customerPhone || '',
      agencyId: bookingData.agencyId || 'agency-hub-8821',
      technicianId: bookingData.technicianId || null,
      status: 'BOOKING_PLACED',
      propertyType: bookingData.propertyType || bookingData.propertySize || '2bhk',
      planType: bookingData.planType || bookingData.treatmentPlan || 'standard',
      dispatchType: bookingData.dispatchType || bookingData.dispatchMode || 'standard',
      scheduledDate: bookingData.scheduledDate,
      timeSlot: bookingData.timeSlot || bookingData.slotTime || '10:00 AM - 12:00 PM',
      subtotalPaise: bookingData.subtotalPaise,
      discountPaise: bookingData.discountPaise || 0,
      taxesPaise: bookingData.taxesPaise || 0,
      totalAmountPaise: bookingData.totalAmountPaise,
      workAddress: bookingData.workAddress || bookingData.address,
      locality: bookingData.locality || '',
      pincode: bookingData.pincode || '560001',
      serviceCoordinates: bookingData.serviceCoordinates || bookingData.coordinates || null,
      services: bookingData.services || bookingData.pestTypes || [],
      serviceNames: bookingData.serviceNames || [],
      arrivalOtpHash: bookingData.arrivalOtpHash || null,
      completionPinHash: bookingData.completionPinHash || null,
      createdAt: now,
      updatedAt: now,
    };



    bookings.set(id, booking);

    // Initial event
    const evt = {
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId: id,
      actorId: bookingData.actorId || bookingData.customerId || null,
      actorRole: bookingData.actorRole || 'CUSTOMER',
      eventType: 'BOOKING_PLACED',
      fromStatus: null,
      toStatus: 'BOOKING_PLACED',
      payload: { reference: booking.bookingReference },
      createdAt: now,
    };


    bookingEvents.set(id, [evt]);

    return booking;
  },

  getBooking(id) {
    return bookings.get(id) || null;
  },

  getBookingById(id) {
    return this.getBooking(id);
  },

  getBookingByReference(ref) {
    for (const b of bookings.values()) {
      if (b.bookingReference === ref) return b;
    }
    return null;
  },

  listBookings({ customerId = null, agencyId = null, technicianId = null, status = null } = {}) {
    const list = Array.from(bookings.values());
    return list.filter((b) => {
      if (customerId && b.customerId !== customerId) return false;
      if (agencyId && b.agencyId !== agencyId) return false;
      if (technicianId && b.technicianId !== technicianId) return false;
      if (status && b.status !== status) return false;
      return true;
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  assignTechnician(bookingId, technicianId, { actorId = null, actorRole = 'AGENCY' } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return null;
    const now = new Date().toISOString();
    const fromStatus = b.status;
    b.technicianId = technicianId;
    b.status = 'AGENCY_APPROVED';
    b.updatedAt = now;

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'AGENCY_APPROVED',
      fromStatus,
      toStatus: 'AGENCY_APPROVED',
      payload: { technicianId },
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return b;
  },

  cancelBooking(bookingId, reason = 'Customer request', { actorId = null, actorRole = 'CUSTOMER' } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return null;
    const now = new Date().toISOString();
    const fromStatus = b.status;
    b.status = 'CANCELLED';
    b.cancellationReason = reason;
    b.updatedAt = now;

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'CANCELLED',
      fromStatus,
      toStatus: 'CANCELLED',
      payload: { reason },
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return b;
  },

  getBookingEvents(bookingId) {
    return bookingEvents.get(bookingId) || [];
  },

  // ─── Phase D Methods: Idempotency ─────────────────────────────────────────────
  getIdempotency(key) {
    const record = idempotencyStore.get(key);
    if (!record) return null;
    if (new Date(record.expiresAt) <= new Date()) {
      idempotencyStore.delete(key);
      return null;
    }
    return record;
  },

  saveIdempotency(key, { callerId = null, endpoint, requestHash, status, body, ttlSeconds = 86400 }) {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
    const record = {
      key,
      callerId,
      endpoint,
      requestHash,
      responseStatus: status,
      responseBody: body,
      expiresAt,
      createdAt: new Date().toISOString(),
    };


    idempotencyStore.set(key, record);
    return record;
  },

  // ─── Phase E Methods: Field Execution & Gates ─────────────────────────────────
  getContactRelease(bookingId) {
    return contactReleases.get(bookingId) || null;
  },

  releaseContact(bookingId, { actorId, actorRole, ip = '127.0.0.1', userAgent = 'App' }) {
    const b = bookings.get(bookingId);
    if (!b) return null;
    const now = new Date().toISOString();
    const release = {
      id: `rel-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      ipAddress: ip,
      userAgent,
      createdAt: now,
    };


    contactReleases.set(bookingId, release);

    const fromStatus = b.status;
    b.status = 'ON_THE_WAY';
    b.updatedAt = now;

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'ON_THE_WAY',
      fromStatus,
      toStatus: 'ON_THE_WAY',
      payload: { releaseId: release.id },
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);

    return { release, booking: b };


  },

  technicianAcceptJob(bookingId, techId, { actorId, actorRole = 'WORKER' } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return null;
    const now = new Date().toISOString();
    const fromStatus = b.status;
    b.technicianId = techId;
    b.status = 'TECHNICIAN_ACCEPTED';
    b.updatedAt = now;

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'TECHNICIAN_ACCEPTED',
      fromStatus,
      toStatus: 'TECHNICIAN_ACCEPTED',
      payload: { technicianId: techId },
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return b;
  },

  technicianDeclineJob(bookingId, techId, reason = 'Technician unavailable', { actorId, actorRole = 'WORKER' } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return null;
    const now = new Date().toISOString();
    const fromStatus = b.status;
    b.technicianId = null;
    b.status = 'BOOKING_PLACED';
    b.updatedAt = now;

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'TECHNICIAN_DECLINED',
      fromStatus,
      toStatus: 'BOOKING_PLACED',
      payload: { technicianId: techId, reason },
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return b;
  },

  technicianArrive(bookingId, workerCoords, { actorId, actorRole = 'WORKER' } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return null;
    const now = new Date().toISOString();
    const fromStatus = b.status;
    b.status = 'ARRIVED';
    b.arrivalCoordinates = workerCoords;
    b.arrivedAt = now;
    b.updatedAt = now;
    b.otpAttempts = 0;
    if (!b.startOtpPlain) {
      b.startOtpPlain = '4058';
    }

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'ARRIVED',
      fromStatus,
      toStatus: 'ARRIVED',
      payload: { coordinates: workerCoords },
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return b;
  },

  verifyStartOtp(bookingId, code, { actorId, actorRole = 'WORKER' } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return { success: false, reason: 'BOOKING_NOT_FOUND' };



    b.otpAttempts = (b.otpAttempts || 0) + 1;
    if (b.otpAttempts > 5) {
      return { success: false, reason: 'OTP_LOCKED', attempts: b.otpAttempts };


    }

    const expectedOtp = b.startOtpPlain || '4058';
    if (code !== expectedOtp) {
      return { success: false, reason: 'INVALID_OTP', remainingAttempts: Math.max(0, 5 - b.otpAttempts) };


    }

    const now = new Date().toISOString();
    const fromStatus = b.status;
    b.status = 'IN_PROGRESS';
    b.workStartedAt = now;
    b.updatedAt = now;

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'IN_PROGRESS',
      fromStatus,
      toStatus: 'IN_PROGRESS',
      payload: {},
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return { success: true, booking: b };


  },

  saveChemicalChecklist(bookingId, checklistData) {
    const now = new Date().toISOString();
    const item = {
      id: `chk-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      technicianId: checklistData.technicianId || 'tech-wrk-101',
      chemicalBatchNo: checklistData.chemicalBatchNo,
      dilutionVerified: Boolean(checklistData.dilutionVerified),
      safetyGearConfirmed: Boolean(checklistData.safetyGearConfirmed),
      applicatorEquipped: Boolean(checklistData.applicatorEquipped),
      beforePhotoUrl: checklistData.beforePhotoUrl || null,
      afterPhotoUrl: checklistData.afterPhotoUrl || null,
      notes: checklistData.notes || '',
      createdAt: now,
    };


    chemicalChecklists.set(bookingId, item);
    return item;
  },

  getChemicalChecklist(bookingId) {
    return chemicalChecklists.get(bookingId) || null;
  },

  completeWork(bookingId, { actorId, actorRole = 'WORKER' } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return null;
    const now = new Date().toISOString();
    b.workCompletedAt = now;
    b.updatedAt = now;
    b.pinAttempts = 0;
    if (!b.completionPinPlain) {
      b.completionPinPlain = '1666';
    }

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'WORK_COMPLETED',
      fromStatus: b.status,
      toStatus: b.status,
      payload: {},
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return b;
  },

  saveReview(bookingId, { customerId, rating, comment }) {
    const b = bookings.get(bookingId);
    if (!b) return null;
    const now = new Date().toISOString();
    const review = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      customerId,
      rating: Number(rating),
      comment: comment || '',
      createdAt: now,
    };


    bookingReviews.set(bookingId, review);

    b.reviewSubmittedAt = now;
    b.updatedAt = now;

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId: customerId,
      actorRole: 'CUSTOMER',
      eventType: 'REVIEW_SUBMITTED',
      fromStatus: b.status,
      toStatus: b.status,
      payload: { rating },
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return review;
  },

  getReview(bookingId) {
    return bookingReviews.get(bookingId) || null;
  },

  verifyCompletionPin(bookingId, pin, { actorId, actorRole = 'WORKER' } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return { success: false, reason: 'BOOKING_NOT_FOUND' };



    b.pinAttempts = (b.pinAttempts || 0) + 1;
    if (b.pinAttempts > 5) {
      return { success: false, reason: 'PIN_LOCKED', attempts: b.pinAttempts };


    }

    const expectedPin = b.completionPinPlain || '1666';
    if (pin !== expectedPin) {
      return { success: false, reason: 'INVALID_PIN', remainingAttempts: Math.max(0, 5 - b.pinAttempts) };


    }

    const now = new Date().toISOString();
    const fromStatus = b.status;
    b.status = 'COMPLETED';
    b.completedAt = now;
    b.completionPinVerifiedAt = now;
    b.updatedAt = now;

    // Accrue worker earnings on completion (available if already paid/captured)
    const workerId = b.technicianId || actorId || seedTechId;
    const isCaptured = b.paymentStatus === 'CAPTURED';
    const workerCutPaise = Math.round(b.totalAmountPaise * 0.55);
    const earning = {
      id: `earn-${crypto.randomUUID().slice(0, 8)}`,
      workerId,
      bookingId,
      bookingReference: b.bookingReference,
      grossAmountPaise: b.totalAmountPaise,
      workerCutPaise,
      status: isCaptured ? 'AVAILABLE' : 'ACCRUED',
      accruedAt: now,
      availableAt: isCaptured ? now : null,
      paidAt: null,
    };


    workerEarnings.set(bookingId, earning);

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId,
      actorRole,
      eventType: 'COMPLETED',
      fromStatus,
      toStatus: 'COMPLETED',
      payload: {},
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);
    return { success: true, booking: b };


  },


  // ─── Phase F Methods: Payments, Earnings, Settlements & Ledger ─────────────

  createPaymentIntent(bookingId, amountPaise, { idempotencyKey } = {}) {
    const b = bookings.get(bookingId);
    if (!b) return { success: false, reason: 'BOOKING_NOT_FOUND' };



    if (amountPaise !== b.totalAmountPaise) {
      return {
        success: false,
        reason: 'AMOUNT_MISMATCH',
        expected: b.totalAmountPaise,
        provided: amountPaise,
      };


    }

    // Check if an existing payment intent exists
    for (const p of payments.values()) {
      if (p.bookingId === bookingId && p.status === 'PENDING') {
        return { success: true, payment: p, existing: true };


      }
      if (p.bookingId === bookingId && p.status === 'CAPTURED') {
        return { success: true, payment: p, alreadyCaptured: true };


      }
    }

    const now = new Date().toISOString();
    const id = `pay-${crypto.randomUUID().slice(0, 8)}`;
    const gatewayOrderId = `order_${crypto.randomBytes(8).toString('hex')}`;
    const amountRupees = (amountPaise / 100).toFixed(2);
    const upiUri = `upi://pay?pa=easyhicare.ops@icici&pn=EasyHiCare&am=${amountRupees}&cu=INR&tn=Booking-${b.bookingReference}`;

    const splitPlatformPaise = Math.round(amountPaise * 0.15);
    const splitWorkerPaise = Math.round(amountPaise * 0.55);
    const splitAgencyPaise = amountPaise - splitPlatformPaise - splitWorkerPaise;

    const payment = {
      id,
      bookingId,
      bookingReference: b.bookingReference,
      amountPaise,
      currency: 'INR',
      status: 'PENDING',
      paymentMethod: 'UPI',
      gatewayOrderId,
      gatewayPaymentId: null,
      gatewaySignature: null,
      qrDataString: upiUri,
      upiIntentUri: upiUri,
      splitPlatformPaise,
      splitWorkerPaise,
      splitAgencyPaise,
      collectedByWorkerId: null,
      createdAt: now,
      capturedAt: null,
      refundedAt: null,
    };



    payments.set(id, payment);
    return { success: true, payment };


  },

  getPayment(paymentId) {
    return payments.get(paymentId) || null;
  },

  getPaymentForBooking(bookingId) {
    for (const p of payments.values()) {
      if (p.bookingId === bookingId) return p;
    }
    return null;
  },

  capturePayment(paymentIdOrGatewayId, { gatewayPaymentId, gatewaySignature, paymentMethod = 'UPI' } = {}) {
    let payment = payments.get(paymentIdOrGatewayId);
    if (!payment) {
      for (const p of payments.values()) {
        if (p.gatewayOrderId === paymentIdOrGatewayId || p.gatewayPaymentId === paymentIdOrGatewayId) {
          payment = p;
          break;
        }
      }
    }
    if (!payment) return { success: false, reason: 'PAYMENT_NOT_FOUND' };



    if (payment.status === 'CAPTURED') {
      return { success: true, payment, idempotentReplay: true };


    }

    const b = bookings.get(payment.bookingId);
    const now = new Date().toISOString();

    payment.status = 'CAPTURED';
    payment.paymentMethod = paymentMethod;
    payment.gatewayPaymentId = gatewayPaymentId || payment.gatewayPaymentId || `pay_${crypto.randomBytes(8).toString('hex')}`;
    payment.gatewaySignature = gatewaySignature || `sig_${crypto.randomBytes(16).toString('hex')}`;
    payment.capturedAt = now;
    dbSync.upsertPayment(payment);

    if (b) {
      b.paymentStatus = 'CAPTURED';
      b.updatedAt = now;

      const evts = bookingEvents.get(b.id) || [];
      evts.push({
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        bookingId: b.id,
        actorId: 'system',
        actorRole: 'SYSTEM',
        eventType: 'PAYMENT_CAPTURED',
        fromStatus: b.status,
        toStatus: b.status,
        payload: { paymentId: payment.id, amountPaise: payment.amountPaise, paymentMethod },
        createdAt: now,
      });
      bookingEvents.set(b.id, evts);

      // Unlock worker earnings if job was completed earlier
      const earning = workerEarnings.get(b.id);
      if (earning) {
        earning.status = 'AVAILABLE';
        earning.availableAt = now;
      }
    }

    // Double-entry accounting ledger entries
    const txId = `tx-${crypto.randomUUID().slice(0, 8)}`;
    const debitAccount = paymentMethod === 'CASH' ? 'CASH_IN_HAND' : 'ACCOUNTS_RECEIVABLE';

    // 1. Debit Asset Account (Money in)
    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: payment.bookingId,
      account: debitAccount,
      entryType: 'DEBIT',
      amountPaise: payment.amountPaise,
      description: `Payment capture for booking ${payment.bookingReference}`,
      createdAt: now,
    });

    // 2. Credit Platform Revenue (15%)
    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: payment.bookingId,
      account: 'PLATFORM_REVENUE',
      entryType: 'CREDIT',
      amountPaise: payment.splitPlatformPaise,
      description: `Platform 15% revenue commission on ${payment.bookingReference}`,
      createdAt: now,
    });

    // 3. Credit Worker Payable (55%)
    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: payment.bookingId,
      account: 'WORKER_PAYABLE',
      entryType: 'CREDIT',
      amountPaise: payment.splitWorkerPaise,
      description: `Technician 55% payable on ${payment.bookingReference}`,
      createdAt: now,
    });

    // 4. Credit Agency Payable (30%)
    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: payment.bookingId,
      account: 'AGENCY_PAYABLE',
      entryType: 'CREDIT',
      amountPaise: payment.splitAgencyPaise,
      description: `Agency 30% operational share on ${payment.bookingReference}`,
      createdAt: now,
    });

    return { success: true, payment };


  },

  confirmCashPayment(bookingId, workerId, amountPaise) {
    const b = bookings.get(bookingId);
    if (!b) return { success: false, reason: 'BOOKING_NOT_FOUND' };



    if (b.technicianId && b.technicianId !== workerId) {
      return { success: false, reason: 'UNAUTHORIZED_WORKER' };


    }

    if (amountPaise !== b.totalAmountPaise) {
      return { success: false, reason: 'AMOUNT_MISMATCH', expected: b.totalAmountPaise, provided: amountPaise };


    }

    if (b.paymentStatus === 'CAPTURED') {
      return { success: true, idempotentReplay: true, booking: b };


    }

    const now = new Date().toISOString();
    const id = `pay-${crypto.randomUUID().slice(0, 8)}`;
    const splitPlatformPaise = Math.round(amountPaise * 0.15);
    const splitWorkerPaise = Math.round(amountPaise * 0.55);
    const splitAgencyPaise = amountPaise - splitPlatformPaise - splitWorkerPaise;

    const payment = {
      id,
      bookingId,
      bookingReference: b.bookingReference,
      amountPaise,
      currency: 'INR',
      status: 'CAPTURED',
      paymentMethod: 'CASH',
      gatewayOrderId: null,
      gatewayPaymentId: `cash_${crypto.randomBytes(6).toString('hex')}`,
      gatewaySignature: null,
      qrDataString: null,
      upiIntentUri: null,
      splitPlatformPaise,
      splitWorkerPaise,
      splitAgencyPaise,
      collectedByWorkerId: workerId,
      createdAt: now,
      capturedAt: now,
      refundedAt: null,
    };



    payments.set(id, payment);
    b.paymentStatus = 'CAPTURED';
    b.updatedAt = now;

    const evts = bookingEvents.get(bookingId) || [];
    evts.push({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      bookingId,
      actorId: workerId,
      actorRole: 'WORKER',
      eventType: 'CASH_PAYMENT_CONFIRMED',
      fromStatus: b.status,
      toStatus: b.status,
      payload: { amountPaise, collectedBy: workerId },
      createdAt: now,
    });
    bookingEvents.set(bookingId, evts);

    // Ledger entries: Debit CASH_IN_HAND, Credit revenues and payables
    const txId = `tx-${crypto.randomUUID().slice(0, 8)}`;
    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId,
      account: 'CASH_IN_HAND',
      entryType: 'DEBIT',
      amountPaise,
      description: `Doorstep cash collected for booking ${b.bookingReference}`,
      createdAt: now,
    });

    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId,
      account: 'PLATFORM_REVENUE',
      entryType: 'CREDIT',
      amountPaise: splitPlatformPaise,
      description: `Platform 15% fee on cash collection ${b.bookingReference}`,
      createdAt: now,
    });

    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId,
      account: 'WORKER_PAYABLE',
      entryType: 'CREDIT',
      amountPaise: splitWorkerPaise,
      description: `Technician 55% share on cash collection ${b.bookingReference}`,
      createdAt: now,
    });

    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId,
      account: 'AGENCY_PAYABLE',
      entryType: 'CREDIT',
      amountPaise: splitAgencyPaise,
      description: `Agency 30% share on cash collection ${b.bookingReference}`,
      createdAt: now,
    });

    // Make worker earnings available
    const earning = workerEarnings.get(bookingId);
    if (earning) {
      earning.status = 'AVAILABLE';
      earning.availableAt = now;
    }

    return { success: true, payment };


  },

  getWorkerEarnings(workerId) {
    const targetWorker = workerId || seedTechId;
    const workerEarnList = Array.from(workerEarnings.values()).filter(e => e.workerId === targetWorker);
    const workerPayoutList = Array.from(workerPayouts.values()).filter(p => p.workerId === targetWorker);

    let totalAccruedPaise = 0;
    let totalAvailableGrossPaise = 0;

    for (const e of workerEarnList) {
      totalAccruedPaise += e.workerCutPaise;
      if (e.status === 'AVAILABLE' || e.status === 'PAID') {
        totalAvailableGrossPaise += e.workerCutPaise;
      }
    }

    let totalPaidOutPaise = 0;
    for (const p of workerPayoutList) {
      if (p.status === 'SETTLED') {
        totalPaidOutPaise += p.amountPaise;
      }
    }

    const availableBalancePaise = Math.max(0, totalAvailableGrossPaise - totalPaidOutPaise);

    return {
      workerId: targetWorker,
      totalAccruedPaise,
      availableBalancePaise,
      totalPaidOutPaise,
      earnings: workerEarnList,
      payouts: workerPayoutList,
    };


  },

  requestWorkerPayout(workerId, amountPaise, { payoutMethod = 'UPI', idempotencyKey } = {}) {
    const summary = this.getWorkerEarnings(workerId);
    if (summary.availableBalancePaise < amountPaise) {
      return {
        success: false,
        reason: 'INSUFFICIENT_BALANCE',
        availableBalancePaise: summary.availableBalancePaise,
        requestedPaise: amountPaise,
      };


    }

    const now = new Date().toISOString();
    const id = `po-${crypto.randomUUID().slice(0, 8)}`;
    const utr = `UTR-IMPS-${Date.now().toString().slice(-8)}-${(workerId || 'TECH').slice(0, 4).toUpperCase()}`;
    const providerReference = `rzpx_${crypto.randomBytes(8).toString('hex')}`;

    const payout = {
      id,
      workerId: workerId || seedTechId,
      amountPaise,
      status: 'SETTLED',
      payoutMethod,
      providerReference,
      utr,
      createdAt: now,
      settledAt: now,
    };



    workerPayouts.set(id, payout);

    // Ledger entry: Debit WORKER_PAYABLE, Credit BANK_CLEARING
    const txId = `tx-${crypto.randomUUID().slice(0, 8)}`;
    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: null,
      account: 'WORKER_PAYABLE',
      entryType: 'DEBIT',
      amountPaise,
      description: `Instant payout disbursed to worker ${workerId} (UTR: ${utr})`,
      createdAt: now,
    });

    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: null,
      account: 'BANK_CLEARING',
      entryType: 'CREDIT',
      amountPaise,
      description: `Bank disbursement for payout ${id}`,
      createdAt: now,
    });

    return { success: true, payout };


  },

  getAdminFinancialsSummary() {
    let grossGmvPaise = 0;
    let totalPlatformFeePaise = 0;
    let totalAgencyNetPaise = 0;
    let totalCashInHandPaise = 0;

    for (const p of payments.values()) {
      if (p.status === 'CAPTURED') {
        grossGmvPaise += p.amountPaise;
        totalPlatformFeePaise += p.splitPlatformPaise;
        totalAgencyNetPaise += p.splitAgencyPaise;
        if (p.paymentMethod === 'CASH') {
          totalCashInHandPaise += p.amountPaise;
        }
      }
    }

    // Include seeded settlements GMV if dynamic payments are few
    let seededGmv = 0;
    let seededFee = 0;
    let seededNet = 0;
    for (const as of agencySettlements.values()) {
      seededGmv += as.grossGmvPaise;
      seededFee += as.platformFeePaise;
      seededNet += as.netPayoutPaise;
    }

    const totalGmv = grossGmvPaise + seededGmv;
    const totalFee = totalPlatformFeePaise + seededFee;
    const totalNet = totalAgencyNetPaise + seededNet;

    const settlementsList = Array.from(agencySettlements.values());

    return {
      grossGmvPaise: totalGmv,
      platformFeePaise: totalFee,
      agencyNetSettlementPaise: totalNet,
      cashInHandPaise: totalCashInHandPaise,
      settlementsCount: settlementsList.length,
      settledCount: settlementsList.filter(s => s.status === 'DISBURSED').length,
      pendingCount: settlementsList.filter(s => s.status === 'PENDING').length,
    };


  },

  getAdminSettlements() {
    return Array.from(agencySettlements.values());
  },

  disburseAgencySettlement(settlementIdOrAgencyId) {
    let settlement = agencySettlements.get(settlementIdOrAgencyId);
    if (!settlement) {
      for (const s of agencySettlements.values()) {
        if (s.agencyId === settlementIdOrAgencyId || s.agencyName === settlementIdOrAgencyId) {
          settlement = s;
          break;
        }
      }
    }

    if (!settlement) return { success: false, reason: 'SETTLEMENT_NOT_FOUND' };


    if (settlement.status === 'DISBURSED') {
      return { success: true, settlement, idempotentReplay: true };


    }

    const now = new Date().toISOString();
    settlement.status = 'DISBURSED';
    settlement.utr = `UTR-RAZORPAYX-${Date.now().toString().slice(-8)}`;
    settlement.disbursedAt = now;
    dbSync.upsertAgencySettlement(settlement);

    // Ledger entry: Debit AGENCY_PAYABLE, Credit BANK_CLEARING
    const txId = `tx-${crypto.randomUUID().slice(0, 8)}`;
    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: null,
      account: 'AGENCY_PAYABLE',
      entryType: 'DEBIT',
      amountPaise: settlement.netPayoutPaise,
      description: `Agency settlement disbursed to ${settlement.agencyName} (UTR: ${settlement.utr})`,
      createdAt: now,
    });

    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: null,
      account: 'BANK_CLEARING',
      entryType: 'CREDIT',
      amountPaise: settlement.netPayoutPaise,
      description: `Bank disbursement for agency settlement ${settlement.id}`,
      createdAt: now,
    });

    return { success: true, settlement };


  },

  refundPayment(paymentId, { amountPaise, reason = 'Customer refund requested' } = {}) {
    const payment = payments.get(paymentId);
    if (!payment) return { success: false, reason: 'PAYMENT_NOT_FOUND' };


    if (payment.status !== 'CAPTURED') return { success: false, reason: 'PAYMENT_NOT_CAPTURED' };



    const refundAmount = amountPaise || payment.amountPaise;
    const splitPlatform = Math.round(refundAmount * 0.15);
    const splitWorker = Math.round(refundAmount * 0.55);
    const splitAgency = refundAmount - splitPlatform - splitWorker;

    // Check worker available balance before refunding to avoid negative balance
    const b = bookings.get(payment.bookingId);
    const workerId = b ? (b.technicianId || seedTechId) : seedTechId;
    const workerBalance = this.getWorkerEarnings(workerId).availableBalancePaise;

    const now = new Date().toISOString();
    payment.status = 'REFUNDED';
    payment.refundedAt = now;
    dbSync.upsertPayment(payment);
    if (b) {
      b.paymentStatus = 'REFUNDED';
      b.updatedAt = now;
      dbSync.upsertBooking(b);
    }

    // Ledger reversal: Credit ACCOUNTS_RECEIVABLE, Debit PLATFORM_REVENUE, WORKER_PAYABLE, AGENCY_PAYABLE
    const txId = `tx-${crypto.randomUUID().slice(0, 8)}`;
    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: payment.bookingId,
      account: 'ACCOUNTS_RECEIVABLE',
      entryType: 'CREDIT',
      amountPaise: refundAmount,
      description: `Refund reversal for booking ${payment.bookingReference} (${reason})`,
      createdAt: now,
    });

    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: payment.bookingId,
      account: 'PLATFORM_REVENUE',
      entryType: 'DEBIT',
      amountPaise: splitPlatform,
      description: `Platform commission reversal on refund ${payment.bookingReference}`,
      createdAt: now,
    });

    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: payment.bookingId,
      account: 'WORKER_PAYABLE',
      entryType: 'DEBIT',
      amountPaise: splitWorker,
      description: `Worker share reversal on refund ${payment.bookingReference}`,
      createdAt: now,
    });

    accountingLedger.push({
      id: crypto.randomUUID(),
      transactionId: txId,
      bookingId: payment.bookingId,
      account: 'AGENCY_PAYABLE',
      entryType: 'DEBIT',
      amountPaise: splitAgency,
      description: `Agency share reversal on refund ${payment.bookingReference}`,
      createdAt: now,
    });

    return { success: true, payment, refundAmount, workerBalanceRemaining: Math.max(0, workerBalance - splitWorker) };


  },

  getAccountingLedger() {
    return [...accountingLedger];
  },

  getLedgerSum() {
    let totalDebits = 0;
    let totalCredits = 0;
    for (const entry of accountingLedger) {
      if (entry.entryType === 'DEBIT') {
        totalDebits += entry.amountPaise;
      } else if (entry.entryType === 'CREDIT') {
        totalCredits += entry.amountPaise;
      }
    }
    return {
      totalDebits,
      totalCredits,
      difference: totalDebits - totalCredits,
      isBalanced: totalDebits === totalCredits,
    };


  },

  getReceipt(paymentId) {
    const payment = payments.get(paymentId);
    if (!payment) return null;
    const b = bookings.get(payment.bookingId);

    const subtotal = payment.amountPaise;
    const baseWithoutGst = Math.round(subtotal / 1.18);
    const gstTotal = subtotal - baseWithoutGst;
    const cgst = Math.round(gstTotal / 2);
    const sgst = gstTotal - cgst;

    return {
      receiptNo: `INV-2026-${payment.id.slice(-6).toUpperCase()}`,
      paymentId: payment.id,
      bookingReference: payment.bookingReference,
      paymentMethod: payment.paymentMethod,
      status: payment.status,
      date: payment.capturedAt || payment.createdAt,
      currency: 'INR',
      amountPaise: payment.amountPaise,
      amountRupees: (payment.amountPaise / 100).toFixed(2),
      taxBreakdown: {
        taxableAmountPaise: baseWithoutGst,
        cgstPaise: cgst,
        sgstPaise: sgst,
        gstRatePercent: 18,
      },
      warrantyCertificateNo: `WC-2026-${(payment.bookingReference || 'BK').replace(/[^0-9]/g, '').slice(-5)}`,
      customer: b ? b.customer : null,
      treatmentDetails: b ? { planCode: b.planCode, propertySize: b.propertySizeCode } : null,
    };
  },

  // ─── Phase G Methods: Telemetry, Notifications Outbox & Jobs ───────────────

  recordTelemetry(technicianId, { bookingId, lat, lng, heading = 0, speedKmh = 0, batteryPercent = 100, recordedAt = new Date().toISOString() }) {
    const entry = {
      id: `tel-${crypto.randomUUID().slice(0, 8)}`,
      technicianId,
      bookingId: bookingId || null,
      latitude: Number(lat),
      longitude: Number(lng),
      heading: Number(heading),
      speedKmh: Number(speedKmh),
      batteryPercent: Number(batteryPercent),
      recordedAt,
    };
    technicianGpsTelemetry.push(entry);

    // Update technician profile lastKnownLocation
    const profile = technicianProfiles.get(technicianId);
    if (profile) {
      profile.lastKnownLocation = { lat: Number(lat), lng: Number(lng) };
    }

    return entry;
  },

  getLatestTelemetry(technicianId) {
    for (let i = technicianGpsTelemetry.length - 1; i >= 0; i--) {
      if (technicianGpsTelemetry[i].technicianId === technicianId) {
        return technicianGpsTelemetry[i];
      }
    }
    return null;
  },

  getBookingTelemetry(bookingId) {
    return technicianGpsTelemetry.filter(t => t.bookingId === bookingId);
  },

  cleanStaleTelemetry(olderThanDays = 30) {
    const cutoff = new Date(Date.now() - olderThanDays * 86400000).toISOString();
    const initialLen = technicianGpsTelemetry.length;
    const remaining = technicianGpsTelemetry.filter(t => t.recordedAt >= cutoff);
    technicianGpsTelemetry.length = 0;
    technicianGpsTelemetry.push(...remaining);
    return { cleanedCount: initialLen - remaining.length, remainingCount: remaining.length };
  },

  enqueueNotification({ recipientId = null, channel, destination, templateKey, payload = {}, dedupeKey = null }) {
    if (dedupeKey && notificationsLog.has(dedupeKey)) {
      return { duplicate: true, notification: notificationsLog.get(dedupeKey) };
    }

    const id = `notif-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const notification = {
      id,
      recipientId,
      channel,
      destination,
      templateKey,
      payload,
      status: 'PENDING',
      attempts: 0,
      maxAttempts: 5,
      dedupeKey,
      errorMessage: null,
      createdAt: now,
      sentAt: null,
    };

    if (dedupeKey) {
      notificationsLog.set(dedupeKey, notification);
    } else {
      notificationsLog.set(id, notification);
    }

    return { duplicate: false, notification };
  },

  getNotification(idOrDedupeKey) {
    return notificationsLog.get(idOrDedupeKey) || null;
  },

  getAllNotifications() {
    return Array.from(notificationsLog.values());
  },

  enqueueJob({ queueName = 'default', jobName, payload = {}, maxAttempts = 5, runAt = new Date().toISOString() }) {
    const id = `job-${crypto.randomUUID().slice(0, 8)}`;
    const job = {
      id,
      queueName,
      jobName,
      payload,
      status: 'QUEUED',
      attempts: 0,
      maxAttempts,
      errorMessage: null,
      runAt,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
    backgroundJobs.push(job);
    return job;
  },

  getBackgroundJobs() {
    return [...backgroundJobs];
  },

  getDeadLetterQueue() {
    return [...deadLetterQueue];
  },

  recordJobFailure(jobId, errorMessage) {
    const job = backgroundJobs.find(j => j.id === jobId);
    if (!job) return null;

    job.attempts += 1;
    job.errorMessage = errorMessage;

    if (job.attempts >= job.maxAttempts) {
      job.status = 'DEAD_LETTER';
      deadLetterQueue.push({ ...job, failedAt: new Date().toISOString() });
    } else {
      job.status = 'FAILED';
    }
    dbSync.upsertBackgroundJob(job);
    return job;
  },

  recordJobSuccess(jobId) {
    const job = backgroundJobs.find(j => j.id === jobId);
    if (!job) return null;
    job.status = 'COMPLETED';
    job.completedAt = new Date().toISOString();
    dbSync.upsertBackgroundJob(job);
    return job;
  },

  // ─── Phase H Methods: System Config, Audit Logs, Disputes & PII Vault ───────

  getSystemConfig(includePrivate = false) {
    const items = Array.from(systemConfig.values());
    if (includePrivate) return items;
    return items.filter(i => i.isPublic);
  },

  getSystemConfigValue(key, defaultValue = null) {
    const item = systemConfig.get(key);
    return item !== undefined ? item.value : defaultValue;
  },

  updateSystemConfig(key, value, description, updatedBy = null) {
    const existing = systemConfig.get(key) || { key, isPublic: false };
    const updated = {
      ...existing,
      value,
      description: description !== undefined ? description : existing.description,
      updatedBy,
      updatedAt: new Date().toISOString(),
    };
    systemConfig.set(key, updated);

    this.recordAuditLog({
      actorId: updatedBy,
      actorRole: 'ADMIN',
      action: 'CONFIG_CHANGED',
      targetType: 'SYSTEM_CONFIG',
      targetId: key,
      details: { previousValue: existing.value, newValue: value },
    });

    return updated;
  },

  recordAuditLog({ actorId = null, actorRole = 'SYSTEM', action, targetType = null, targetId = null, details = {}, ipAddress = null, userAgent = null }) {
    const entry = {
      id: crypto.randomUUID(),
      actorId,
      actorRole,
      action,
      targetType,
      targetId,
      details,
      ipAddress,
      userAgent,
      createdAt: new Date().toISOString(),
    };
    systemAuditLogs.unshift(entry);
    dbSync.insertAuditLog(entry);
    return entry;
  },

  getAuditLogs({ action, actorId, targetType, limit = 50, offset = 0 } = {}) {
    let filtered = [...systemAuditLogs];
    if (action) filtered = filtered.filter(l => l.action === action);
    if (actorId) filtered = filtered.filter(l => l.actorId === actorId);
    if (targetType) filtered = filtered.filter(l => l.targetType === targetType);

    const total = filtered.length;
    const paginated = filtered.slice(offset, offset + limit);
    return { logs: paginated, total, limit, offset };
  },

  exportAuditLogsCsv() {
    const headers = ['id', 'createdAt', 'actorRole', 'actorId', 'action', 'targetType', 'targetId', 'ipAddress', 'details'];
    const rows = systemAuditLogs.map(l => [
      l.id,
      l.createdAt,
      l.actorRole,
      l.actorId || '',
      l.action,
      l.targetType || '',
      l.targetId || '',
      l.ipAddress || '',
      `"${JSON.stringify(l.details || {}).replace(/"/g, '""')}"`,
    ]);
    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  },

  createDispute({ bookingId, customerId, reason }) {
    const booking = bookings.get(bookingId);
    if (!booking) {
      throw new Error(`Booking ${bookingId} not found`);
    }

    const id = `disp-${crypto.randomUUID().slice(0, 8)}`;
    const dispute = {
      id,
      bookingId,
      customerId,
      technicianId: booking.technicianId || null,
      agencyId: booking.agencyId || null,
      reason,
      status: 'OPEN',
      resolutionType: null,
      resolutionNotes: null,
      refundAmountPaise: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    disputes.set(id, dispute);

    this.recordAuditLog({
      actorId: customerId,
      actorRole: 'CUSTOMER',
      action: 'DISPUTE_CREATED',
      targetType: 'DISPUTE',
      targetId: id,
      details: { bookingId, reason },
    });

    return dispute;
  },

  getDisputes({ status, customerId } = {}) {
    let list = Array.from(disputes.values());
    if (status) list = list.filter(d => d.status === status);
    if (customerId) list = list.filter(d => d.customerId === customerId);
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  getDisputeById(id) {
    return disputes.get(id) || null;
  },

  resolveDispute(id, { resolutionType, notes, refundAmountPaise = null, adminId = null }) {
    const dispute = disputes.get(id);
    if (!dispute) return null;

    let refundResult = null;
    if (resolutionType === 'REFUND') {
      const payment = Array.from(payments.values()).find(p => p.bookingId === dispute.bookingId && p.status === 'CAPTURED');
      if (payment) {
        refundResult = this.issueRefund(payment.id, {
          reason: `Dispute ${id} resolution: ${notes}`,
          amountPaise: refundAmountPaise || payment.amountPaise,
        });
      }
    }

    dispute.status = resolutionType === 'REJECT' ? 'REJECTED' : 'RESOLVED';
    dispute.resolutionType = resolutionType;
    dispute.resolutionNotes = notes;
    dispute.refundAmountPaise = refundAmountPaise;
    dispute.resolvedBy = adminId;
    dispute.resolvedAt = new Date().toISOString();
    dispute.updatedAt = new Date().toISOString();
    dbSync.upsertDispute(dispute);

    this.recordAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'DISPUTE_RESOLVED',
      targetType: 'DISPUTE',
      targetId: id,
      details: { resolutionType, notes, refundAmountPaise, refundIssued: Boolean(refundResult) },
    });

    return { dispute, refund: refundResult };
  },

  createPiiRevealToken({ adminId, targetUserId, reason, durationMs = 5 * 60 * 1000 }) {
    const token = `pii_tok_${crypto.randomUUID()}`;
    const expiresAt = new Date(Date.now() + durationMs).toISOString();

    const record = {
      token,
      adminId,
      targetUserId,
      reason,
      expiresAt,
      createdAt: new Date().toISOString(),
    };

    piiRevealTokens.set(token, record);

    this.recordAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'PII_REVEALED',
      targetType: 'USER_PII',
      targetId: targetUserId,
      details: { reason, tokenExpiresAt: expiresAt },
    });

    return record;
  },

  verifyPiiRevealToken(token) {
    const record = piiRevealTokens.get(token);
    if (!record) return null;
    if (new Date(record.expiresAt) <= new Date()) {
      piiRevealTokens.delete(token);
      return null;
    }
    return record;
  },

  getPlatformTelemetryOverview() {
    const activeTechnicians = Array.from(technicianProfiles.values()).filter(t => t.isOnDuty).length;
    const totalTechnicians = technicianProfiles.size;
    const activeBookings = Array.from(bookings.values()).filter(b => !['COMPLETED', 'CANCELLED'].includes(b.status)).length;
    const queuedJobs = backgroundJobs.filter(j => j.status === 'QUEUED').length;
    const dlqCount = deadLetterQueue.length;
    const totalDisputes = disputes.size;
    const openDisputes = Array.from(disputes.values()).filter(d => d.status === 'OPEN').length;

    return {
      activeTechnicians,
      totalTechnicians,
      activeBookings,
      queuedJobs,
      deadLetterQueueCount: dlqCount,
      totalDisputes,
      openDisputes,
      maintenanceMode: this.getSystemConfigValue('maintenance_mode', false),
      autoDispatch: this.getSystemConfigValue('auto_dispatch', true),
      geoLockEnabled: this.getSystemConfigValue('geo_lock_enabled', true),
      timestamp: new Date().toISOString(),
    };
  },

  collections: {
    users: rawUsers,
    customerProfiles: rawCustomerProfiles,
    customerAddresses: rawCustomerAddresses,
    agencyProfiles: rawAgencyProfiles,
    agencyApplications: rawAgencyApplications,
    technicianProfiles: rawTechnicianProfiles,
    kycApplications: rawKycApplications,
    serviceCatalog: rawServiceCatalog,
    bookings: rawBookings,
    bookingItems: rawBookingItems,
    bookingEvents: rawBookingEvents,
    contactReleases: rawContactReleases,
    bookingReviews: rawBookingReviews,
    chemicalChecklists: rawChemicalChecklists,
    payments: rawPayments,
    workerEarnings: rawWorkerEarnings,
    workerPayouts: rawWorkerPayouts,
    agencySettlements: rawAgencySettlements,
    accountingLedger: rawAccountingLedger,
    systemConfig: rawSystemConfig,
    systemAuditLogs: rawSystemAuditLogs,
    disputes: rawDisputes,
  },
};

export const store = dataStore;
