import { one, q } from './db.js';
import { matchesPassword } from './passwords.js';

export const publicDemo = process.env.PH_PUBLIC_DEMO === '1';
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
let databaseMode;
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
  databaseMode ??= (async () => {
    const row = await one('SELECT value FROM settings WHERE key=$1', demoMarker);
    if (Boolean(row) !== publicDemo) throw new Error('Cấu hình môi trường và cơ sở dữ liệu không khớp.');
    if (!row) return null;
    const limits = JSON.parse(row.value);
    if (!Number.isSafeInteger(limits.lastUserId) || !Number.isSafeInteger(limits.lastOrderId)) {
      throw new Error('Cơ sở dữ liệu demo chưa sẵn sàng.');
    }
    return limits;
  })().catch(error => {
    databaseMode = undefined;
    throw error;
  });
  return databaseMode;
}

export function isSharedDemoAccount(email) {
  return publicDemo && emails.includes(email);
}

export async function verifiedDemoCredentials() {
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
