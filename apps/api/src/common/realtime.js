import crypto from 'node:crypto';
import { HttpError } from '../auth/guards.js';
import { dataStore } from './store.js';
import { REALTIME_EVENTS } from '@pest-free/shared-types';

/**
 * Realtime Gateway, Socket Namespaces, Room Authorization & Telemetry Engine (Phase G / BIP Phase 5)
 */

function calculateHaversineDistanceMeters(coord1, coord2) {
  if (!coord1 || !coord2 || typeof coord1.lat !== 'number' || typeof coord2.lat !== 'number') {
    return 1000; // 1 km fallback default
  }
  const R = 6371e3; // Earth radius in meters
  const dLat = (coord2.lat - coord1.lat) * (Math.PI / 180);
  const dLng = (coord2.lng - coord1.lng) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(coord1.lat * (Math.PI / 180)) *
      Math.cos(coord2.lat * (Math.PI / 180)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// Memory registries for active connections, last ping times, and recent stream events
const lastPingTimestamps = new Map();
const recentStreamTicks = [];
const roomSubscribers = new Map(); // key: `${namespace}:${room}` -> Set of userIds

export const realtimeManager = {
  /**
   * Room & Namespace Authorization Handshake
   * BIP §9.1: Handshake with JWT token; verify role & audience; join ONLY authorized rooms.
   */
  authorizeRoomJoin(user, namespace, room) {
    if (!user || !user.role) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Missing or invalid authentication principal.');
    }

    // 1. /tracking namespace: Customer, assigned technician, agency manager, admin
    if (namespace === '/tracking') {
      if (!room.startsWith('booking:')) {
        throw new HttpError(400, 'INVALID_ROOM', 'Tracking namespace only supports booking:<id> rooms.');
      }
      const bookingId = room.split(':')[1];
      const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);

      if (!booking) {
        throw new HttpError(404, 'BOOKING_NOT_FOUND', `Booking ${bookingId} not found.`);
      }

      if (user.role === 'ADMIN') return true;

      if (user.role === 'AGENCY') {
        const userAgencyId = user.agencyId || 'agency-hub-8821';
        if (booking.agencyId === userAgencyId) return true;
        throw new HttpError(403, 'FORBIDDEN_ROOM', 'Agency manager cannot subscribe to external agency booking.');
      }

      if (user.role === 'WORKER') {
        const workerId = user.technicianId || user.sub || user.id;
        if (booking.technicianId === workerId) return true;
        // Invariant: A worker cannot subscribe to another booking's room (BIP §12.7 task 7 / exit criteria)
        throw new HttpError(403, 'FORBIDDEN_ROOM', 'Technician cannot subscribe to unassigned booking room.');
      }

      if (user.role === 'CUSTOMER') {
        const customerId = user.sub || user.id;
        if (booking.customerId === customerId) return true;
        throw new HttpError(403, 'FORBIDDEN_ROOM', 'Customer cannot subscribe to another customer booking room.');
      }

      throw new HttpError(403, 'FORBIDDEN_ROLE', 'Role not permitted to join tracking room.');
    }

    // 2. /dispatch namespace: Technician, agency
    if (namespace === '/dispatch') {
      if (user.role === 'ADMIN') return true;

      if (room.startsWith('agency:')) {
        const agencyId = room.split(':')[1];
        if (user.role === 'AGENCY' && (user.agencyId === agencyId || agencyId === 'agency-hub-8821')) {
          return true;
        }
        throw new HttpError(403, 'FORBIDDEN_ROOM', 'Unauthorized to join this agency dispatch room.');
      }

      if (room.startsWith('technician:')) {
        const techId = room.split(':')[1];
        const currentWorkerId = user.technicianId || user.sub || user.id;
        if (user.role === 'WORKER' && currentWorkerId === techId) return true;
        if (user.role === 'AGENCY') return true;
        throw new HttpError(403, 'FORBIDDEN_ROOM', 'Unauthorized to join technician dispatch room.');
      }

      throw new HttpError(400, 'INVALID_ROOM', 'Invalid dispatch room specification.');
    }

    // 3. /admin namespace: Super-admin only
    if (namespace === '/admin') {
      if (user.role === 'ADMIN') return true;
      throw new HttpError(403, 'FORBIDDEN_ROOM', 'Access to /admin namespace restricted to super-administrators.');
    }

    throw new HttpError(404, 'NAMESPACE_NOT_FOUND', `Namespace ${namespace} is not recognized.`);
  },

  /**
   * Subscribe user to room after authorization
   */
  joinRoom(user, namespace, room) {
    this.authorizeRoomJoin(user, namespace, room);
    const key = `${namespace}:${room}`;
    if (!roomSubscribers.has(key)) {
      roomSubscribers.set(key, new Set());
    }
    const userId = user.sub || user.id;
    roomSubscribers.get(key).add(userId);
    return { joined: true, namespace, room, userId };
  },

  /**
   * Broadcast an event to a room and record tick for admin stream inspector
   */
  emitToRoom(namespace, room, eventName, payload) {
    const at = new Date().toISOString();
    const tick = {
      id: `tick-${crypto.randomUUID().slice(0, 8)}`,
      channel: `${namespace}:${room}`,
      event: eventName,
      payload,
      at,
    };

    recentStreamTicks.push(tick);
    if (recentStreamTicks.length > 50) {
      recentStreamTicks.shift();
    }

    return tick;
  },

  /**
   * Process incoming technician GPS telemetry ping
   * BIP §9.2: at most 1 ping/second per technician; compute ETA; persist and broadcast.
   */
  processTelemetryPing(user, telemetryData) {
    const workerId = user.technicianId || user.sub || user.id;
    const now = Date.now();

    // Rate Limiting Check (Throttle: at most 1 ping per second per technician)
    const lastPing = lastPingTimestamps.get(workerId) || 0;
    if (now - lastPing < 1000) {
      return {
        throttled: true,
        reason: 'RATE_LIMIT_EXCEEDED',
        message: 'Throttling: maximum 1 ping/second per technician permitted.',
      };
    }
    lastPingTimestamps.set(workerId, now);

    const { bookingId, lat, lng, heading = 0, speedKmh = 0, batteryPercent = 100 } = telemetryData;

    // Calculate ETA if bookingId is provided
    let etaSeconds = 600; // 10 min default
    let distanceMeters = 2000;

    if (bookingId) {
      const booking = dataStore.getBooking(bookingId) || dataStore.getBookingByReference(bookingId);
      if (booking && booking.serviceCoordinates) {
        distanceMeters = calculateHaversineDistanceMeters(
          { lat: Number(lat), lng: Number(lng) },
          booking.serviceCoordinates
        );
        // Average speed: default 22 km/h (BIP §9.2) with a 60s floor
        const speed = speedKmh > 5 ? speedKmh : 22;
        const speedMps = (speed * 1000) / 3600;
        etaSeconds = Math.max(60, Math.round(distanceMeters / speedMps));
      }
    }

    // Persist to technician_gps_telemetry in dataStore
    const entry = dataStore.recordTelemetry(workerId, {
      bookingId,
      lat,
      lng,
      heading,
      speedKmh,
      batteryPercent,
      recordedAt: new Date(now).toISOString(),
    });

    // Broadcast customer:radar:update to /tracking namespace room
    if (bookingId) {
      this.emitToRoom('/tracking', `booking:${bookingId}`, REALTIME_EVENTS.CUSTOMER_RADAR_UPDATE, {
        bookingId,
        workerCoords: { lat: Number(lat), lng: Number(lng) },
        etaSeconds,
        distanceMeters,
        heading: Number(heading),
        speedKmh: Number(speedKmh),
        ts: now,
      });
    }

    // Broadcast admin:stream:tick to /admin namespace
    this.emitToRoom('/admin', 'admin:ops', REALTIME_EVENTS.ADMIN_STREAM_TICK, {
      channel: 'worker:telemetry',
      technicianId: workerId,
      coords: { lat: Number(lat), lng: Number(lng) },
      speedKmh: Number(speedKmh),
      batteryPercent: Number(batteryPercent),
      at: new Date(now).toISOString(),
    });

    return {
      throttled: false,
      stored: true,
      telemetry: entry,
      etaSeconds,
      distanceMeters,
    };
  },

  /**
   * Trigger Worker Emergency SOS
   */
  processEmergencyAlert(user, { emergencyType, location, notes }) {
    const workerId = user.technicianId || user.sub || user.id;
    const now = new Date().toISOString();

    const payload = {
      alertId: `emg-${crypto.randomUUID().slice(0, 8)}`,
      technicianId: workerId,
      emergencyType,
      location: location || { lat: 12.925, lng: 77.593 },
      notes: notes || 'Field technician activated Emergency SOS',
      at: now,
    };

    // Broadcast to agency and admin
    this.emitToRoom('/dispatch', 'agency:agency-hub-8821', REALTIME_EVENTS.AGENCY_ALERT_EMERGENCY, payload);
    this.emitToRoom('/admin', 'admin:ops', REALTIME_EVENTS.AGENCY_ALERT_EMERGENCY, payload);

    return { ok: true, alert: payload };
  },

  /**
   * Get recent stream ticks for admin kernel stream inspector
   */
  getRecentStreamTicks(limit = 20) {
    return recentStreamTicks.slice(-limit);
  },
};

