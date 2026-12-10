import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

export const testAccounts = {
  admin: { email: 'admin@phonehub.vn', password: 'PhoneHub Test Admin 2026!' },
  customer: { email: 'demo@phonehub.vn', password: 'PhoneHub Test Customer 2026!' },
  warehouse: { email: 'warehouse@phonehub.vn', password: 'PhoneHub Test Warehouse 2026!' }
};

async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function stopPostgres(db, databaseDir) {
  if (process.platform !== 'win32') return db.stop();
  const { pg_ctl } = await import('@embedded-postgres/windows-x64');
  const child = spawn(pg_ctl, ['stop', '-D', databaseDir, '-m', 'fast', '-w', '-t', '15'], {
    stdio: 'ignore'
  });
  const [code] = await once(child, 'exit');
  if (code !== 0) return db.stop();
  // pg_ctl stops the complete cluster. Clear the process tracked by embedded-postgres's exit hook.
  db.process = undefined;
}

export async function testDatabase(t, options = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'phonehub-pg-'));
  const pgPort = await freePort();
  const databaseDir = path.join(dir, 'postgres');
  const db = new EmbeddedPostgres({
    databaseDir,
    user: 'phonehub',
    password: 'temporary-local-test',
    port: pgPort,
    initdbFlags: ['--encoding=UTF8'],
    onLog() {},
    onError() {}
  });
  let started = false;
  const children = new Set();
  async function stop(child) {
    if (!children.has(child)) return;
    const exit = once(child, 'exit');
    child.kill();
    await exit;
  }
  t.after(async () => {
    await Promise.all([...children].map(stop));
    if (started) await stopPostgres(db, databaseDir);
    if (
      path.dirname(path.resolve(dir)) === path.resolve(tmpdir()) &&
      path.basename(dir).startsWith('phonehub-pg-')
    ) {
      await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });
  await db.initialise();
  await db.start();
  started = true;
  const url = `postgresql://phonehub:temporary-local-test@127.0.0.1:${pgPort}/postgres?sslmode=disable`;
  const env = {
    ...process.env,
    VERCEL: '',
    NODE_ENV: 'test',
    DATABASE_URL: url,
    DATABASE_URL_UNPOOLED: url,
    PH_ADMIN_EMAIL: testAccounts.admin.email,
    PH_ADMIN_PASSWORD: testAccounts.admin.password,
    PH_DEMO_PASSWORD: testAccounts.customer.password,
    PH_WAREHOUSE_PASSWORD: testAccounts.warehouse.password,
    PH_DEMO: options.demo ? '1' : '0',
    PH_PUBLIC_DEMO: options.publicDemo ? '1' : '0',
    PH_MAIN_DEMO_ACCOUNTS: '0',
    PH_DEMO_DATABASE_URL: url,
    PH_DEMO_DATABASE_URL_UNPOOLED: url,
    PH_PUBLIC_DEMO_CUSTOMER_PASSWORD: 'Temporary public buyer secret!',
    PH_PUBLIC_DEMO_WAREHOUSE_PASSWORD: 'Temporary public warehouse secret!',
    PH_PUBLIC_DEMO_ADMIN_PASSWORD: 'Temporary public admin secret!',
    RESEND_API_KEY: '',
    PH_RESET_FROM: '',
    PH_RESET_SECRET: '',
    PH_RESET_LOG: options.resetLog ? '1' : '0',
    OPENAI_API_KEY: '',
    PORT: String(await freePort())
  };
  function launch(args, overrides) {
    const child = spawn(process.execPath, args, { env: { ...env, ...overrides }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (data) => {
      output += data;
    });
    child.stderr.on('data', (data) => {
      output += data;
    });
    children.add(child);
    child.once('exit', () => children.delete(child));
    return { child, output: () => output };
  }

  async function setup(...args) {
    const { child, output } = launch(['database-setup.js', ...args]);
    const [status] = await once(child, 'close');
    if (status !== 0) throw new Error(output());
    return output();
  }

  async function start(overrides, expectedStatus = 200) {
    const { child, output } = launch(['start.js'], overrides);
    const origin = 'http://127.0.0.1:' + env.PORT;
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        const response = await fetch(origin + '/api/products');
        await response.text();
        if (response.status === expectedStatus)
          return { origin, base: origin + '/api/', child, output };
      } catch {}
      if (child.exitCode !== null) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('PhoneHub không sẵn sàng. ' + output());
  }

  return { dir, url, setup, start, stop };
}

export async function startTestServer(t, options) {
  const db = await testDatabase(t, options);
  await db.setup('init');
  return db.start();
}
