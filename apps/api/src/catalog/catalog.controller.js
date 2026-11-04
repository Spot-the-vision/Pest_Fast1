import { TREATMENT_PLANS } from '@pest-free/shared-config';
import { authenticateRequest, authorizeRole, HttpError } from '../auth/guards.js';
import { dataStore } from '../common/store.js';

export const catalogController = {
  /**
   * Get Active Services Catalog (Public / Customer)
   * GET /api/v1/catalog/services
   */
  async getPublicServices(req) {
    const services = dataStore.getCatalog(null, true);
    return {
      ok: true,
      services,
    };
  },

  /**
   * Get Treatment Plans Catalog
   * GET /api/v1/catalog/plans
   */
  async getTreatmentPlans(req) {
    return {
      ok: true,
      plans: TREATMENT_PLANS,
    };
  },

  /**
   * Get Scheduling Availability & Slots
   * GET /api/v1/catalog/availability
   */
  async getAvailability(req) {
    const slots = [
      '09:00 AM - 11:00 AM',
      '11:00 AM - 01:00 PM',
      '02:00 PM - 04:00 PM',
      '04:00 PM - 06:00 PM',
    ];
    return {
      ok: true,
      slots,
      maxAdvanceDays: 14,
    };
  },

  /**
   * Get Agency Services List (Ops Manager)
   * GET /api/v1/agency/services
   */
  async getAgencyServices(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['AGENCY', 'ADMIN']);
    const agencyProfile = dataStore.getAgencyProfile(user.id);
    const agencyId = agencyProfile?.id || user.agencyId || 'agency-hub-8821';
    const services = dataStore.getCatalog(agencyId, false);
    return {
      ok: true,
      services,
    };
  },

  /**
   * Update Agency Service (Price, Offer, Active status)
   * PATCH /api/v1/agency/services/:id
   */
  async updateAgencyService(req, serviceId, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['AGENCY', 'ADMIN']);
    if (!serviceId) throw new HttpError(400, 'MISSING_PARAM', 'Service ID is required');

    const updated = dataStore.updateService(serviceId, body);
    if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Service not found in catalog');
    return {
      ok: true,
      service: updated,
    };
  },

  /**
   * Add Custom Service to Agency Catalog
   * POST /api/v1/agency/services
   */
  async createAgencyService(req, body) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['AGENCY', 'ADMIN']);
    const agencyProfile = dataStore.getAgencyProfile(user.id);
    const agencyId = agencyProfile?.id || user.agencyId || 'agency-hub-8821';

    const item = dataStore.createService({ ...body, agencyId });
    return {
      ok: true,
      service: item,
    };
  },

  /**
   * Delete or Deactivate Agency Service
   * DELETE /api/v1/agency/services/:id
   */
  async deleteAgencyService(req, serviceId) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['AGENCY', 'ADMIN']);
    if (!serviceId) throw new HttpError(400, 'MISSING_PARAM', 'Service ID is required');

    const deleted = dataStore.deleteService(serviceId);
    if (!deleted) throw new HttpError(404, 'NOT_FOUND', 'Service not found in catalog');
    return {
      ok: true,
      message: 'Service removed from catalog',
    };
  },

  /**
   * Reset Agency Services to Standard Defaults
   * POST /api/v1/agency/services/reset
   */
  async resetAgencyServices(req) {
    const user = authenticateRequest(req);
    authorizeRole(user, ['AGENCY', 'ADMIN']);
    const agencyProfile = dataStore.getAgencyProfile(user.id);
    const agencyId = agencyProfile?.id || user.agencyId || 'agency-hub-8821';

    const services = dataStore.resetCatalog(agencyId);
    return {
      ok: true,
      services,
      message: 'Service catalog restored to default Easy HiCare pricing',
    };
  },
};

