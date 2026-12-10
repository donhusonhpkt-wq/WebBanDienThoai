import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { closeDatabase, configureDatabase, one, run, tx } from './db.js';
import { seedDatabase } from './seed.js';
import { accountConfig, disabledPassword } from './passwords.js';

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
    if (await one("SELECT value FROM settings WHERE key IN ('phonehub_seed_v1','sqlite_import_v1')")) {
      return 'Cơ sở dữ liệu PhoneHub đã được thiết lập.';
    }
    await requireEmpty();
    await seedDatabase();
    await run("INSERT INTO settings VALUES('phonehub_seed_v1','1')");
    return 'Đã khởi tạo dữ liệu mẫu và tài khoản quản trị.';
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
      return 'Đã nhập SQLite. Số bản ghi nguồn: ' + JSON.stringify(counts);
    });
  } finally {
    sqlite.close();
  }
}

try {
  const [action, source] = process.argv.slice(2);
  if (action !== 'init' && action !== 'import-sqlite')
    throw new Error('Dùng npm run db:init hoặc npm run db:import-sqlite.');
  configureDatabase(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);
  console.log(await (action === 'init' ? initialize() : importDatabase(source || defaultSource)));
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
