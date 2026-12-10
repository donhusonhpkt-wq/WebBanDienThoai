import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testAccounts, testDatabase } from './test-support.js';

function requester(base) {
  return async (route, { data, cookie, expected = 200 } = {}) => {
    const response = await fetch(base + route, {
      method: data ? 'POST' : 'GET',
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
      body: data && JSON.stringify(data)
    });
    const result = await response.json();
    assert.equal(response.status, expected, route + ' ' + JSON.stringify(result));
    return { result, headers: response.headers, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
}

test('Tài khoản trải nghiệm khớp PostgreSQL và quyền quản trị bị giới hạn', async t => {
  const database = await testDatabase(t, { publicDemo: true });
  await assert.rejects(database.setup('init'), /PH_PUBLIC_DEMO/);
  await database.setup('init-demo');
  assert.match(await database.setup('init-demo'), /đồng bộ/);
  const server = await database.start();
  const request = requester(server.base);
  assert.equal((await request('extra/store')).result.public_demo, true);
  const { result: accounts, headers } = await request('demo/accounts');
  assert.equal(headers.get('cache-control'), 'no-store');
  assert.deepEqual(accounts.map(account => account.role), ['customer', 'warehouse', 'admin']);
  for (const account of accounts) {
    assert.deepEqual(Object.keys(account).sort(), ['email', 'password', 'role']);
    assert.match(account.email, /@phonehub\.demo\.test$/);
    assert.notEqual(account.password, testAccounts[account.role].password);
  }
  await request('login', { data: testAccounts.admin, expected: 401 });
  const sessions = {};
  for (const { role, email, password } of accounts) {
    const { cookie } = await request('login', { data: { email, password } });
    sessions[role] = cookie;
    assert.equal((await request('me', { cookie })).result.role, role);
    await request('password', { cookie, data: { current: password, password: 'Another test password' }, expected: 403 });
  }
  const cookie = sessions.admin;
  const initialUsers = (await request('admin/users', { cookie })).result;
  const initialOrders = (await request('orders', { cookie })).result;
  assert.equal(initialOrders.length, 48);
  await request('register', { data: { name: 'Visitor', email: 'visitor@example.test', password: 'Visitor test password' } });
  await request('orders', { cookie: sessions.customer, data: {
    name: 'Visitor', phone: '0912345678', address: '123 Lạch Tray, Hải Phòng', payment: 'COD', items: [{ id: 1, qty: 1 }]
  } });
  assert.deepEqual((await request('admin/users', { cookie })).result, initialUsers);
  assert.deepEqual((await request('orders', { cookie })).result, initialOrders);
  for (const route of ['admin/contacts', 'tickets', 'extra/admin/roles', 'extra/admin/warranties']) {
    await request(route, { cookie, expected: 403 });
  }
  for (const route of ['admin/products', 'extra/admin/roles', 'orders/1/status', 'extra/reset-request']) {
    await request(route, { cookie, data: {}, expected: 403 });
  }
  await request('extra/admin/receipts', { cookie: sessions.warehouse });
  await request('extra/admin/receipts', { cookie: sessions.warehouse, data: {}, expected: 403 });

  await database.stop(server.child);
  const stale = await database.start({ PH_PUBLIC_DEMO_ADMIN_PASSWORD: 'Wrong alternative password' });
  await requester(stale.base)('demo/accounts', { expected: 503 });
  await database.stop(stale.child);
  const crossed = await database.start({ PH_PUBLIC_DEMO: '0' }, 503);
  await requester(crossed.base)('demo/accounts', { expected: 503 });
});

test('Bản chính ẩn thông tin đăng nhập trải nghiệm và cơ sở dữ liệu chính từ chối bật demo', async t => {
  const database = await testDatabase(t);
  await database.setup('init');
  const server = await database.start();
  const request = requester(server.base);
  assert.equal((await request('extra/store')).result.public_demo, false);
  await request('demo/accounts', { expected: 404 });
  const signedIn = await request('login', { data: testAccounts.admin });
  await request('admin/products', { cookie: signedIn.cookie, data: {
    name: 'Máy mới', brand: 'PhoneHub', description: 'Kiểm tra quyền Admin chính', active: true
  } });
  await database.stop(server.child);
  const crossed = await database.start({ PH_PUBLIC_DEMO: '1' }, 503);
  await requester(crossed.base)('demo/accounts', { expected: 503 });
});
