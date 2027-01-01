import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  BOOKING_STATUS,
  USER_ROLES,
  PAYMENT_STATUS,
  KYC_STATUS,
  BookingStatusEnum,
  BookingCreateSchema,
  BookingStartOtpSchema,
  BookingCompletePinSchema,
} from '@pest-free/shared-types';

describe('Contracts & Schema Parity Tests', () => {
  it('JavaScript BOOKING_STATUS enum matches PostgreSQL booking_status enum in 0002_enums.sql', () => {
    const migrationPath = path.resolve(__dirname, '../../../../../../packages/db/migrations/0002_enums.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    const bookingMatch = sql.match(/CREATE TYPE booking_status AS ENUM \(([\s\S]*?)\);/);
    expect(bookingMatch).not.toBeNull();

    const sqlBookingValues = bookingMatch[1]
      .split('\n')
      .map((s) => s.trim().replace(/^'|',?$/g, ''))
      .filter((s) => s.length > 0);

    const jsBookingValues = Object.values(BOOKING_STATUS);
    expect(jsBookingValues.sort()).toEqual(sqlBookingValues.sort());
  });

  it('JavaScript USER_ROLES matches PostgreSQL user_role enum in 0002_enums.sql', () => {
    const migrationPath = path.resolve(__dirname, '../../../../../../packages/db/migrations/0002_enums.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    const roleMatch = sql.match(/CREATE TYPE user_role AS ENUM \(([\s\S]*?)\);/);
    expect(roleMatch).not.toBeNull();

    const sqlRoleValues = roleMatch[1]
      .split('\n')
      .map((s) => s.trim().replace(/^'|',?$/g, ''))
      .filter((s) => s.length > 0);

    const jsRoleValues = Object.values(USER_ROLES);
    expect(jsRoleValues.sort()).toEqual(sqlRoleValues.sort());
  });

  it('JavaScript PAYMENT_STATUS matches PostgreSQL payment_status enum in 0002_enums.sql', () => {
    const migrationPath = path.resolve(__dirname, '../../../../../../packages/db/migrations/0002_enums.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    const paymentMatch = sql.match(/CREATE TYPE payment_status AS ENUM \(([\s\S]*?)\);/);
    expect(paymentMatch).not.toBeNull();

    const sqlPaymentValues = paymentMatch[1]
      .split('\n')
      .map((s) => s.trim().replace(/^'|',?$/g, ''))
      .filter((s) => s.length > 0);

    const jsPaymentValues = Object.values(PAYMENT_STATUS);
    expect(jsPaymentValues.sort()).toEqual(sqlPaymentValues.sort());
  });

  it('JavaScript KYC_STATUS matches PostgreSQL kyc_status enum in 0002_enums.sql', () => {
    const migrationPath = path.resolve(__dirname, '../../../../../../packages/db/migrations/0002_enums.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    const kycMatch = sql.match(/CREATE TYPE kyc_status AS ENUM \(([\s\S]*?)\);/);
    expect(kycMatch).not.toBeNull();

    const sqlKycValues = kycMatch[1]
      .split('\n')
      .map((s) => s.trim().replace(/^'|',?$/g, ''))
      .filter((s) => s.length > 0);

    const jsKycValues = Object.values(KYC_STATUS);
    expect(jsKycValues.sort()).toEqual(sqlKycValues.sort());
  });

  it('BookingStatusEnum schema rejects unknown statuses', () => {
    expect(() => BookingStatusEnum.parse('UNKNOWN_STATUS')).toThrow();
    expect(BookingStatusEnum.parse('BOOKING_PLACED')).toBe('BOOKING_PLACED');
    expect(BookingStatusEnum.parse('COMPLETED')).toBe('COMPLETED');
  });

  it('BookingCreateSchema validates booking inputs and rejects invalid dispatch modes', () => {
    const valid = {
      pestTypes: ['cockroaches'],
      propertySize: '2bhk',
      treatmentPlan: 'standard',
      dispatchMode: 'standard',
      scheduledDate: '2026-11-15',
      slotTime: '10:00 AM',
      customerName: 'Test Customer',
      customerPhone: '+919876543210',
      address: '123 MG Road, Bengaluru',
    };
    expect(BookingCreateSchema.parse(valid)).toBeTruthy();

    const invalid = { ...valid, dispatchMode: 'teleport' };
    expect(() => BookingCreateSchema.parse(invalid)).toThrow();
  });

  it('BookingStartOtpSchema rejects non-4-digit codes', () => {
    expect(BookingStartOtpSchema.parse({ otp: '4829' })).toEqual({ otp: '4829' });
    expect(() => BookingStartOtpSchema.parse({ otp: '12' })).toThrow();
    expect(() => BookingStartOtpSchema.parse({ otp: 'abcd' })).toThrow();
  });

  it('BookingCompletePinSchema requires valid completion PIN and photo proof', () => {
    const valid = {
      pin: '9041',
      afterPhotoDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABA...',
    };
    expect(BookingCompletePinSchema.parse(valid)).toBeTruthy();

    const invalidPin = { ...valid, pin: '123' };
    expect(() => BookingCompletePinSchema.parse(invalidPin)).toThrow();

    const missingPhoto = { pin: '9041', afterPhotoDataUrl: '' };
    expect(() => BookingCompletePinSchema.parse(missingPhoto)).toThrow();
  });
});
