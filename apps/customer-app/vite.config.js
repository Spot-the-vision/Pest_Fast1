import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = path.join(__dirname, '../../.pest-free-live-state.json');

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'pest-free-api',
      configureServer(server) {
        // Cross-port shared state
        // Reset shared state
        server.middlewares.use('/api/state/reset', (req, res) => {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
          if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
          try {
            if (fs.existsSync(STATE_FILE)) fs.unlinkSync(STATE_FILE);
          } catch (_) {}
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, reset: true }));
        });

        server.middlewares.use('/api/state', (req, res) => {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

          if (req.method === 'GET') {
            try {
              const data = fs.existsSync(STATE_FILE) ? fs.readFileSync(STATE_FILE, 'utf-8') : '{}';
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(data);
            } catch { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{}'); }
            return;
          }

          if (req.method === 'POST') {
            let body = '';
            req.on('data', c => { body += c; });
            req.on('end', () => {
              try {
                const incoming = JSON.parse(body || '{}');
                let existing = {};
                if (fs.existsSync(STATE_FILE)) {
                  try { existing = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')); } catch (_) {}
                }
                const merged = { ...existing, ...incoming };
                if (existing.workCompletedByWorker) merged.workCompletedByWorker = true;
                if (existing.customerReview) merged.customerReview = existing.customerReview;
                if (existing.pinVerifiedByWorker) merged.pinVerifiedByWorker = true;
                if (existing.paymentQrGenerated) merged.paymentQrGenerated = true;
                if (existing.customerPaid) merged.customerPaid = true;

                const STATUS_RANK = {
                  BOOKING_PLACED: 1,
                  AGENCY_APPROVED: 2,
                  TECHNICIAN_ACCEPTED: 3,
                  ON_THE_WAY: 4,
                  ARRIVED: 5,
                  IN_PROGRESS: 6,
                  COMPLETED: 7,
                  CANCELLED: -1,
                };
                if (existing.booking && incoming.booking) {
                  const existRank = STATUS_RANK[existing.booking.status] || 0;
                  const incRank = STATUS_RANK[incoming.booking.status] || 0;
                  if (existRank > incRank && incoming.booking.status !== 'CANCELLED') {
                    merged.booking = { ...incoming.booking, status: existing.booking.status };
                  }
                }
                const tmp = STATE_FILE + '.tmp.' + process.pid + '.' + Date.now();
                fs.writeFileSync(tmp, JSON.stringify(merged, null, 2), 'utf-8');
                fs.renameSync(tmp, STATE_FILE);
              } catch (_) {
                try { fs.writeFileSync(STATE_FILE, body, 'utf-8'); } catch (_) {}
              }
              res.writeHead(204);
              res.end();
            });
            return;
          }
          res.writeHead(405);
          res.end();
        });
      },
    },
  ],
  server: {
    proxy: {
      '/api/v1': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
    fs: {
      allow: [
        path.resolve(__dirname, '../../'),
      ],
    },
  },
  resolve: {
    alias: {
      '@pest-free/admin-dashboard': path.resolve(__dirname, '../admin-dashboard/src/App.jsx'),
      '@pest-free/agency-dashboard': path.resolve(__dirname, '../agency-dashboard/src/App.jsx'),
      '@pest-free/worker-app': path.resolve(__dirname, '../worker-app/src/App.jsx'),
      'react-native': path.resolve(__dirname, '../../packages/ui-kit/primitives.jsx'),
      'react-native-web': path.resolve(__dirname, '../../packages/ui-kit/primitives.jsx'),
      'ui-kit': path.resolve(__dirname, '../../packages/ui-kit/index.jsx'),
      '@pest-free/ui-kit': path.resolve(__dirname, '../../packages/ui-kit/index.jsx'),
      'shared-types': path.resolve(__dirname, '../../packages/shared-types/index.js'),
      '@pest-free/shared-types': path.resolve(__dirname, '../../packages/shared-types/index.js'),
      '@pest-free/shared-config': path.resolve(__dirname, '../../packages/shared-config/index.js'),
      '@pest-free/shared-utils': path.resolve(__dirname, '../../packages/shared-utils/index.js'),
      '@pest-free/shared-hooks': path.resolve(__dirname, '../../packages/shared-hooks/index.js'),
      '@pest-free/api-client': path.resolve(__dirname, '../../packages/api-client/index.js'),
    },
  },
});