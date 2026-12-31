import { authenticateRequest, authorizeRole, HttpError } from '../auth/guards.js';
import { dataStore } from '../common/store.js';

export const profilesController = {
  // --- Customer Profiles & Addresses ---
  async getCustomerProfile(req) {
    authorizeRole(req, ['CUSTOMER']);
    const profile = dataStore.getCustomerProfile(req.user.id);
    const addresses = dataStore.getCustomerAddresses(profile.id);
    return { ok: true, profile, addresses };
  },

  async updateCustomerProfile(req, body = {}) {
    authorizeRole(req, ['CUSTOMER']);
    const profile = dataStore.getCustomerProfile(req.user.id);
    if (body.fullName) {
      profile.fullName = body.fullName.trim();
      profile.maskedName = `${profile.fullName[0]}***`;
    }
    if (body.preferredLanguage) {
      profile.preferredLanguage = body.preferredLanguage;
    }
    return { ok: true, profile };
  },

  async getCustomerAddresses(req) {
    authorizeRole(req, ['CUSTOMER']);
    const profile = dataStore.getCustomerProfile(req.user.id);
    const addresses = dataStore.getCustomerAddresses(profile.id);
    return { ok: true, addresses };
  },

  async addCustomerAddress(req, body = {}) {
    authorizeRole(req, ['CUSTOMER']);
    const profile = dataStore.getCustomerProfile(req.user.id);
    if (!body.addressLine || !body.pincode) {
      throw new HttpError(400, 'INVALID_INPUT', 'Address line and pincode are required');
    }
    const newAddress = dataStore.addCustomerAddress(profile.id, body);
    return { ok: true, address: newAddress };
  },

  // --- Agency Profiles & Operations ---
  async getAgencyProfile(req) {
    authorizeRole(req, ['AGENCY', 'ADMIN']);
    const agency = dataStore.getAgencyProfile(req.user.id);
    if (!agency) {
      throw new HttpError(404, 'AGENCY_NOT_FOUND', 'Agency profile not found for this user');
    }
    return { ok: true, agency };
  },

  async getKycApplications(req) {
    authorizeRole(req, ['AGENCY', 'ADMIN']);
    const agencyId = req.user.role === 'AGENCY' ? (req.user.agencyId || dataStore.getAgencyProfile(req.user.id)?.id || 'agency-hub-8821') : null;
    const applications = dataStore.getKycApplications(agencyId);
    return { ok: true, applications };
  },

  async getAgencyWorkers(req) {
    authorizeRole(req, ['AGENCY', 'ADMIN']);
    const agencyId = req.user.role === 'AGENCY' ? (req.user.agencyId || dataStore.getAgencyProfile(req.user.id)?.id || 'agency-hub-8821') : null;
    const workers = dataStore.listAgencyWorkers(agencyId);
    return { ok: true, workers };
  },

  async getKycApplicationById(req, id) {
    authorizeRole(req, ['AGENCY', 'ADMIN']);
    const application = dataStore.getKycApplicationById(id);
    if (!application) {
      throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'KYC application not found');
    }
    return { ok: true, application };
  },

  async approveKycApplication(req, id) {
    authorizeRole(req, ['AGENCY', 'ADMIN']);
    const actorRole = req.user.role === 'ADMIN' ? 'ADMIN' : 'AGENCY';
    const updated = dataStore.updateKycStatus(id, 'APPROVED', null, { actorRole });
    if (!updated) {
      throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'KYC application not found');
    }
    return {
      ok: true,
      message:
        updated.agencyApprovalStatus === 'APPROVED' && updated.adminKycStatus === 'APPROVED'
          ? 'Technician KYC fully verified and certified for field dispatch'
          : 'Agency approval recorded; awaiting Super-Admin KYC verification',
      application: updated,
    };
  },

  async rejectKycApplication(req, id, body = {}) {
    authorizeRole(req, ['AGENCY', 'ADMIN']);
    const actorRole = req.user.role === 'ADMIN' ? 'ADMIN' : 'AGENCY';
    const reason = body.reason || 'Document mismatch during biometric verification';
    const updated = dataStore.updateKycStatus(id, 'REJECTED', reason, { actorRole });
    if (!updated) {
      throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'KYC application not found');
    }
    return { ok: true, message: 'Technician KYC application rejected', application: updated };
  },

  // --- Technician Profile & Duty State ---
  async getTechnicianProfile(req) {
    authorizeRole(req, ['WORKER', 'AGENCY', 'ADMIN']);
    const technician = dataStore.getTechnicianProfile(req.user.id);
    if (!technician) {
      throw new HttpError(404, 'TECHNICIAN_NOT_FOUND', 'Technician profile not found');
    }
    return { ok: true, technician };
  },

  async setTechnicianDuty(req, body = {}) {
    authorizeRole(req, ['WORKER']);
    const { isOnDuty } = body;
    if (typeof isOnDuty !== 'boolean') {
      throw new HttpError(400, 'INVALID_INPUT', 'isOnDuty boolean flag is required');
    }
    const updated = dataStore.updateTechnicianDuty(req.user.id, isOnDuty);
    return { ok: true, isOnDuty: updated?.isOnDuty ?? isOnDuty };
  },
};

