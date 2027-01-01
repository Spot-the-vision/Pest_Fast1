/**
 * Standardized HTTP API Client for Easy HiCare
 * Pure JavaScript ESM client with:
 * - Base URL & Auth token header management
 * - Automatic X-Request-Id and Idempotency-Key injection
 * - 204 No Content safe handling (FAR H6)
 * - Standardized error envelope normalization ({ error: { code, message, details, requestId } })
 */

function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class ApiError extends Error {
  constructor(message, status = 500, code = 'INTERNAL_ERROR', details = null, requestId = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export function createHttpClient(config = {}) {
  let authToken = config.authToken || null;
  const baseUrl = config.baseUrl ||
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
    '/api/v1';

  function setAuthToken(token) {
    authToken = token;
  }

  function getAuthToken() {
    return authToken;
  }

  async function request(endpoint, options = {}) {
    const url = endpoint.startsWith('http://') || endpoint.startsWith('https://')
      ? endpoint
      : `${baseUrl.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}`;

    const headers = {
      'Accept': 'application/json',
      'X-Request-Id': options.requestId || generateUuid(),
      ...options.headers,
    };

    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }

    if (['POST', 'PUT', 'PATCH'].includes((options.method || 'GET').toUpperCase()) && !headers['Idempotency-Key']) {
      headers['Idempotency-Key'] = generateUuid();
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      const requestId = response.headers.get('x-request-id') || headers['X-Request-Id'];

      if (response.status === 204) {
        return { ok: true, status: 204, data: null, requestId };
      }

      let payload = null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        try {
          payload = await response.json();
        } catch (_) {
          payload = null;
        }
      } else {
        const text = await response.text();
        payload = text ? { message: text } : null;
      }

      if (!response.ok) {
        const errObj = (payload && payload.error) || payload || {};
        throw new ApiError(
          errObj.message || `Request failed with status ${response.status}`,
          response.status,
          errObj.code || 'HTTP_ERROR',
          errObj.details || null,
          requestId
        );
      }

      return {
        ok: true,
        status: response.status,
        data: payload,
        requestId,
      };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(
        err.message || 'Network connection failed',
        0,
        'NETWORK_ERROR',
        null,
        headers['X-Request-Id']
      );
    }
  }

  return {
    setAuthToken,
    getAuthToken,
    clearAuthToken: () => setAuthToken(null),
    request,
    get: (endpoint, opts) => request(endpoint, { ...opts, method: 'GET' }),
    post: (endpoint, body, opts) => request(endpoint, { ...opts, method: 'POST', body }),
    put: (endpoint, body, opts) => request(endpoint, { ...opts, method: 'PUT', body }),
    patch: (endpoint, body, opts) => request(endpoint, { ...opts, method: 'PATCH', body }),
    delete: (endpoint, opts) => request(endpoint, { ...opts, method: 'DELETE' }),
  };
}

export const httpClient = createHttpClient();

