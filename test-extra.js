import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, testAccounts } from './test-support.js';
test('PhoneHub 3.0: địa chỉ, phân quyền kho, phiếu nhập/IMEI, vận chuyển, thu đổi, phân tích', async (context) => {
  const { base, output } = await startTestServer(context);
  async function req(url, method = 'GET', data, cookie, expect = 200) {
    let r = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {})
    });
    let j = await r.json();
    assert.equal(r.status, expect, url + ': ' + JSON.stringify(j) + '\n' + output());
    return { j, cookie: r.headers.get('set-cookie')?.split(';')[0] };
  }
  let login = async (email, password) => (await req('login', 'POST', { email, password })).cookie;
  let a = await login(testAccounts.admin.email, testAccounts.admin.password),
    c = await login(testAccounts.customer.email, testAccounts.customer.password),
    w = await login(testAccounts.warehouse.email, testAccounts.warehouse.password);
  await req('extra/admin/roles', 'GET', null, w, 403);
  await req('extra/admin/receipts', 'GET', null, c, 403);
  await req(
    'extra/addresses',
    'POST',
    { name: 'Demo', phone: '0912345678', city: 'Hải Phòng', address: '123 Lạch Tray' },
    c
  );
  assert.equal((await req('extra/addresses', 'GET', null, c)).j.length, 1);
  await req(
    'extra/admin/suppliers',
    'POST',
    { name: 'Test', phone: '0901234567', email: 'test@example.test' },
    w
  );
  let stock = (await req('products')).j[0].variants[0].stock;
  let receipt = {
    supplier_id: 1,
    variant_id: 1,
    qty: 2,
    cost: 10000000,
    imeis: '123456789012345 123456789012346'
  };
  await req('extra/admin/receipts', 'POST', receipt, w);
  await req('extra/admin/receipts', 'POST', receipt, w, 400);
  assert.equal((await req('products')).j[0].variants[0].stock, stock + 2);
  assert.equal((await req('extra/admin/imeis', 'GET', null, w)).j.length, 2);
  await req('extra/tradeins', 'POST', { model: 'iPhone cũ', condition: 'Tốt' }, c);
  let t = (await req('extra/tradeins', 'GET', null, c)).j[0];
  await req('extra/admin/tradeins', 'POST', { id: t.id, status: 'Đã báo giá', estimate: 4500000 }, a);
  assert.equal((await req('extra/tradeins', 'GET', null, c)).j[0].estimate, 4500000);
  let o = (
    await req(
      'orders',
      'POST',
      {
        name: 'Demo',
        phone: '0912345678',
        address: '123 Lạch Tray, Hải Phòng',
        payment: 'COD',
        items: [{ id: 1, qty: 1 }]
      },
      c
    )
  ).j;
  await req(
    'extra/admin/shipments',
    'POST',
    { order_id: o.id, carrier: 'Demo Express', tracking: 'DEMO-001', note: 'Đang chuẩn bị' },
    a
  );
  assert.equal((await req('extra/shipment', 'GET', null, c)).j[0].tracking, 'DEMO-001');
  for (let status of ['Đã xác nhận', 'Đang giao', 'Hoàn thành'])
    await req('orders/' + o.id + '/status', 'POST', { status }, a);
  assert.equal((await req('extra/admin/analytics', 'GET', null, a)).j.orders.length, 1);
  let ticket = (
    await req(
      'tickets',
      'POST',
      { kind: 'Bảo hành', order_id: o.id, subject: 'Kiểm tra', message: 'Máy cần kiểm tra' },
      c
    )
  ).j;
  await req(
    'extra/admin/warranties',
    'POST',
    { ticket_id: ticket.id, imei: '', diagnosis: 'Đã kiểm tra', status: 'Hoàn tất' },
    a
  );
  assert.equal((await req('tickets', 'GET', null, c)).j[0].status, 'Đã giải quyết');
  assert((await req('extra/admin/audit', 'GET', null, a)).j.length > 3);
});
