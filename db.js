import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

const transaction = new AsyncLocalStorage();
const databaseMode = new AsyncLocalStorage();
const pools = new Map();
export const standaloneDemo = process.env.PH_PUBLIC_DEMO === '1';

export function isDemoDatabase() {
  return databaseMode.getStore() ?? standaloneDemo;
}

export function withDatabaseMode(demo, work) {
  return databaseMode.run(demo, work);
}

export function configureDatabase(
  connectionString = isDemoDatabase() ? process.env.PH_DEMO_DATABASE_URL : process.env.DATABASE_URL
) {
  const demo = isDemoDatabase();
  if (pools.has(demo)) throw new Error('Kết nối PostgreSQL đã được cấu hình.');
  if (!connectionString) throw new Error('Thiếu URL PostgreSQL của môi trường đang chạy.');
  const url = new URL(connectionString);
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL phải là chuỗi kết nối PostgreSQL.');
  }
  if (url.hostname.endsWith('.neon.tech') || process.env.VERCEL === '1') {
    url.searchParams.set('sslmode', 'verify-full');
  }

  const pool = new pg.Pool({
    connectionString: url.toString(),
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 5_000,
    max: 5,
    enableChannelBinding: true,
    types: {
      getTypeParser(oid, format) {
        if (oid === 20 || oid === 1700)
          return (value) => {
            const number = Number(value);
            if (!Number.isSafeInteger(number))
              throw new Error('Số nguyên PostgreSQL vượt giới hạn JavaScript.');
            return number;
          };
        return pg.types.getTypeParser(oid, format);
      }
    }
  });
  pool.on('error', (error) => console.error('PhoneHub PostgreSQL pool', error.code ?? error.name));
  if (process.env.VERCEL === '1') attachDatabasePool(pool);
  pools.set(demo, pool);
  return pool;
}

export async function closeDatabase() {
  await Promise.all([...pools.values()].map(pool => pool.end()));
  pools.clear();
}

export function run(sql, ...values) {
  const client = transaction.getStore() ?? pools.get(isDemoDatabase()) ?? configureDatabase();
  return client.query(sql, values);
}

export async function q(sql, ...values) {
  return (await run(sql, ...values)).rows;
}

export async function one(sql, ...values) {
  return (await q(sql, ...values))[0];
}

export async function tx(work) {
  if (transaction.getStore()) return work();
  const client = await (pools.get(isDemoDatabase()) ?? configureDatabase()).connect();
  let discard;
  try {
    await client.query('BEGIN');
    // Serialize writes across instances, including stock, order status and IMEI updates.
    await client.query('SELECT pg_advisory_xact_lock(17027, 501)');
    const result = await transaction.run(client, work);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      discard = rollbackError;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}
