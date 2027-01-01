import { z } from 'zod';
import { BOOKING_STATUS, USER_ROLES, PAYMENT_STATUS, KYC_STATUS } from './contracts.js';

export const BookingStatusEnum = z.enum(Object.values(BOOKING_STATUS));
export const UserRoleEnum = z.enum(Object.values(USER_ROLES));
export const PaymentStatusEnum = z.enum(Object.values(PAYMENT_STATUS));
export const KycStatusEnum = z.enum(Object.values(KYC_STATUS));

export const PhoneSchema = z.string().regex(/^\+91[6-9]\d{9}$/, 'Invalid Indian mobile number (+91XXXXXXXXXX)');

export const CoordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const CustomerAuthSchema = z.object({
  phone: PhoneSchema,
});

export const CustomerOtpVerifySchema = z.object({
  phone: PhoneSchema,
  otp: z.string().regex(/^\d{4}$/, 'OTP must be 4 digits'),
  name: z.string().min(2, 'Full name must be at least 2 characters').optional(),
  email: z.string().email('Valid email address is required').optional(),
});

export const AgencyRegisterSchema = z.object({
  agencyName: z.string().min(2, 'Agency name is required'),
  ownerName: z.string().min(2, 'Owner / director name is required'),
  gstNumber: z.string().min(10, 'Valid GSTIN / GST number is required').max(20),
  registrationId: z.string().min(3, 'Business / CIB registration ID is required'),
  city: z.string().min(2, 'Operating city / hub is required'),
  phone: PhoneSchema,
  email: z.string().email('Valid email address is required'),
});

export const WorkerRegisterSchema = z.object({
  phone: PhoneSchema,
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email address is required'),
  city: z.string().min(2, 'Operating city / zone is required'),
  specialization: z.string().min(2, 'Specialization is required'),
  experience: z.string().optional().default('1 Year'),
  vehicle: z.string().optional().default('Two-Wheeler'),
  pin: z.string().regex(/^\d{4}$/, 'Field PIN must be 4 digits'),
  agencyCode: z.string().min(4, 'Unique Agency Registration Code is required'),
  aadhaarLast4: z.string().regex(/^\d{4}$/, 'Last 4 digits of Aadhaar are required'),
  panLast4: z.string().min(4, 'Masked PAN reference is required').max(10),
  pestLicense: z.string().min(3, 'CIB&RC / Pest license ID is required'),
  policeRef: z.string().optional().default(''),
  documentNames: z.array(z.string()).optional().default([]),
});

export const BookingCreateSchema = z.object({
  pestTypes: z.array(z.string()).min(1, 'Select at least one pest treatment'),
  propertySize: z.enum(['1bhk', '2bhk', '3bhk', 'villa', 'commercial']),
  treatmentPlan: z.enum(['standard', 'barrier', 'shield']),
  dispatchMode: z.enum(['standard', 'inspection', 'emergency']).default('standard'),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  slotTime: z.string().min(1, 'Slot time is required'),
  customerName: z.string().min(2, 'Name must be at least 2 characters'),
  customerPhone: PhoneSchema,
  address: z.string().min(5, 'Full address is required'),
  coordinates: CoordinatesSchema.optional(),
});

export const BookingApproveSchema = z.object({
  workerId: z.string().min(1, 'Assigned technician ID is required'),
});

export const BookingArriveSchema = z.object({
  workerCoordinates: CoordinatesSchema,
});

export const BookingStartOtpSchema = z.object({
  otp: z.string().regex(/^\d{4}$/, 'Doorstep OTP must be 4 digits'),
});

export const SafetyChecklistSchema = z.object({
  chemicalBatchNo: z.string().min(1, 'Chemical batch number is required'),
  dilutionVerified: z.boolean().refine(val => val === true, 'Dilution verification is mandatory'),
  safetyGearConfirmed: z.boolean().refine(val => val === true, 'Safety gear confirmation is mandatory'),
  applicatorEquipped: z.boolean().refine(val => val === true, 'Applicator equipment check is mandatory'),
});

export const CustomerReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
});

export const BookingCompletePinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, 'Completion PIN must be 4 digits'),
  afterPhotoDataUrl: z.string().min(1, 'After photo data URL is required'),
});

export const PaymentConfirmSchema = z.object({
  paymentMethod: z.enum(['UPI', 'CASH', 'NETBANKING']),
  transactionId: z.string().min(1, 'Transaction ID is required'),
  amountPaise: z.number().int().positive(),
});

export const PaymentIntentCreateSchema = z.object({
  bookingId: z.string().min(1, 'Booking ID is required'),
  amountPaise: z.number().int().positive('Amount must be positive in paise'),
});

export const CashConfirmSchema = z.object({
  amountCollectedPaise: z.number().int().positive('Amount collected must be positive in paise'),
});

export const WorkerPayoutRequestSchema = z.object({
  amountPaise: z.number().int().positive('Payout amount must be positive in paise'),
  payoutMethod: z.enum(['UPI', 'IMPS']).default('UPI'),
});

export const RefundSchema = z.object({
  amountPaise: z.number().int().positive('Refund amount must be positive in paise').optional(),
  reason: z.string().min(1, 'Refund reason is required'),
});

export const TelemetryPingSchema = z.object({
  bookingId: z.string().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().min(0).max(360).optional(),
  speedKmh: z.number().min(0).optional(),
  batteryPercent: z.number().min(0).max(100).optional(),
  ts: z.union([z.string(), z.number()]).optional(),
});

export const EmergencyAlertSchema = z.object({
  emergencyType: z.enum(['CHEMICAL_SPILL', 'ACCIDENT', 'CUSTOMER_DISPUTE', 'EQUIPMENT_FAILURE', 'MEDICAL']),
  location: CoordinatesSchema.optional(),
  notes: z.string().max(500).optional(),
});

export const ConfigUpdateSchema = z.object({
  key: z.string().min(1, 'Config key is required'),
  value: z.any(),
  description: z.string().optional(),
});

export const PiiRevealSchema = z.object({
  targetUserId: z.string().min(1, 'Target user ID is required'),
  reason: z.string().min(5, 'A written reason of at least 5 characters is required'),
  stepUpCode: z.string().min(4, 'TOTP step-up code is required'),
});

export const DisputeCreateSchema = z.object({
  bookingId: z.string().min(1, 'Booking ID is required'),
  reason: z.string().min(10, 'Dispute reason must be at least 10 characters'),
});

export const DisputeResolveSchema = z.object({
  resolutionType: z.enum(['RETREAT', 'REFUND', 'REJECT']),
  notes: z.string().min(5, 'Resolution notes are required'),
  refundAmountPaise: z.number().int().positive().optional(),
});

