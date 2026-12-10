import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { closeDatabase, configureDatabase, one, run, standaloneDemo, tx } from './db.js';
import { seedDatabase } from './seed.js';
import { accountConfig, disabledPassword, hashPassword, matchesPassword } from './passwords.js';
import { configuredDemoAccounts, demoMarker } from './public-demo.js';
import { installAdvisorStorage } from './advisor-storage.js';

// Parents precede their dependent tables. Sessions and recovery codes are intentionally omitted.
const tables = [
  'users',
  'products',
  'variants',
  'coupons',
  'orders',
  'order_items',
  'reviews',
  'stock_log',
  'tickets',
  'order_history',
  'contacts',
  'addresses',
  'suppliers',
  'receipts',
  'imeis',
  'banners',
  'tradeins',
  'audit',
  'shipments',
  'settings',
  'warranties',
  'product_images'
];
const schema = new URL('./schema.sql', import.meta.url);
const defaultSource = fileURLToPath(new URL('./data/phonehub.db', import.meta.url));

async function requireEmpty() {
  for (const table of [...tables, 'sessions', 'reset_codes']) {
    if (await one(`SELECT 1 FROM ${table} LIMIT 1`)) {
      throw new Error(
        'PostgreSQL đã có dữ liệu tại bảng ' + table + '. Hãy dùng cơ sở dữ liệu mới để tránh ghi đè.'
      );
    }
  }
}

async function initialize() {
  return tx(async () => {
    await run(await readFile(schema, 'utf8'));
    if (await one('SELECT value FROM settings WHERE key=$1', demoMarker)) {
      throw new Error('Cơ sở dữ liệu này dành riêng cho demo.');
    }
    if (await one("SELECT value FROM settings WHERE key IN ('phonehub_seed_v1','sqlite_import_v1')")) {
      await installAdvisorStorage();
      return 'Cơ sở dữ liệu PhoneHub đã được thiết lập.';
    }
    await requireEmpty();
    await seedDatabase();
    await installAdvisorStorage();
    await run("INSERT INTO settings VALUES('phonehub_seed_v1','1')");
    return 'Đã khởi tạo dữ liệu mẫu và tài khoản quản trị.';
  });
}

async function initializePublicDemo() {
  const accounts = configuredDemoAccounts();
  return tx(async () => {
    await run(await readFile(schema, 'utf8'));
    if (await one('SELECT value FROM settings WHERE key=$1', demoMarker)) {
      await installAdvisorStorage();
      for (const { email, password, role } of accounts) {
        const stored = await one('SELECT id,role,password FROM users WHERE email=$1', email);
        if (stored?.role !== role) throw new Error('Vai trò tài khoản demo không hợp lệ.');
        if (matchesPassword(password, stored.password)) continue;
        await run('UPDATE users SET password=$1 WHERE id=$2', hashPassword(password), stored.id);
        await run('DELETE FROM sessions WHERE user_id=$1', stored.id);
      }
      return 'Đã đồng bộ mật khẩu tài khoản trải nghiệm.';
    }
    await requireEmpty();
    process.env.PH_DEMO = '1';
    await seedDatabase(accounts.map(({ password, ...account }) => ({ ...account, hash: hashPassword(password) })));
    await installAdvisorStorage();
    const limits = await one('SELECT (SELECT max(id) FROM users) AS "lastUserId", (SELECT max(id) FROM orders) AS "lastOrderId"');
    await run('INSERT INTO settings VALUES($1,$2)', demoMarker, JSON.stringify(limits));
    return 'Đã tạo dữ liệu giả lập và ba tài khoản trải nghiệm.';
  });
}

async function importDatabase(sourcePath) {
  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    sqlite.exec('BEGIN');
    const sourceTables = new Set(
      sqlite
        .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
        .all()
        .map((row) => row.name)
    );
    if (
      !sourceTables.has('users') ||
      !sourceTables.has('products') ||
      !sourceTables.has('variants') ||
      !sqlite.prepare('SELECT id FROM products LIMIT 1').get()
    ) {
      throw new Error('Tệp SQLite không chứa danh mục PhoneHub.');
    }
    const accounts = accountConfig();
    return await tx(async () => {
      await run(await readFile(schema, 'utf8'));
      if (await one("SELECT value FROM settings WHERE key='sqlite_import_v1'")) {
        await installAdvisorStorage();
        return 'Dữ liệu SQLite đã được nhập trước đó.';
      }
      await requireEmpty();
      const counts = {};
      for (const table of tables) {
        if (!sourceTables.has(table)) continue;
        const rows = sqlite.prepare(`SELECT * FROM ${table}`).all();
        counts[table] = rows.length;
        if (!rows.length) continue;
        const columns = Object.keys(rows[0]);
        const names = columns.map((name) => '"' + name.replaceAll('"', '""') + '"').join(',');
        const parameters = columns.map((_, index) => '$' + (index + 1)).join(',');
        for (const row of rows) {
          await run(
            `INSERT INTO ${table} (${names}) VALUES (${parameters})`,
            ...columns.map((name) => row[name])
          );
        }
        if (columns.includes('id')) {
          const { next } = await one(`SELECT greatest(max(id)::bigint + 1, 1) AS next FROM ${table}`);
          await run(`ALTER TABLE ${table} ALTER COLUMN id RESTART WITH ${next}`);
        }
      }
      await run(
        `UPDATE users SET password=$1 WHERE email='admin@phonehub.vn'
        OR email ~ '^customer[1-8]@example[.]test$'`,
        disabledPassword
      );
      for (const account of accounts) {
        await run(
          `INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4)
          ON CONFLICT(email) DO UPDATE SET password=excluded.password,role=excluded.role`,
          account.name,
          account.email,
          account.hash,
          account.role
        );
      }
      await run(
        "INSERT INTO settings VALUES('sale_end',$1) ON CONFLICT DO NOTHING",
        String(Date.now() + 7 * 86400000)
      );
      await run("INSERT INTO settings VALUES('sqlite_import_v1','1')");
      await installAdvisorStorage();
      return 'Đã nhập SQLite. Số bản ghi nguồn: ' + JSON.stringify(counts);
    });
  } finally {
    sqlite.close();
  }
}

try {
  const [action, source] = process.argv.slice(2);
  if (!['init', 'init-demo', 'import-sqlite'].includes(action))
    throw new Error('Dùng npm run db:init, npm run db:init-demo hoặc npm run db:import-sqlite.');
  if ((action === 'init-demo') !== standaloneDemo) throw new Error('Kiểm tra PH_PUBLIC_DEMO trước khi thiết lập.');
  configureDatabase(standaloneDemo
    ? process.env.PH_DEMO_DATABASE_URL_UNPOOLED || process.env.PH_DEMO_DATABASE_URL
    : process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);
  console.log(await (action === 'init-demo' ? initializePublicDemo() : action === 'init' ? initialize() : importDatabase(source || defaultSource)));
} catch (error) {
  if (error.code || error instanceof TypeError) {
    console.error(
      'Không thiết lập được cơ sở dữ liệu. Kiểm tra URL, quyền kết nối và tính tương thích của dữ liệu.',
      error.code ?? ''
    );
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
