import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './passwords.js';
import { testAccounts, testDatabase } from './test-support.js';

function client(base) {
  return async (route, { data, cookie, status = 200 } = {}) => {
    const response = await fetch(base + route, {
      method: data ? 'POST' : 'GET',
      headers: {
        ...(data ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {})
      },
      body: data ? JSON.stringify(data) : undefined
    });
    const json = await response.json();
    assert.equal(response.status, status, JSON.stringify(json));
    return { json, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
}

test('Nhập SQLite WAL, giữ dữ liệu và ID, lưu phiên và liên hệ qua lần khởi động mới', async (t) => {
  const db = await testDatabase(t, { resetLog: true });
  const source = path.join(db.dir, 'source.db');
  const userPassword = 'Mat khau SQLite 2026';
  {
    using sqlite = new DatabaseSync(source);
    sqlite.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT,password TEXT,role TEXT);
    CREATE TABLE sessions(token TEXT PRIMARY KEY,user_id INTEGER,expires INTEGER);
    CREATE TABLE reset_codes(user_id INTEGER PRIMARY KEY,code_hash TEXT,expires INTEGER,attempts INTEGER);
    CREATE TABLE products(id INTEGER PRIMARY KEY,name TEXT,brand TEXT,description TEXT);
    CREATE TABLE variants(id INTEGER PRIMARY KEY,product_id INTEGER,storage TEXT,color TEXT,price INTEGER,old_price INTEGER,stock INTEGER);
    INSERT INTO products VALUES(42,'Máy cũ','PhoneHub','Sản phẩm đã lưu');
    INSERT INTO variants VALUES(52,42,'128GB','Xanh',12000000,13000000,1);
    INSERT INTO sessions VALUES('${'a'.repeat(64)}',10,4000000000000);
    INSERT INTO reset_codes VALUES(10,'ma-cu',4000000000000,0);
  `);
    sqlite
      .prepare("INSERT INTO users VALUES(10,'Khách cũ','old@example.test',?,'customer')")
      .run(hashPassword(userPassword));
    sqlite
      .prepare("INSERT INTO users VALUES(11,'Admin cũ','admin@phonehub.vn',?,'admin')")
      .run(hashPassword('Admin@12345'));
    const before = await Promise.all([readFile(source), readFile(source + '-wal')]);
    assert.match(await db.setup('import-sqlite', source), /"products":1/);
    assert.match(await db.setup('import-sqlite', source), /đã được nhập/);
    assert.match(await db.setup('init'), /đã được thiết lập/);
    assert.deepEqual(await Promise.all([readFile(source), readFile(source + '-wal')]), before);
  }

  const server = await db.start();
  let request = client(server.base);
  assert.equal((await request('products')).json[0].id, 42);
  assert.equal((await request('me', { cookie: 'ph=' + 'a'.repeat(64) })).json, null);
  await request('extra/reset-confirm', {
    data: { email: 'old@example.test', code: '123456', password: 'Mat khau moi' },
    status: 400
  });
  await request('login', { data: { email: testAccounts.admin.email, password: 'Admin@12345' }, status: 401 });
  const admin = (await request('login', { data: testAccounts.admin })).cookie;
  const customer = (await request('login', { data: { email: 'old@example.test', password: userPassword } }))
    .cookie;
  const created = await request('admin/products', {
    cookie: admin,
    data: {
      name: 'Máy mới',
      brand: 'PhoneHub',
      description: 'Sản phẩm mới',
      active: true
    }
  });
  assert.ok(created.json.id > 42);

  const order = {
    name: 'Khách cũ',
    phone: '0912345678',
    address: '123 Lạch Tray, Hải Phòng',
    payment: 'COD',
    items: [{ id: 52, qty: 1 }]
  };
  const checkout = () =>
    fetch(server.base + 'orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: customer },
      body: JSON.stringify(order)
    });
  const orderResults = await Promise.all([checkout(), checkout()]);
  assert.deepEqual(orderResults.map((response) => response.status).sort(), [200, 400]);
  await Promise.all(orderResults.map((response) => response.text()));

  const info = (await request('contact/info')).json;
  assert.ok(info.address);
  const message = {
    name: 'Khách cũ',
    phone: '0912345678',
    email: 'old@example.test',
    topic: 'Đơn hàng',
    message: 'Tôi muốn kiểm tra đơn hàng.'
  };
  const contact = (await request('contact', { cookie: customer, data: message })).json;
  const guest = (await request('contact', { data: message })).json;
  await request('admin/contacts', { cookie: customer, status: 403 });
  assert.equal((await request('admin/contacts', { cookie: admin })).json.length, 2);
  await request('admin/contacts/' + contact.id, {
    cookie: admin,
    data: { status: 'Đã giải quyết', reply: 'Đã kiểm tra đơn.' }
  });
  await db.stop(server.child);
  const restarted = await db.start();
  request = client(restarted.base);
  assert.equal((await request('me', { cookie: customer })).json.id, 10);
  assert.equal((await request('orders', { cookie: customer })).json.length, 1);
  assert.equal((await request('contact/mine', { cookie: customer })).json[0].id, contact.id);
  assert.equal(
    (await request('contact/lookup', { data: { code: contact.code } })).json.reply,
    'Đã kiểm tra đơn.'
  );
  assert.equal((await request('contact/lookup', { data: { code: guest.code } })).json.status, 'Mới');

  const home = await fetch(restarted.origin);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /PhoneHub/);
  const photos = await fetch(restarted.origin + '/assets/illustration-sources.json').then((response) =>
    response.json()
  );
  assert.equal(Object.keys(photos).length, 30);
  const image = await fetch(restarted.origin + '/assets/illustrations/galaxy-a16-5g.webp');
  assert.match(image.headers.get('content-type'), /^image\/webp/);
  assert.ok((await image.arrayBuffer()).byteLength > 0);

  const email = 'old@example.test';
  await request('extra/reset-request', { data: { email } });
  let code;
  for (let attempt = 0; !code && attempt < 20; attempt++) {
    code = restarted.output().match(/old@example\.test: (\d{6})/)?.[1];
    if (!code) await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(code);
  const password = 'Mat khau moi 2026!';
  await request('extra/reset-confirm', { data: { email, code: '000000', password }, status: 400 });
  await request('extra/reset-confirm', { data: { email, code, password } });
  assert.equal((await request('me', { cookie: customer })).json, null);
  await request('login', { data: { email, password } });
});
