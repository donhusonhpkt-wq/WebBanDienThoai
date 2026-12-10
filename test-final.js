import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, testAccounts } from './test-support.js';
test('V4: dữ liệu mẫu, kho/IMEI, đơn hàng và hết hạn Flash Sale', async (t) => {
  const { base, output } = await startTestServer(t, { demo: true });
  async function req(url, method = 'GET', data, cookie, expected = 200) {
    let r = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {})
    });
    let j = await r.json();
    assert.equal(r.status, expected, url + ': ' + JSON.stringify(j) + '\n' + output());
    return { j, cookie: r.headers.get('set-cookie')?.split(';')[0] };
  }
  let ps = (await req('products')).j;
  assert.equal(ps.length, 30);
  assert.equal(ps.flatMap((p) => p.variants).length, 90);
  let admin = (await req('login', 'POST', { ...testAccounts.admin })).cookie;
  assert.equal((await req('orders', 'GET', null, admin)).j.length, 48);
  let imeis = (await req('extra/admin/imeis', 'GET', null, admin)).j;
  assert.equal(imeis.length, 36);
  assert.equal(new Set(imeis.map((x) => x.code)).size, 36);
  let c = (await req('login', 'POST', { ...testAccounts.customer })).cookie;
  assert.equal((await req('orders', 'GET', null, c)).j.length, 4);
  let items = [{ id: 1, qty: 1 }];
  assert.equal((await req('quote', 'POST', { items, coupon: 'FLASH3' })).j.discount, 899700);
  await req('extra/admin/banners', 'POST', { sale_end: new Date(Date.now() - 10000).toISOString() }, admin);
  await req('quote', 'POST', { items, coupon: 'FLASH3' }, null, 400);
  assert.equal((await req('quote', 'POST', { items, coupon: 'PHONE5' })).j.discount, 1499500);
  assert((await req('extra/admin/analytics', 'GET', null, admin)).j.orders.length > 20);
  for (let p of ps) for (let v of p.variants) assert(v.stock >= 0);
});
