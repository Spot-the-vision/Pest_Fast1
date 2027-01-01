import http from 'node:http';
import crypto from 'node:crypto';
import { routeRequest } from './router.js';
import { HttpError } from './auth/guards.js';
import { dataStore } from './common/store.js';
import { isDbEnabled } from './common/db.js';
import { initDatabaseAndHydrate } from './common/supabaseSync.js';

const PORT = parseInt(process.env.PORT || process.env.API_PORT || '4000', 10);

function sendJson(res, statusCode, data, headers = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': process.env.CORS_ORIGINS || '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key, X-Request-Id',
    ...headers,
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  res.setHeader('X-Request-Id', requestId);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': process.env.CORS_ORIGINS || '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key, X-Request-Id',
    });
    res.end();
    return;
  }

  // Parse JSON request body
  let body = {};
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    try {
      const buffers = [];
      for await (const chunk of req) {
        buffers.push(chunk);
      }
      const raw = Buffer.concat(buffers).toString('utf8');
      if (raw.trim()) {
        body = JSON.parse(raw);
      }
    } catch (parseErr) {
      return sendJson(res, 400, {
        error: {
          code: 'MALFORMED_JSON',
          message: 'Could not parse request body as valid JSON',
          details: parseErr.message,
          requestId,
        },
      });
    }
  }

  const meta = {
    requestId,
    ipAddress: req.socket.remoteAddress || '',
    userAgent: req.headers['user-agent'] || '',
  };

  try {
    const result = await routeRequest(req, body, meta);
    sendJson(res, 200, result);
  } catch (err) {
    if (err instanceof HttpError) {
      return sendJson(res, err.status, {
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
          requestId,
        },
      });
    }

    console.error(`[API Internal Error] [${requestId}]:`, err);
    sendJson(res, 500, {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected internal error occurred on the API server',
        details: process.env.NODE_ENV === 'production' ? null : err.message,
        requestId,
      },
    });
  }
});

if (process.env.NODE_ENV !== 'test') {
  (async () => {
    if (isDbEnabled()) {
      try {
        const res = await initDatabaseAndHydrate(dataStore.collections);
        console.log(`[Easy HiCare API] Supabase Postgres hydrated:`, res);
      } catch (err) {
        console.error('[Easy HiCare API] Supabase hydration failed:', err.message);
      }
    }
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`[Easy HiCare API] Kernel listening on http://localhost:${PORT} (v1 base: /api/v1)`);
    });
  })();
}

export default server;
