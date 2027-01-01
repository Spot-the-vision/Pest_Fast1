import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import net from 'net';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function findViteBin() {
  const candidates = [
    path.resolve(__dirname, 'node_modules', 'vite', 'bin', 'vite.js'),
    path.resolve(__dirname, 'node_modules', '.pnpm', 'vite@8.3.5', 'node_modules', 'vite', 'bin', 'vite.js'),
    path.resolve(__dirname, '..', '..', 'node_modules', 'vite', 'bin', 'vite.js'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const pnpmDir = path.resolve(__dirname, 'node_modules', '.pnpm');
  if (fs.existsSync(pnpmDir)) {
    try {
      const entries = fs.readdirSync(pnpmDir);
      const viteEntry = entries.find(e => e.startsWith('vite@'));
      if (viteEntry) {
        const p = path.resolve(pnpmDir, viteEntry, 'node_modules', 'vite', 'bin', 'vite.js');
        if (fs.existsSync(p)) return p;
      }
    } catch (_) {}
  }
  return null;
}

const viteBin = findViteBin();

// Check if a port is available
function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, '0.0.0.0');
  });
}

// Find first available open port
async function findAvailablePort(startPort) {
  let port = startPort;
  while (!(await isPortAvailable(port))) {
    port++;
  }
  return port;
}

const targetArg = process.argv[2] ? process.argv[2].toLowerCase() : 'all';

const APP_CONFIGS = {
  admin: { dir: 'apps/admin-dashboard', port: 5174, name: 'Admin Dashboard' },
  agency: { dir: 'apps/agency-dashboard', port: 5175, name: 'Agency Operations' },
  worker: { dir: 'apps/worker-app', port: 5176, name: 'Technician Field Console' },
  customer: { dir: 'apps/customer-app', port: 3000, name: 'Customer Web App' },
  all: { dir: 'apps/customer-app', port: 3000, name: 'Unified Easy HiCare Server' },
};

const selectedConfig = APP_CONFIGS[targetArg] || {
  dir: 'apps/customer-app',
  port: !isNaN(parseInt(targetArg, 10)) ? parseInt(targetArg, 10) : 3000,
  name: 'Unified Easy HiCare Server',
};

const requestedPort = parseInt(
  process.env.PORT || process.env.CUSTOMER_PORT || selectedConfig.port,
  10
);

function spawnApiServer(apiPort = 4000) {
  const apiPath = path.resolve(__dirname, 'apps/api/src/main.js');
  if (!fs.existsSync(apiPath)) return null;
  const child = spawn(process.execPath, [apiPath], {
    cwd: path.resolve(__dirname, 'apps/api'),
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(apiPort),
      FORCE_COLOR: '1',
    },
  });
  child.on('error', (err) => {
    console.error(`\x1b[31m[API Server] Error:\x1b[0m`, err);
  });
  return child;
}

function spawnViteApp(appDir, port, name, apiUrl) {
  const env = {
    ...process.env,
    FORCE_COLOR: '1',
    VITE_API_URL: apiUrl || `http://localhost:${port}`,
  };

  let child;
  if (viteBin) {
    child = spawn(process.execPath, [viteBin, '--port', String(port), '--strictPort', 'false'], {
      cwd: appDir,
      stdio: 'inherit',
      env
    });
  } else {
    child = spawn('npx', ['vite', '--port', String(port), '--strictPort', 'false'], {
      cwd: appDir,
      stdio: 'inherit',
      shell: true,
      env
    });
  }

  child.on('error', (err) => {
    console.error(`\x1b[31m[${name}] Error:\x1b[0m`, err);
  });

  return child;
}

async function main() {
  // Enforce Unified Single-Port Host (All 4 dashboards accessible via single dynamic port + URL paths)
  const dynamicPort = await findAvailablePort(requestedPort);
  if (dynamicPort !== requestedPort) {
    console.log(`\x1b[33m[Notice]\x1b[0m Port ${requestedPort} is occupied. Dynamically allocated port ${dynamicPort}`);
  }

  const appDir = path.resolve(__dirname, selectedConfig.dir);
  const baseUrl = `http://localhost:${dynamicPort}`;
  const apiPort = parseInt(process.env.API_PORT || '4000', 10);

  console.log('\n========================================================================');
  console.log(`  🚀 Easy HiCare (${selectedConfig.name}) Running on Port ${dynamicPort}`);
  console.log('========================================================================');
  if (targetArg === 'all' || !APP_CONFIGS[targetArg]) {
    console.log(`  • 🛒 Customer Portal    : ${baseUrl}/customer  (or ${baseUrl}/)`);
    console.log(`  • 🔧 Technician Field   : ${baseUrl}/technician`);
    console.log(`  • 🏢 Agency Operations  : ${baseUrl}/agency`);
    console.log(`  • 🛡️ Super-Admin Kernel : ${baseUrl}/admin`);
    console.log(`  • ⚡ Development Proxy  : ${baseUrl}/api/state (dev only)`);
  } else {
    console.log(`  • 🌐 Target Application : ${selectedConfig.name} at ${baseUrl}`);
  }
  console.log(`  • 🔌 Backend API Kernel : http://localhost:${apiPort} (routes: /api/v1/*)`);
  console.log('========================================================================\n');

  const apiChild = spawnApiServer(apiPort);
  const child = spawnViteApp(appDir, dynamicPort, selectedConfig.name, baseUrl);
  const cleanup = () => {
    try { if (child) child.kill(); } catch (_) {}
    try { if (apiChild) apiChild.kill(); } catch (_) {}
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

main().catch((err) => {
  console.error('Failed to initialize development runner:', err);
  process.exit(1);
});
