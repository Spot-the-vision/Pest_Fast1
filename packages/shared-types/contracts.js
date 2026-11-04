/**
 * Canonical System Contracts and Enums for Easy HiCare Platform
 * Pure JavaScript - strictly frozen contracts across frontend and backend.
 */

export const BOOKING_STATUS = Object.freeze({
  BOOKING_PLACED: 'BOOKING_PLACED',
  AGENCY_APPROVED: 'AGENCY_APPROVED',
  TECHNICIAN_ACCEPTED: 'TECHNICIAN_ACCEPTED',
  ON_THE_WAY: 'ON_THE_WAY',
  ARRIVED: 'ARRIVED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
});

export const USER_ROLES = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  WORKER: 'WORKER',
  AGENCY: 'AGENCY',
  ADMIN: 'ADMIN',
});

export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  AUTHORIZED: 'AUTHORIZED',
  CAPTURED: 'CAPTURED',
  FAILED: 'FAILED',
  REFUNDED: 'REFUNDED',
});

export const KYC_STATUS = Object.freeze({
  NOT_SUBMITTED: 'NOT_SUBMITTED',
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
});

export const SOCKET_EVENTS = Object.freeze({
  CONNECT: 'connect',
  DISCONNECT: 'disconnect',
  LOCATION_UPDATE: 'location_update',
  STATUS_CHANGE: 'status_change',
  DISPATCH_ALERT: 'dispatch_alert',
  PAYMENT_RECEIVED: 'payment_received',
});

export const REALTIME_EVENTS = Object.freeze({
  WORKER_TELEMETRY_PING: 'worker:telemetry:ping',
  CUSTOMER_RADAR_UPDATE: 'customer:radar:update',
  BOOKING_STATUS_CHANGED: 'booking:status:changed',
  BOOKING_DISPATCH_NEW: 'booking:dispatch:new',
  BOOKING_CONTACT_RELEASED: 'booking:contact:released',
  BOOKING_REVIEW_SUBMITTED: 'booking:review:submitted',
  PAYMENT_UPDATED: 'payment:updated',
  WORKER_DUTY_CHANGED: 'worker:duty:changed',
  AGENCY_ALERT_EMERGENCY: 'agency:alert:emergency',
  CONFIG_CHANGED: 'config:changed',
  ADMIN_STREAM_TICK: 'admin:stream:tick',
});

export const AUDIT_ACTIONS = Object.freeze({
  AUTH_LOGIN: 'AUTH_LOGIN',
  AUTH_LOGOUT: 'AUTH_LOGOUT',
  BOOKING_TRANSITION: 'BOOKING_TRANSITION',
  CONTACT_RELEASED: 'CONTACT_RELEASED',
  KYC_APPROVED: 'KYC_APPROVED',
  KYC_REJECTED: 'KYC_REJECTED',
  PII_REVEALED: 'PII_REVEALED',
  CONFIG_CHANGED: 'CONFIG_CHANGED',
  REFUND_ISSUED: 'REFUND_ISSUED',
  PAYOUT_DISBURSED: 'PAYOUT_DISBURSED',
  GEOFENCE_BYPASSED: 'GEOFENCE_BYPASSED',
  DISPUTE_RESOLVED: 'DISPUTE_RESOLVED',
});

export const DISPUTE_STATUS = Object.freeze({
  OPEN: 'OPEN',
  UNDER_REVIEW: 'UNDER_REVIEW',
  RESOLVED: 'RESOLVED',
  REJECTED: 'REJECTED',
});

export const DISPUTE_RESOLUTION = Object.freeze({
  RETREAT: 'RETREAT',
  REFUND: 'REFUND',
  REJECT: 'REJECT',
});


