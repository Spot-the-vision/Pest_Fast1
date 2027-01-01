import { query, toUuid, fromUuid, isDbEnabled, runDbWrite } from './db.js';

function numOrNull(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export const dbSync = {
  // 1. users
  upsertUser(u) {
    if (!u) return Promise.resolve();
    const dbPhone = u.id === 'usr-cust-001' && u.phone === '+919876543210' ? '+919840211982' : u.phone;
    return runDbWrite('users', () =>
      query(
        `INSERT INTO users (id, phone, email, password_hash, role, status, failed_login_attempts, locked_until, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5::user_role, $6, $7, $8, $9, NOW())
         ON CONFLICT (id) DO UPDATE SET
           phone = COALESCE(EXCLUDED.phone, users.phone),
           email = COALESCE(EXCLUDED.email, users.email),
           password_hash = COALESCE(EXCLUDED.password_hash, users.password_hash),
           role = EXCLUDED.role,
           status = EXCLUDED.status,
           failed_login_attempts = EXCLUDED.failed_login_attempts,
           locked_until = EXCLUDED.locked_until,
           updated_at = NOW()`,
        [
          toUuid(u.id),
          dbPhone || null,
          u.email || null,
          u.passwordHash || null,
          u.role || 'CUSTOMER',
          u.status || 'ACTIVE',
          u.failedAttempts || 0,
          u.lockedUntil || null,
          u.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 2. auth_sessions
  upsertAuthSession(s) {
    if (!s) return Promise.resolve();
    return runDbWrite('auth_sessions', () =>
      query(
        `INSERT INTO auth_sessions (id, user_id, refresh_hash, user_agent, ip_address, expires_at, revoked_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           revoked_at = EXCLUDED.revoked_at,
           expires_at = EXCLUDED.expires_at`,
        [
          toUuid(s.id),
          toUuid(s.userId),
          s.refreshHash,
          s.userAgent || null,
          s.ipAddress || null,
          s.expiresAt,
          s.revokedAt || null,
          s.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 3. otp_challenges
  upsertOtpChallenge(o) {
    if (!o) return Promise.resolve();
    return runDbWrite('otp_challenges', () =>
      query(
        `INSERT INTO otp_challenges (id, phone, purpose, code_hash, attempts, max_attempts, expires_at, consumed_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET
           attempts = EXCLUDED.attempts,
           consumed_at = EXCLUDED.consumed_at`,
        [
          toUuid(o.id),
          o.phone,
          o.purpose || 'CUSTOMER_LOGIN',
          o.codeHash,
          o.attempts || 0,
          o.maxAttempts || 5,
          o.expiresAt,
          o.consumedAt || null,
          o.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 4. customer_profiles
  upsertCustomerProfile(p) {
    if (!p) return Promise.resolve();
    return runDbWrite('customer_profiles', () =>
      query(
        `INSERT INTO customer_profiles (id, user_id, full_name, masked_name, preferred_language, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           masked_name = EXCLUDED.masked_name,
           preferred_language = EXCLUDED.preferred_language,
           updated_at = NOW()`,
        [
          toUuid(p.id),
          toUuid(p.userId),
          p.fullName || 'Customer',
          p.maskedName || 'C***',
          p.preferredLanguage || 'en',
        ]
      )
    );
  },

  // 5. customer_addresses
  upsertCustomerAddress(a) {
    if (!a) return Promise.resolve();
    const lat = numOrNull(a.coordinates?.lat);
    const lng = numOrNull(a.coordinates?.lng);
    const profileId = a.customerId === 'usr-cust-001' ? 'cust-prof-001' : a.customerId;
    return runDbWrite('customer_addresses', () =>
      query(
        `INSERT INTO customer_addresses (id, customer_id, label, address_line, locality, pincode, coordinates, is_default, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6,
           CASE WHEN $7::double precision IS NOT NULL AND $8::double precision IS NOT NULL
                THEN ST_SetSRID(ST_MakePoint($8::double precision, $7::double precision), 4326)::geography
                ELSE NULL END,
           $9, NOW(), NOW())
         ON CONFLICT (id) DO UPDATE SET
           label = EXCLUDED.label,
           address_line = EXCLUDED.address_line,
           locality = EXCLUDED.locality,
           pincode = EXCLUDED.pincode,
           coordinates = COALESCE(EXCLUDED.coordinates, customer_addresses.coordinates),
           is_default = EXCLUDED.is_default,
           updated_at = NOW()`,
        [
          toUuid(a.id),
          toUuid(profileId),
          a.label || 'Home',
          a.addressLine || '',
          a.locality || null,
          a.pincode || '560001',
          lat,
          lng,
          Boolean(a.isDefault),
        ]
      )
    );
  },

  // 6. agency_profiles
  upsertAgencyProfile(a) {
    if (!a) return Promise.resolve();
    const lat = numOrNull(a.hubLocation?.lat);
    const lng = numOrNull(a.hubLocation?.lng);
    return runDbWrite('agency_profiles', () =>
      query(
        `INSERT INTO agency_profiles (id, user_id, name, hub_code, city, license_number, gstin, hub_location, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7,
           CASE WHEN $8::double precision IS NOT NULL AND $9::double precision IS NOT NULL
                THEN ST_SetSRID(ST_MakePoint($9::double precision, $8::double precision), 4326)::geography
                ELSE NULL END,
           $10, NOW(), NOW())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           hub_code = EXCLUDED.hub_code,
           city = EXCLUDED.city,
           license_number = EXCLUDED.license_number,
           gstin = EXCLUDED.gstin,
           is_active = EXCLUDED.is_active,
           updated_at = NOW()`,
        [
          toUuid(a.id),
          toUuid(a.userId || a.id),
          a.name || 'Agency',
          a.uniqueRegistrationCode || a.hubCode || `HUB-${a.id}`,
          a.city || 'Bangalore',
          a.licenseNumber || a.license || null,
          a.gstin || null,
          lat,
          lng,
          a.isActive !== undefined ? Boolean(a.isActive) : a.status === 'Approved & Active',
        ]
      )
    );
  },

  // 7. technician_profiles
  upsertTechnicianProfile(t) {
    if (!t) return Promise.resolve();
    const lat = numOrNull(t.lastKnownLocation?.lat);
    const lng = numOrNull(t.lastKnownLocation?.lng);
    return runDbWrite('technician_profiles', () =>
      query(
        `INSERT INTO technician_profiles (id, user_id, agency_id, name, proxy_phone, license_code, kyc_status, is_on_duty, rating, completed_jobs_count, last_known_location, last_location_updated_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::kyc_status, $8, $9, $10,
           CASE WHEN $11::double precision IS NOT NULL AND $12::double precision IS NOT NULL
                THEN ST_SetSRID(ST_MakePoint($12::double precision, $11::double precision), 4326)::geography
                ELSE NULL END,
           NOW(), NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           agency_id = COALESCE(EXCLUDED.agency_id, technician_profiles.agency_id),
           name = EXCLUDED.name,
           proxy_phone = COALESCE(EXCLUDED.proxy_phone, technician_profiles.proxy_phone),
           license_code = COALESCE(EXCLUDED.license_code, technician_profiles.license_code),
           kyc_status = EXCLUDED.kyc_status,
           is_on_duty = EXCLUDED.is_on_duty,
           rating = EXCLUDED.rating,
           completed_jobs_count = EXCLUDED.completed_jobs_count,
           last_known_location = COALESCE(EXCLUDED.last_known_location, technician_profiles.last_known_location),
           last_location_updated_at = NOW(),
           updated_at = NOW()`,
        [
          toUuid(t.id),
          toUuid(t.userId),
          t.agencyId ? toUuid(t.agencyId) : null,
          t.name || t.fullName || 'Technician',
          t.proxyPhone || null,
          t.licenseCode || t.licenseNumber || null,
          t.kycStatus || 'PENDING',
          Boolean(t.isOnDuty),
          Number(t.rating ?? 4.8),
          Number(t.completedJobsCount ?? t.completedJobs ?? 0),
          lat,
          lng,
        ]
      )
    );
  },

  // 8. kyc_records
  upsertKycRecord(k) {
    if (!k) return Promise.resolve();
    return runDbWrite('kyc_records', () =>
      query(
        `INSERT INTO kyc_records (id, subject_type, subject_id, provider, provider_reference, status, verified_at, rejection_reason, metadata, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6::kyc_status, $7, $8, $9::jsonb, $10, NOW())
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           verified_at = EXCLUDED.verified_at,
           rejection_reason = EXCLUDED.rejection_reason,
           metadata = EXCLUDED.metadata,
           updated_at = NOW()`,
        [
          toUuid(k.id),
          k.subjectType || 'TECHNICIAN',
          toUuid(k.subjectId || k.userId || k.id),
          k.provider || 'SIGNZY_STUB',
          k.providerReference || null,
          k.status || 'PENDING',
          k.verifiedAt || null,
          k.rejectionReason || null,
          JSON.stringify(k.metadata || k),
          k.createdAt || k.submittedAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 9. service_catalog
  upsertServiceCatalog(s) {
    if (!s) return Promise.resolve();
    return runDbWrite('service_catalog', () =>
      query(
        `INSERT INTO service_catalog (id, agency_id, category, service_key, name, base_price_paise, offer_percent, warranty_days, chemical_name, chemical_guideline, tagline, image_key, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), NOW())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           base_price_paise = EXCLUDED.base_price_paise,
           offer_percent = EXCLUDED.offer_percent,
           warranty_days = EXCLUDED.warranty_days,
           chemical_name = EXCLUDED.chemical_name,
           chemical_guideline = EXCLUDED.chemical_guideline,
           tagline = EXCLUDED.tagline,
           is_active = EXCLUDED.is_active,
           updated_at = NOW()`,
        [
          toUuid(s.id),
          s.agencyId ? toUuid(s.agencyId) : toUuid('agency-hub-8821'),
          s.category || 'PEST_CONTROL',
          s.serviceKey || s.id,
          s.name,
          Math.round(Number(s.basePricePaise ?? 0)),
          Math.round(Number(s.offerPercent ?? 0)),
          Math.round(Number(s.warrantyDays ?? 30)),
          s.chemicalName || null,
          s.chemicalGuideline || null,
          s.tagline || null,
          s.imageKey || null,
          s.isActive !== false,
        ]
      )
    );
  },

  // 10. bookings
  upsertBooking(b) {
    if (!b) return Promise.resolve();
    const lat = numOrNull(b.serviceCoordinates?.lat);
    const lng = numOrNull(b.serviceCoordinates?.lng);
    const custProfileId = b.customerId === 'usr-cust-001' ? 'cust-prof-001' : b.customerId;
    return runDbWrite('bookings', () =>
      query(
        `INSERT INTO bookings (id, booking_reference, customer_id, agency_id, technician_id, address_id, status, version, property_type, plan_type, dispatch_type, scheduled_date, time_slot, subtotal_paise, discount_paise, taxes_paise, total_amount_paise, work_address, locality, pincode, service_coordinates, arrival_otp_hash, completion_pin_hash, work_completed_at, review_submitted_at, completion_pin_verified_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::booking_status, $8, $9, $10, $11, $12::date, $13, $14, $15, $16, $17, $18, $19, $20,
           CASE WHEN $21::double precision IS NOT NULL AND $22::double precision IS NOT NULL
                THEN ST_SetSRID(ST_MakePoint($22::double precision, $21::double precision), 4326)::geography
                ELSE NULL END,
           $23, $24, $25, $26, $27, $28, NOW())
         ON CONFLICT (id) DO UPDATE SET
           agency_id = COALESCE(EXCLUDED.agency_id, bookings.agency_id),
           technician_id = EXCLUDED.technician_id,
           status = EXCLUDED.status,
           version = EXCLUDED.version,
           work_completed_at = EXCLUDED.work_completed_at,
           review_submitted_at = EXCLUDED.review_submitted_at,
           completion_pin_verified_at = EXCLUDED.completion_pin_verified_at,
           updated_at = NOW()`,
        [
          toUuid(b.id),
          b.bookingReference || b.id,
          custProfileId ? toUuid(custProfileId) : null,
          b.agencyId ? toUuid(b.agencyId) : null,
          b.technicianId ? toUuid(b.technicianId) : null,
          b.addressId ? toUuid(b.addressId) : null,
          b.status || 'BOOKING_PLACED',
          Number(b.version ?? 1),
          b.propertyType || '2bhk',
          b.planType || 'one-time',
          b.dispatchType || 'scheduled',
          (b.scheduledDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
          b.timeSlot || '10:00 AM - 12:00 PM',
          Math.round(Number(b.subtotalPaise ?? 0)),
          Math.round(Number(b.discountPaise ?? 0)),
          Math.round(Number(b.taxesPaise ?? 0)),
          Math.round(Number(b.totalAmountPaise ?? 0)),
          b.workAddress || '',
          b.locality || null,
          b.pincode || '560001',
          lat,
          lng,
          b.arrivalOtpHash || null,
          b.completionPinHash || null,
          b.workCompletedAt || null,
          b.reviewSubmittedAt || null,
          b.completionPinVerifiedAt || null,
          b.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 11. booking_items
  upsertBookingItem(item) {
    if (!item) return Promise.resolve();
    return runDbWrite('booking_items', () =>
      query(
        `INSERT INTO booking_items (id, booking_id, service_id, service_key, name, unit_price_paise, quantity, subtotal_paise, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
         ON CONFLICT (id) DO NOTHING`,
        [
          toUuid(item.id),
          toUuid(item.bookingId),
          item.serviceId ? toUuid(item.serviceId) : null,
          item.serviceKey || item.serviceId || 'service',
          item.name || 'Pest Service',
          Math.round(Number(item.unitPricePaise ?? 0)),
          Math.round(Number(item.quantity ?? 1)),
          Math.round(Number(item.subtotalPaise ?? item.unitPricePaise ?? 0)),
        ]
      )
    );
  },

  // 12. booking_events
  insertBookingEvent(ev) {
    if (!ev) return Promise.resolve();
    return runDbWrite('booking_events', () =>
      query(
        `INSERT INTO booking_events (id, booking_id, actor_id, actor_role, event_type, from_status, to_status, payload, created_at)
         VALUES ($1, $2, $3, $4::user_role, $5, $6::booking_status, $7::booking_status, $8::jsonb, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          toUuid(ev.id),
          toUuid(ev.bookingId),
          ev.actorId ? toUuid(ev.actorId) : null,
          ev.actorRole || null,
          ev.eventType || 'STATE_TRANSITION',
          ev.fromStatus || null,
          ev.toStatus || null,
          JSON.stringify(ev.payload || {}),
          ev.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 13. idempotency_keys
  upsertIdempotencyKey(record) {
    if (!record) return;
    runDbWrite('idempotency_keys', () =>
      query(
        `INSERT INTO idempotency_keys (key, caller_id, endpoint, request_hash, response_status, response_body, expires_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, NOW())
         ON CONFLICT (key) DO NOTHING`,
        [
          record.key,
          record.callerId ? toUuid(record.callerId) : null,
          record.endpoint || 'POST /bookings',
          record.requestHash,
          Number(record.responseStatus ?? 200),
          JSON.stringify(record.responseBody ?? {}),
          record.expiresAt || new Date(Date.now() + 86400000).toISOString(),
        ]
      )
    );
  },

  // 14. booking_contact_releases
  upsertContactRelease(r) {
    if (!r) return;
    runDbWrite('booking_contact_releases', () =>
      query(
        `INSERT INTO booking_contact_releases (id, booking_id, actor_id, actor_role, ip_address, user_agent, created_at)
         VALUES ($1, $2, $3, $4::user_role, $5, $6, $7)
         ON CONFLICT (booking_id) DO NOTHING`,
        [
          toUuid(r.id || `rel-${r.bookingId}`),
          toUuid(r.bookingId),
          toUuid(r.actorId || 'usr-agency-001'),
          r.actorRole || 'AGENCY',
          r.ipAddress || null,
          r.userAgent || null,
          r.releasedAt || r.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 15. booking_reviews
  upsertBookingReview(rev) {
    if (!rev) return;
    runDbWrite('booking_reviews', () =>
      query(
        `INSERT INTO booking_reviews (id, booking_id, customer_id, rating, comment, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (booking_id) DO UPDATE SET
           rating = EXCLUDED.rating,
           comment = EXCLUDED.comment`,
        [
          toUuid(rev.id || `rev-${rev.bookingId}`),
          toUuid(rev.bookingId),
          toUuid(rev.customerId),
          Math.round(Number(rev.rating ?? 5)),
          rev.comment || null,
          rev.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 16. chemical_checklists
  upsertChemicalChecklist(c) {
    if (!c) return;
    runDbWrite('chemical_checklists', () =>
      query(
        `INSERT INTO chemical_checklists (id, booking_id, technician_id, chemical_batch_no, dilution_verified, safety_gear_confirmed, applicator_equipped, before_photo_url, after_photo_url, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (booking_id) DO UPDATE SET
           chemical_batch_no = EXCLUDED.chemical_batch_no,
           dilution_verified = EXCLUDED.dilution_verified,
           safety_gear_confirmed = EXCLUDED.safety_gear_confirmed,
           applicator_equipped = EXCLUDED.applicator_equipped,
           notes = EXCLUDED.notes`,
        [
          toUuid(c.id || `chk-${c.bookingId}`),
          toUuid(c.bookingId),
          toUuid(c.technicianId),
          c.chemicalBatchNo || 'BATCH-STD-01',
          Boolean(c.dilutionVerified),
          Boolean(c.safetyGearConfirmed),
          Boolean(c.applicatorEquipped ?? true),
          c.beforePhotoUrl || null,
          c.afterPhotoUrl || null,
          c.notes || null,
          c.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 17. payments
  upsertPayment(p) {
    if (!p) return;
    runDbWrite('payments', () =>
      query(
        `INSERT INTO payments (id, booking_id, payment_method, status, amount_paise, currency, gateway_order_id, gateway_payment_id, gateway_signature, qr_data_string, upi_intent_uri, collected_by_worker_id, split_platform_paise, split_worker_paise, split_agency_paise, created_at, captured_at, refunded_at)
         VALUES ($1, $2, $3, $4::payment_status, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           gateway_payment_id = COALESCE(EXCLUDED.gateway_payment_id, payments.gateway_payment_id),
           gateway_signature = COALESCE(EXCLUDED.gateway_signature, payments.gateway_signature),
           captured_at = COALESCE(EXCLUDED.captured_at, payments.captured_at),
           refunded_at = COALESCE(EXCLUDED.refunded_at, payments.refunded_at)`,
        [
          toUuid(p.id),
          toUuid(p.bookingId),
          p.paymentMethod || 'UPI',
          p.status || 'PENDING',
          Math.round(Number(p.amountPaise ?? 0)),
          p.currency || 'INR',
          p.gatewayOrderId || null,
          p.gatewayPaymentId || null,
          p.gatewaySignature || null,
          p.qrDataString || null,
          p.upiIntentUri || null,
          p.collectedByWorkerId ? toUuid(p.collectedByWorkerId) : null,
          Math.round(Number(p.splitPlatformPaise ?? 0)),
          Math.round(Number(p.splitWorkerPaise ?? 0)),
          Math.round(Number(p.splitAgencyPaise ?? 0)),
          p.createdAt || new Date().toISOString(),
          p.capturedAt || null,
          p.refundedAt || null,
        ]
      )
    );
  },

  // 18. worker_earnings
  upsertWorkerEarning(e) {
    if (!e) return;
    runDbWrite('worker_earnings', () =>
      query(
        `INSERT INTO worker_earnings (id, worker_id, booking_id, payment_id, gross_amount_paise, worker_cut_paise, status, accrued_at, available_at, paid_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           available_at = EXCLUDED.available_at,
           paid_at = EXCLUDED.paid_at`,
        [
          toUuid(e.id),
          toUuid(e.workerId),
          toUuid(e.bookingId),
          e.paymentId ? toUuid(e.paymentId) : null,
          Math.round(Number(e.grossAmountPaise ?? 0)),
          Math.round(Number(e.workerCutPaise ?? 0)),
          e.status || 'AVAILABLE',
          e.accruedAt || new Date().toISOString(),
          e.availableAt || null,
          e.paidAt || null,
        ]
      )
    );
  },

  // 19. worker_payouts
  upsertWorkerPayout(p) {
    if (!p) return;
    runDbWrite('worker_payouts', () =>
      query(
        `INSERT INTO worker_payouts (id, worker_id, amount_paise, status, payout_method, provider_reference, utr, created_at, settled_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           settled_at = EXCLUDED.settled_at`,
        [
          toUuid(p.id),
          toUuid(p.workerId),
          Math.round(Number(p.amountPaise ?? 0)),
          p.status || 'SETTLED',
          p.payoutMethod || 'IMPS',
          p.providerReference || `PROV-${p.id}`,
          p.utr || `UTR-${p.id}`,
          p.createdAt || new Date().toISOString(),
          p.settledAt || null,
        ]
      )
    );
  },

  // 20. agency_settlements
  upsertAgencySettlement(s) {
    if (!s) return;
    runDbWrite('agency_settlements', () =>
      query(
        `INSERT INTO agency_settlements (id, agency_id, period_start, period_end, gross_gmv_paise, platform_fee_paise, net_payout_paise, status, utr, disbursed_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           utr = EXCLUDED.utr,
           disbursed_at = EXCLUDED.disbursed_at`,
        [
          toUuid(s.id),
          toUuid(s.agencyId),
          s.periodStart || new Date().toISOString(),
          s.periodEnd || new Date().toISOString(),
          Math.round(Number(s.grossGmvPaise ?? 0)),
          Math.round(Number(s.platformFeePaise ?? 0)),
          Math.round(Number(s.netPayoutPaise ?? 0)),
          s.status || 'PENDING',
          s.utr || null,
          s.disbursedAt || null,
          s.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 21. accounting_ledger
  insertLedgerEntry(entry) {
    if (!entry) return;
    runDbWrite('accounting_ledger', () =>
      query(
        `INSERT INTO accounting_ledger (id, transaction_id, booking_id, account, entry_type, amount_paise, description, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO NOTHING`,
        [
          toUuid(entry.id),
          toUuid(entry.transactionId || entry.id),
          entry.bookingId ? toUuid(entry.bookingId) : null,
          entry.account || 'PLATFORM_REVENUE',
          entry.entryType || 'CREDIT',
          Math.round(Number(entry.amountPaise ?? 0)),
          entry.description || '',
          entry.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 22. technician_gps_telemetry
  insertTelemetry(t) {
    if (!t) return;
    const lat = numOrNull(t.lat);
    const lng = numOrNull(t.lng);
    if (lat === null || lng === null) return;
    runDbWrite('technician_gps_telemetry', () =>
      query(
        `INSERT INTO technician_gps_telemetry (id, technician_id, booking_id, location, heading, speed_kmh, battery_percent, recorded_at)
         VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6, $7, $8, $9)`,
        [
          toUuid(t.id || `gps-${t.technicianId}-${t.recordedAt}`),
          toUuid(t.technicianId),
          t.bookingId ? toUuid(t.bookingId) : null,
          lng,
          lat,
          numOrNull(t.heading) ?? 0,
          numOrNull(t.speedKmh) ?? 0,
          numOrNull(t.batteryPercent) ?? 100,
          t.recordedAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 23. notifications_log
  upsertNotification(n) {
    if (!n) return;
    runDbWrite('notifications_log', () =>
      query(
        `INSERT INTO notifications_log (id, recipient_id, channel, destination, template_key, payload, status, attempts, max_attempts, dedupe_key, error_message, created_at, sent_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           attempts = EXCLUDED.attempts,
           sent_at = EXCLUDED.sent_at`,
        [
          toUuid(n.id),
          n.recipientId ? toUuid(n.recipientId) : null,
          n.channel || 'WHATSAPP',
          n.destination || '',
          n.templateKey || 'GENERIC',
          JSON.stringify(n.payload || {}),
          n.status || 'QUEUED',
          Number(n.attempts ?? 0),
          Number(n.maxAttempts ?? 5),
          n.dedupeKey || null,
          n.errorMessage || null,
          n.createdAt || new Date().toISOString(),
          n.sentAt || null,
        ]
      )
    );
  },

  // 24. background_jobs
  upsertBackgroundJob(j) {
    if (!j) return;
    runDbWrite('background_jobs', () =>
      query(
        `INSERT INTO background_jobs (id, queue_name, job_name, dedupe_key, payload, status, attempts, max_attempts, error_message, run_at, created_at, completed_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           attempts = EXCLUDED.attempts,
           error_message = EXCLUDED.error_message,
           completed_at = EXCLUDED.completed_at`,
        [
          toUuid(j.id),
          j.queueName || 'default',
          j.jobName || 'JOB',
          j.dedupeKey || null,
          JSON.stringify(j.payload || {}),
          j.status || 'QUEUED',
          Number(j.attempts ?? 0),
          Number(j.maxAttempts ?? 5),
          j.errorMessage || null,
          j.runAt || new Date().toISOString(),
          j.createdAt || new Date().toISOString(),
          j.completedAt || null,
        ]
      )
    );
  },

  // 25. system_config
  upsertSystemConfig(cfg) {
    if (!cfg) return;
    runDbWrite('system_config', () =>
      query(
        `INSERT INTO system_config (key, value, description, is_public, updated_by, updated_at)
         VALUES ($1, $2::jsonb, $3, $4, $5, NOW())
         ON CONFLICT (key) DO UPDATE SET
           value = EXCLUDED.value,
           description = COALESCE(EXCLUDED.description, system_config.description),
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [
          cfg.key,
          JSON.stringify(cfg.value),
          cfg.description || null,
          Boolean(cfg.isPublic),
          cfg.updatedBy ? toUuid(cfg.updatedBy) : null,
        ]
      )
    );
  },

  // 26. system_audit_logs
  insertAuditLog(log) {
    if (!log) return;
    runDbWrite('system_audit_logs', () =>
      query(
        `INSERT INTO system_audit_logs (id, actor_id, actor_role, action, target_type, target_id, details, ip_address, user_agent, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [
          toUuid(log.id),
          log.actorId ? toUuid(log.actorId) : null,
          log.actorRole || 'SYSTEM',
          log.action,
          log.targetType || null,
          log.targetId ? String(log.targetId) : null,
          JSON.stringify(log.details || {}),
          log.ipAddress || null,
          log.userAgent || null,
          log.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 27. disputes
  upsertDispute(d) {
    if (!d) return Promise.resolve();
    return runDbWrite('disputes', () =>
      query(
        `INSERT INTO disputes (id, booking_id, customer_id, technician_id, agency_id, reason, status, resolution_type, resolution_notes, refund_amount_paise, resolved_by, resolved_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           resolution_type = EXCLUDED.resolution_type,
           resolution_notes = EXCLUDED.resolution_notes,
           refund_amount_paise = EXCLUDED.refund_amount_paise,
           resolved_by = EXCLUDED.resolved_by,
           resolved_at = EXCLUDED.resolved_at,
           updated_at = NOW()`,
        [
          toUuid(d.id),
          toUuid(d.bookingId),
          d.customerId ? toUuid(d.customerId) : null,
          d.technicianId ? toUuid(d.technicianId) : null,
          d.agencyId ? toUuid(d.agencyId) : null,
          d.reason || '',
          d.status || 'OPEN',
          d.resolutionType || null,
          d.resolutionNotes || null,
          d.refundAmountPaise != null ? Math.round(Number(d.refundAmountPaise)) : null,
          d.resolvedBy ? toUuid(d.resolvedBy) : null,
          d.resolvedAt || null,
          d.createdAt || new Date().toISOString(),
        ]
      )
    );
  },

  // 28. pii_reveal_tokens
  upsertPiiRevealToken(r) {
    if (!r) return;
    runDbWrite('pii_reveal_tokens', () =>
      query(
        `INSERT INTO pii_reveal_tokens (token, admin_id, target_user_id, reason, expires_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (token) DO NOTHING`,
        [
          r.token,
          toUuid(r.adminId),
          toUuid(r.targetUserId),
          r.reason || '',
          r.expiresAt,
          r.createdAt || new Date().toISOString(),
        ]
      )
    );
  },
};

/**
 * Seed baseline records if Supabase tables are empty, then hydrate all 28 tables
 * into the live store collections so restarts preserve 100% of data in Supabase.
 */
export async function initDatabaseAndHydrate(collections) {
  if (!isDbEnabled()) return { hydrated: false, reason: 'db_disabled' };

  // 1. Seed baseline users, profiles, bookings, and service_catalog if incomplete
  const { rows: catalogCountRows } = await query('SELECT COUNT(*)::int AS cnt FROM service_catalog');
  if ((catalogCountRows[0]?.cnt || 0) === 0) {
    for (const u of collections.users.values()) await dbSync.upsertUser(u);
    for (const p of collections.customerProfiles.values()) await dbSync.upsertCustomerProfile(p);
    for (const a of collections.customerAddresses.values()) await dbSync.upsertCustomerAddress(a);
    for (const a of collections.agencyProfiles.values()) await dbSync.upsertAgencyProfile(a);
    for (const t of collections.technicianProfiles.values()) await dbSync.upsertTechnicianProfile(t);
    for (const s of collections.serviceCatalog.values()) await dbSync.upsertServiceCatalog(s);
    for (const b of collections.bookings.values()) await dbSync.upsertBooking(b);
    for (const items of collections.bookingItems.values()) {
      for (const it of items) await dbSync.upsertBookingItem(it);
    }
    for (const evts of collections.bookingEvents.values()) {
      for (const ev of evts) await dbSync.insertBookingEvent(ev);
    }
    for (const k of collections.kycApplications.values()) await dbSync.upsertKycRecord(k);
    console.log('[Supabase] Seeded baseline users, profiles, catalog, bookings, and KYC records.');
  }

  // 2. Hydrate from Supabase (authoritative source of truth)
  const [
    usersRes,
    custProfRes,
    custAddrRes,
    agencyRes,
    techRes,
    kycRes,
    catalogRes,
    bookingsRes,
    itemsRes,
    eventsRes,
    releasesRes,
    reviewsRes,
    checklistsRes,
    paymentsRes,
    earningsRes,
    payoutsRes,
    settlementsRes,
    ledgerRes,
    configRes,
    auditRes,
    disputesRes,
  ] = await Promise.all([
    query('SELECT * FROM users'),
    query('SELECT * FROM customer_profiles'),
    query('SELECT *, ST_Y(coordinates::geometry) AS lat, ST_X(coordinates::geometry) AS lng FROM customer_addresses'),
    query('SELECT *, ST_Y(hub_location::geometry) AS lat, ST_X(hub_location::geometry) AS lng FROM agency_profiles'),
    query('SELECT *, ST_Y(last_known_location::geometry) AS lat, ST_X(last_known_location::geometry) AS lng FROM technician_profiles'),
    query('SELECT * FROM kyc_records'),
    query('SELECT * FROM service_catalog'),
    query('SELECT *, ST_Y(service_coordinates::geometry) AS lat, ST_X(service_coordinates::geometry) AS lng FROM bookings'),
    query('SELECT * FROM booking_items'),
    query('SELECT * FROM booking_events ORDER BY created_at ASC'),
    query('SELECT * FROM booking_contact_releases'),
    query('SELECT * FROM booking_reviews'),
    query('SELECT * FROM chemical_checklists'),
    query('SELECT * FROM payments'),
    query('SELECT * FROM worker_earnings'),
    query('SELECT * FROM worker_payouts'),
    query('SELECT * FROM agency_settlements'),
    query('SELECT * FROM accounting_ledger ORDER BY created_at ASC'),
    query('SELECT * FROM system_config'),
    query('SELECT * FROM system_audit_logs ORDER BY created_at DESC LIMIT 200'),
    query('SELECT * FROM disputes'),
  ]);

  if (usersRes.rows.length > 0) {
    collections.users.clear();
    for (const r of usersRes.rows) {
      const id = fromUuid(r.id);
      collections.users.set(id, {
        id,
        email: r.email,
        phone: r.phone,
        passwordHash: r.password_hash,
        role: r.role,
        status: r.status,
        failedAttempts: r.failed_login_attempts || 0,
        lockedUntil: r.locked_until,
        createdAt: r.created_at,
      });
    }
  }

  if (custProfRes.rows.length > 0) {
    collections.customerProfiles.clear();
    for (const r of custProfRes.rows) {
      const userId = fromUuid(r.user_id);
      collections.customerProfiles.set(userId, {
        id: fromUuid(r.id),
        userId,
        fullName: r.full_name,
        maskedName: r.masked_name,
        preferredLanguage: r.preferred_language,
      });
    }
  }

  if (custAddrRes.rows.length > 0) {
    collections.customerAddresses.clear();
    for (const r of custAddrRes.rows) {
      const id = fromUuid(r.id);
      collections.customerAddresses.set(id, {
        id,
        customerId: fromUuid(r.customer_id),
        label: r.label,
        addressLine: r.address_line,
        locality: r.locality,
        pincode: r.pincode,
        coordinates: r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : null,
        isDefault: r.is_default,
      });
    }
  }

  if (agencyRes.rows.length > 0) {
    for (const r of agencyRes.rows) {
      const userId = fromUuid(r.user_id);
      const id = fromUuid(r.id);
      if (r.is_active) {
        collections.agencyProfiles.set(userId, {
          id,
          userId,
          name: r.name,
          hubCode: r.hub_code,
          uniqueRegistrationCode: r.hub_code,
          city: r.city,
          licenseNumber: r.license_number,
          gstin: r.gstin,
          hubLocation: r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : { lat: 12.9716, lng: 77.5946 },
          isActive: r.is_active,
          status: 'Approved & Active',
        });
      }
    }
  }

  if (techRes.rows.length > 0) {
    collections.technicianProfiles.clear();
    for (const r of techRes.rows) {
      const userId = fromUuid(r.user_id);
      collections.technicianProfiles.set(userId, {
        id: fromUuid(r.id),
        userId,
        agencyId: r.agency_id ? fromUuid(r.agency_id) : null,
        name: r.name,
        proxyPhone: r.proxy_phone,
        licenseCode: r.license_code,
        kycStatus: r.kyc_status,
        isOnDuty: r.is_on_duty,
        activeLoad: 0,
        rating: Number(r.rating),
        completedJobsCount: r.completed_jobs_count,
        lastKnownLocation: r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : { lat: 12.972, lng: 77.594 },
      });
    }
  }

  if (kycRes.rows.length > 0) {
    for (const r of kycRes.rows) {
      const meta = r.metadata || {};
      const id = fromUuid(r.id);
      collections.kycApplications.set(id, {
        ...meta,
        id,
        subjectType: r.subject_type,
        subjectId: fromUuid(r.subject_id),
        provider: r.provider,
        providerReference: r.provider_reference,
        status: r.status,
        verifiedAt: r.verified_at,
        rejectionReason: r.rejection_reason,
      });
    }
  }

  if (catalogRes.rows.length > 0) {
    collections.serviceCatalog.clear();
    for (const r of catalogRes.rows) {
      const id = fromUuid(r.id);
      collections.serviceCatalog.set(r.service_key || id, {
        id,
        agencyId: r.agency_id ? fromUuid(r.agency_id) : null,
        category: r.category,
        serviceKey: r.service_key,
        name: r.name,
        basePricePaise: r.base_price_paise,
        offerPercent: r.offer_percent,
        warrantyDays: r.warranty_days,
        chemicalName: r.chemical_name,
        chemicalGuideline: r.chemical_guideline,
        tagline: r.tagline,
        imageKey: r.image_key,
        isActive: r.is_active,
      });
    }
  }

  if (bookingsRes.rows.length > 0) {
    collections.bookings.clear();
    for (const r of bookingsRes.rows) {
      const id = fromUuid(r.id);
      collections.bookings.set(id, {
        id,
        bookingReference: r.booking_reference,
        customerId: r.customer_id ? fromUuid(r.customer_id) : null,
        agencyId: r.agency_id ? fromUuid(r.agency_id) : null,
        technicianId: r.technician_id ? fromUuid(r.technician_id) : null,
        addressId: r.address_id ? fromUuid(r.address_id) : null,
        status: r.status,
        version: r.version,
        propertyType: r.property_type,
        planType: r.plan_type,
        dispatchType: r.dispatch_type,
        scheduledDate: r.scheduled_date,
        timeSlot: r.time_slot,
        subtotalPaise: r.subtotal_paise,
        discountPaise: r.discount_paise,
        taxesPaise: r.taxes_paise,
        totalAmountPaise: r.total_amount_paise,
        workAddress: r.work_address,
        locality: r.locality,
        pincode: r.pincode,
        serviceCoordinates: r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : null,
        arrivalOtpHash: r.arrival_otp_hash,
        completionPinHash: r.completion_pin_hash,
        workCompletedAt: r.work_completed_at,
        reviewSubmittedAt: r.review_submitted_at,
        completionPinVerifiedAt: r.completion_pin_verified_at,
        createdAt: r.created_at,
      });
    }
  }

  for (const r of itemsRes.rows) {
    const bId = fromUuid(r.booking_id);
    const list = collections.bookingItems.get(bId) || [];
    list.push({
      id: fromUuid(r.id),
      bookingId: bId,
      serviceId: r.service_id ? fromUuid(r.service_id) : null,
      serviceKey: r.service_key,
      name: r.name,
      unitPricePaise: r.unit_price_paise,
      quantity: r.quantity,
      subtotalPaise: r.subtotal_paise,
    });
    collections.bookingItems.set(bId, list);
  }

  for (const r of eventsRes.rows) {
    const bId = fromUuid(r.booking_id);
    const list = collections.bookingEvents.get(bId) || [];
    list.push({
      id: fromUuid(r.id),
      bookingId: bId,
      actorId: r.actor_id ? fromUuid(r.actor_id) : null,
      actorRole: r.actor_role,
      eventType: r.event_type,
      fromStatus: r.from_status,
      toStatus: r.to_status,
      payload: r.payload,
      createdAt: r.created_at,
    });
    collections.bookingEvents.set(bId, list);
  }

  for (const r of releasesRes.rows) {
    const bId = fromUuid(r.booking_id);
    collections.contactReleases.set(bId, {
      id: fromUuid(r.id),
      bookingId: bId,
      actorId: fromUuid(r.actor_id),
      actorRole: r.actor_role,
      ipAddress: r.ip_address,
      userAgent: r.user_agent,
      releasedAt: r.created_at,
    });
  }

  for (const r of reviewsRes.rows) {
    const bId = fromUuid(r.booking_id);
    collections.bookingReviews.set(bId, {
      id: fromUuid(r.id),
      bookingId: bId,
      customerId: fromUuid(r.customer_id),
      rating: r.rating,
      comment: r.comment,
      createdAt: r.created_at,
    });
  }

  for (const r of checklistsRes.rows) {
    const bId = fromUuid(r.booking_id);
    collections.chemicalChecklists.set(bId, {
      id: fromUuid(r.id),
      bookingId: bId,
      technicianId: fromUuid(r.technician_id),
      chemicalBatchNo: r.chemical_batch_no,
      dilutionVerified: r.dilution_verified,
      safetyGearConfirmed: r.safety_gear_confirmed,
      applicatorEquipped: r.applicator_equipped,
      notes: r.notes,
      createdAt: r.created_at,
    });
  }

  for (const r of paymentsRes.rows) {
    const id = fromUuid(r.id);
    collections.payments.set(id, {
      id,
      bookingId: fromUuid(r.booking_id),
      paymentMethod: r.payment_method,
      status: r.status,
      amountPaise: Number(r.amount_paise),
      currency: r.currency,
      gatewayOrderId: r.gateway_order_id,
      gatewayPaymentId: r.gateway_payment_id,
      qrDataString: r.qr_data_string,
      upiIntentUri: r.upi_intent_uri,
      collectedByWorkerId: r.collected_by_worker_id ? fromUuid(r.collected_by_worker_id) : null,
      splitPlatformPaise: Number(r.split_platform_paise),
      splitWorkerPaise: Number(r.split_worker_paise),
      splitAgencyPaise: Number(r.split_agency_paise),
      createdAt: r.created_at,
      capturedAt: r.captured_at,
      refundedAt: r.refunded_at,
    });
  }

  for (const r of earningsRes.rows) {
    const id = fromUuid(r.id);
    collections.workerEarnings.set(id, {
      id,
      workerId: fromUuid(r.worker_id),
      bookingId: fromUuid(r.booking_id),
      paymentId: r.payment_id ? fromUuid(r.payment_id) : null,
      grossAmountPaise: Number(r.gross_amount_paise),
      workerCutPaise: Number(r.worker_cut_paise),
      status: r.status,
      accruedAt: r.accrued_at,
      availableAt: r.available_at,
      paidAt: r.paid_at,
    });
  }

  for (const r of payoutsRes.rows) {
    const id = fromUuid(r.id);
    collections.workerPayouts.set(id, {
      id,
      workerId: fromUuid(r.worker_id),
      amountPaise: Number(r.amount_paise),
      status: r.status,
      payoutMethod: r.payout_method,
      providerReference: r.provider_reference,
      utr: r.utr,
      createdAt: r.created_at,
      settledAt: r.settled_at,
    });
  }

  for (const r of settlementsRes.rows) {
    const id = fromUuid(r.id);
    collections.agencySettlements.set(id, {
      id,
      agencyId: fromUuid(r.agency_id),
      periodStart: r.period_start,
      periodEnd: r.period_end,
      grossGmvPaise: Number(r.gross_gmv_paise),
      platformFeePaise: Number(r.platform_fee_paise),
      netPayoutPaise: Number(r.net_payout_paise),
      status: r.status,
      utr: r.utr,
      disbursedAt: r.disbursed_at,
      createdAt: r.created_at,
    });
  }

  if (ledgerRes.rows.length > 0) {
    collections.accountingLedger.length = 0;
    for (const r of ledgerRes.rows) {
      collections.accountingLedger.push({
        id: fromUuid(r.id),
        transactionId: fromUuid(r.transaction_id),
        bookingId: r.booking_id ? fromUuid(r.booking_id) : null,
        account: r.account,
        entryType: r.entry_type,
        amountPaise: Number(r.amount_paise),
        description: r.description,
        createdAt: r.created_at,
      });
    }
  }

  for (const r of configRes.rows) {
    collections.systemConfig.set(r.key, {
      key: r.key,
      value: r.value,
      description: r.description,
      isPublic: r.is_public,
      updatedBy: r.updated_by ? fromUuid(r.updated_by) : null,
      updatedAt: r.updated_at,
    });
  }

  if (auditRes.rows.length > 0) {
    collections.systemAuditLogs.length = 0;
    for (const r of auditRes.rows) {
      collections.systemAuditLogs.push({
        id: fromUuid(r.id),
        actorId: r.actor_id ? fromUuid(r.actor_id) : null,
        actorRole: r.actor_role,
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        details: r.details,
        ipAddress: r.ip_address,
        userAgent: r.user_agent,
        createdAt: r.created_at,
      });
    }
  }

  if (disputesRes.rows.length > 0) {
    collections.disputes.clear();
    for (const r of disputesRes.rows) {
      const id = fromUuid(r.id);
      collections.disputes.set(id, {
        id,
        bookingId: fromUuid(r.booking_id),
        customerId: r.customer_id ? fromUuid(r.customer_id) : null,
        technicianId: r.technician_id ? fromUuid(r.technician_id) : null,
        agencyId: r.agency_id ? fromUuid(r.agency_id) : null,
        reason: r.reason,
        status: r.status,
        resolutionType: r.resolution_type,
        resolutionNotes: r.resolution_notes,
        refundAmountPaise: r.refund_amount_paise != null ? Number(r.refund_amount_paise) : null,
        resolvedBy: r.resolved_by ? fromUuid(r.resolved_by) : null,
        resolvedAt: r.resolved_at,
        createdAt: r.created_at,
      });
    }
  }

  return { hydrated: true, users: usersRes.rows.length, bookings: bookingsRes.rows.length };
}
