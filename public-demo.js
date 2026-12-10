import { isDemoDatabase, one, q, standaloneDemo } from './db.js';
import { matchesPassword } from './passwords.js';

export const mainDemoAccounts = process.env.PH_MAIN_DEMO_ACCOUNTS === '1';
export const showDemoAccounts = standaloneDemo || mainDemoAccounts;
export const demoMarker = 'phonehub_public_demo_v1';
const accounts = [
  {
    role: 'customer',
    name: 'Khách hàng demo',
    email: 'customer@phonehub.demo.test',
    key: 'PH_PUBLIC_DEMO_CUSTOMER_PASSWORD'
  },
  {
    role: 'warehouse',
    name: 'Nhân viên kho demo',
    email: 'warehouse@phonehub.demo.test',
    key: 'PH_PUBLIC_DEMO_WAREHOUSE_PASSWORD'
  },
  {
    role: 'admin',
    name: 'Quản trị viên demo',
    email: 'admin@phonehub.demo.test',
    key: 'PH_PUBLIC_DEMO_ADMIN_PASSWORD'
  }
];
const emails = accounts.map(account => account.email);
const verifiedModes = new Map();
let verifiedHashes;
let verifiedAccounts;

export function configuredDemoAccounts() {
  const credentials = accounts.map(({ key, ...account }) => ({ ...account, password: process.env[key] }));
  const passwords = credentials.map(account => account.password);
  const privateValues = [
    'PH_ADMIN_PASSWORD',
    'PH_DEMO_PASSWORD',
    'PH_WAREHOUSE_PASSWORD',
    'DATABASE_URL',
    'DATABASE_URL_UNPOOLED',
    'PH_DEMO_DATABASE_URL',
    'PH_DEMO_DATABASE_URL_UNPOOLED'
  ].map(key => process.env[key]);
  const invalid = passwords.some(value =>
    !value || value.length < 12 || value.length > 128 ||
    /[\r\n]|postgres(?:ql)?:\/\//i.test(value) || privateValues.includes(value)
  );
  if (invalid || new Set(passwords).size !== accounts.length) {
    throw new Error('Đặt ba mật khẩu demo riêng, khác nhau và dài 12–128 ký tự.');
  }
  return credentials;
}

export function requireDatabaseMode() {
  const demo = isDemoDatabase();
  if (verifiedModes.has(demo)) return verifiedModes.get(demo);
  const verification = (async () => {
    const row = await one('SELECT value FROM settings WHERE key=$1', demoMarker);
    if (Boolean(row) !== demo) throw new Error('Cấu hình môi trường và cơ sở dữ liệu không khớp.');
    if (!row) return null;
    const limits = JSON.parse(row.value);
    if (!Number.isSafeInteger(limits.lastUserId) || !Number.isSafeInteger(limits.lastOrderId)) {
      throw new Error('Cơ sở dữ liệu demo chưa sẵn sàng.');
    }
    return limits;
  })().catch(error => {
    verifiedModes.delete(demo);
    throw error;
  });
  verifiedModes.set(demo, verification);
  return verification;
}

export function isDemoEmail(email) {
  return emails.includes(String(email || '').trim().toLowerCase());
}

export async function verifiedDemoCredentials() {
  if (!isDemoDatabase()) throw new Error('Tài khoản trải nghiệm yêu cầu cơ sở dữ liệu demo.');
  const stored = await q('SELECT email,role,password FROM users WHERE email=ANY($1::text[]) ORDER BY email', emails);
  const signature = JSON.stringify(stored);
  if (signature === verifiedHashes) return verifiedAccounts;
  const credentials = configuredDemoAccounts();
  for (const { email, role, password } of credentials) {
    const row = stored.find(account => account.email === email);
    if (row?.role !== role || !matchesPassword(password, row.password)) {
      throw new Error('Tài khoản demo chưa khớp với cơ sở dữ liệu.');
    }
  }
  verifiedAccounts = credentials.map(({ email, role, password }) => ({ email, role, password }));
  verifiedHashes = signature;
  return verifiedAccounts;
}
