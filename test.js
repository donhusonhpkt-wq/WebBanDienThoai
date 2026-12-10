import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, testAccounts } from './test-support.js';
test('Luồng mua hàng, xác thực, phân quyền, tồn kho, đơn hàng, đánh giá và quản trị', async (t) => {
  const { base } = await startTestServer(t, {});
  async function request(url, method = 'GET', data, cookie) {
    let r = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {})
    });
    return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  }
  let p = (await request('products')).body;
  assert.equal(p.length, 10);
  assert.equal(p.flatMap((x) => x.variants).length, 30);
  assert.equal((await request('admin/products')).status, 401);
  let reg = await request('register', 'POST', {
    name: 'Khách thử',
    email: 'test@example.test',
    password: 'Test@12345'
  });
  assert.equal(reg.status, 200);
  let c = reg.cookie;
  assert.equal((await request('admin/products', 'GET', null, c)).status, 403);
  assert.equal(
    (
      await request('register', 'POST', {
        name: 'Khách thử',
        email: 'test@example.test',
        password: 'Test@12345'
      })
    ).status,
    400
  );
  let v = p[0].variants[0],
    data = {
      items: [{ id: v.id, qty: 1 }],
      coupon: 'PHONE5',
      name: 'Khách thử',
      phone: '0912345678',
      address: 'Đường Lạch Tray, Hải Phòng',
      payment: 'COD'
    };
  let quote = await request('quote', 'POST', data);
  assert.equal(quote.body.total, 28490500);
  assert.equal((await request('quote', 'POST', { items: [{ id: v.id, qty: 999 }] })).status, 400);
  assert.equal((await request('orders', 'POST', data)).status, 401);
  let o = await request('orders', 'POST', data, c);
  assert.equal(o.status, 200);
  let id = o.body.id;
  assert.equal((await request('products')).body[0].variants[0].stock, v.stock - 1);
  assert.equal((await request('orders/' + id + '/status', 'POST', { status: 'Hoàn thành' }, c)).status, 400);
  assert.equal((await request('orders/' + id + '/status', 'POST', { status: 'Đã hủy' }, c)).status, 200);
  assert.equal((await request('products')).body[0].variants[0].stock, v.stock);
  let o2 = await request('orders', 'POST', data, c);
  id = o2.body.id;
  let ad = await request('login', 'POST', { ...testAccounts.admin });
  assert.equal(ad.status, 200);
  let a = ad.cookie;
  assert.equal(
    (await request('reviews', 'POST', { rating: 5, product_id: p[0].id, comment: 'Rất tốt' }, c)).status,
    400
  );
  for (let status of ['Đã xác nhận', 'Đang giao', 'Hoàn thành'])
    assert.equal((await request('orders/' + id + '/status', 'POST', { status }, a)).status, 200);
  assert.equal(
    (await request('reviews', 'POST', { rating: 5, product_id: p[0].id, comment: 'Rất tốt' }, c)).status,
    200
  );
  assert.equal((await request('products')).body[0].reviews.length, 1);
  assert.equal((await request('orders', 'GET', null, c)).body.length, 2);
  assert.equal(
    (await request('admin/coupons', 'POST', { code: 'TEST10', percent: 10, min_total: 0, active: true }, a))
      .status,
    200
  );
  let newp = await request(
    'admin/products',
    'POST',
    {
      name: 'Điện thoại kiểm thử',
      brand: 'Test',
      description: 'Sản phẩm thử',
      color: '#aabbcc',
      active: true
    },
    a
  );
  assert.equal(newp.status, 200);
  let nv = await request(
    'admin/variants',
    'POST',
    {
      product_id: newp.body.id,
      storage: '128GB',
      color: 'Đen',
      price: 1000000,
      old_price: 1200000,
      stock: 5
    },
    a
  );
  assert.equal(nv.status, 200);
  assert.equal(
    (
      await request(
        'admin/variants',
        'POST',
        {
          id: nv.body.id,
          product_id: newp.body.id,
          storage: '128GB',
          color: 'Đen',
          price: 1000000,
          old_price: 1200000,
          stock: 8
        },
        a
      )
    ).status,
    200
  );
  assert((await request('admin/stock', 'GET', null, a)).body.length >= 4);
  assert.equal((await request('profile', 'POST', { name: 'Khách đã sửa' }, c)).status, 200);
  assert.equal((await request('me', 'GET', null, c)).body.name, 'Khách đã sửa');
  assert.equal((await request('password', 'POST', { current: 'sai', password: 'New@12345' }, c)).status, 400);
  assert.equal(
    (await request('password', 'POST', { current: 'Test@12345', password: 'New@12345' }, c)).status,
    200
  );
  assert.equal(
    (await request('login', 'POST', { email: 'test@example.test', password: 'New@12345' })).status,
    200
  );
  let detail = (await request('orders', 'GET', null, c)).body.find((o) => o.id === id);
  assert.equal(detail.history.length, 4);
  let ticket = await request(
    'tickets',
    'POST',
    { kind: 'Bảo hành', subject: 'Kiểm tra máy', message: 'Máy cần kiểm tra', order_id: id },
    c
  );
  assert.equal(ticket.status, 200);
  assert.equal(
    (
      await request(
        'tickets/' + ticket.body.id,
        'POST',
        { status: 'Đã giải quyết', reply: 'Đã tiếp nhận' },
        c
      )
    ).status,
    403
  );
  assert.equal(
    (
      await request(
        'tickets/' + ticket.body.id,
        'POST',
        { status: 'Đã giải quyết', reply: 'Đã tiếp nhận' },
        a
      )
    ).status,
    200
  );
  assert.equal((await request('tickets', 'GET', null, c)).body[0].reply, 'Đã tiếp nhận');
  assert.equal(
    (
      await request(
        'tickets',
        'POST',
        { kind: 'Đổi trả', subject: 'Đổi', message: 'Kiểm tra đơn', order_id: 999 },
        c
      )
    ).status,
    400
  );
  assert.equal((await request('logout', 'POST', {}, c)).status, 200);
  assert.equal((await request('me', 'GET', null, c)).body, null);
});
