import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const disabledPassword = '!';
export const validEmail = (value) =>
  /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value) && value.length <= 150;

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  if (password === undefined) return disabledPassword;
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

export function matchesPassword(password, hash) {
  if (
    typeof password !== 'string' ||
    password.length > 128 ||
    typeof hash !== 'string' ||
    !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash)
  )
    return false;
  const [salt, expected] = hash.split(':');
  return timingSafeEqual(Buffer.from(expected, 'hex'), scryptSync(password, salt, 64));
}

export function accountConfig() {
  const adminEmail = (process.env.PH_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.PH_ADMIN_PASSWORD;
  const demoEmail = 'demo@phonehub.vn';
  const warehouseEmail = 'warehouse@phonehub.vn';
  if (!validEmail(adminEmail) || [demoEmail, warehouseEmail].includes(adminEmail)) {
    throw new Error('PH_ADMIN_EMAIL phải là email quản trị hợp lệ, khác email khách mẫu và kho mẫu.');
  }
  for (const [key, password] of [
    ['PH_ADMIN_PASSWORD', adminPassword],
    ['PH_DEMO_PASSWORD', process.env.PH_DEMO_PASSWORD],
    ['PH_WAREHOUSE_PASSWORD', process.env.PH_WAREHOUSE_PASSWORD]
  ]) {
    if (
      (key === 'PH_ADMIN_PASSWORD' || password) &&
      (!password ||
        password.length < 12 ||
        password.length > 128 ||
        /^(Admin|Demo|Warehouse|Sample)@12345$/.test(password))
    ) {
      throw new Error(key + ' phải có 12–128 ký tự và khác mật khẩu mẫu cũ.');
    }
  }
  return [
    { name: 'Quản trị viên', email: adminEmail, hash: hashPassword(adminPassword), role: 'admin' },
    {
      name: 'Khách hàng demo',
      email: demoEmail,
      hash: hashPassword(process.env.PH_DEMO_PASSWORD || undefined),
      role: 'customer'
    },
    {
      name: 'Nhân viên kho',
      email: warehouseEmail,
      hash: hashPassword(process.env.PH_WAREHOUSE_PASSWORD || undefined),
      role: 'warehouse'
    }
  ];
}
