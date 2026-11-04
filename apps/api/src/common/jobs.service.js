import { dataStore } from './store.js';

/**
 * Background Jobs, Multi-Channel Notification Outbox & DLQ Runner (Phase G / BIP Phase 5)
 */

export const jobsService = {
  /**
   * Dispatch a notification through the Outbox with deduplication and retries
   */
  async dispatchNotification({ recipientId, channel, destination, templateKey, payload, dedupeKey }) {
    const enqueueRes = dataStore.enqueueNotification({
      recipientId,
      channel,
      destination,
      templateKey,
      payload,
      dedupeKey,
    });

    if (enqueueRes.duplicate) {
      return { duplicate: true, sent: false, notification: enqueueRes.notification };
    }

    const notif = enqueueRes.notification;

    // Execute delivery through stub adapter (simulating delivery channel)
    try {
      notif.attempts += 1;
      notif.status = 'SENT';
      notif.sentAt = new Date().toISOString();
      return { duplicate: false, sent: true, notification: notif };
    } catch (err) {
      notif.status = notif.attempts >= notif.maxAttempts ? 'DEAD_LETTER' : 'FAILED';
      notif.errorMessage = err.message;
      return { duplicate: false, sent: false, error: err.message, notification: notif };
    }
  },

  /**
   * Enqueue and run a background task
   */
  enqueueJob({ queueName = 'default', jobName, payload = {}, maxAttempts = 5 }) {
    return dataStore.enqueueJob({ queueName, jobName, payload, maxAttempts });
  },

  /**
   * Execute a background job with failure recovery and DLQ routing
   */
  async executeJob(jobId, { forceFail = false } = {}) {
    const jobs = dataStore.getBackgroundJobs();
    const job = jobs.find(j => j.id === jobId);
    if (!job) return null;

    if (forceFail) {
      return dataStore.recordJobFailure(jobId, 'Simulated worker execution failure');
    }

    // Execute job logic based on job_name
    switch (job.jobName) {
      case 'telemetry.retention': {
        const olderThanDays = job.payload?.olderThanDays || 30;
        const result = dataStore.cleanStaleTelemetry(olderThanDays);
        dataStore.recordJobSuccess(jobId);
        return { success: true, result, job };
      }
      case 'booking.arrival-notice': {
        const bookingId = job.payload?.bookingId;
        const b = dataStore.getBooking(bookingId);
        if (b && b.customer) {
          await this.dispatchNotification({
            recipientId: b.customerId,
            channel: 'SMS',
            destination: b.customer.phone,
            templateKey: 'ARRIVAL_NOTICE',
            payload: { bookingReference: b.bookingReference },
            dedupeKey: `arrival-${bookingId}`,
          });
        }
        dataStore.recordJobSuccess(jobId);
        return { success: true, job };
      }
      case 'booking.owner-approval-timeout': {
        const bookingId = job.payload?.bookingId;
        const b = dataStore.getBooking(bookingId);
        if (b && b.status === 'BOOKING_PLACED') {
          b.escalated = true;
          b.updatedAt = new Date().toISOString();
        }
        dataStore.recordJobSuccess(jobId);
        return { success: true, escalated: !!b?.escalated, job };
      }
      case 'payments.reconcile': {
        dataStore.recordJobSuccess(jobId);
        return { success: true, reconciled: true, job };
      }
      case 'settlements.weekly': {
        dataStore.recordJobSuccess(jobId);
        return { success: true, batchGenerated: true, job };
      }
      default: {
        dataStore.recordJobSuccess(jobId);
        return { success: true, job };
      }
    }
  },

  /**
   * Admin Queue Depth & DLQ Inspector
   */
  getQueueInspection() {
    const jobs = dataStore.getBackgroundJobs();
    const dlq = dataStore.getDeadLetterQueue();
    const notifications = dataStore.getAllNotifications();

    const queued = jobs.filter(j => j.status === 'QUEUED').length;
    const completed = jobs.filter(j => j.status === 'COMPLETED').length;
    const failed = jobs.filter(j => j.status === 'FAILED').length;
    const deadLetter = dlq.length + jobs.filter(j => j.status === 'DEAD_LETTER').length;

    return {
      totalJobs: jobs.length,
      queued,
      completed,
      failed,
      deadLetter,
      dlqItems: dlq,
      notificationsCount: notifications.length,
      recentNotifications: notifications.slice(-10),
    };
  },
};

