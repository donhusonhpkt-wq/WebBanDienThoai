import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { testDatabase } from './test-support.js';

function advice(base, message, context = {}) {
  return fetch(base + 'advisor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, ...context })
  });
}

test('Chatbot dùng danh mục, giá và tồn kho thực, hỗ trợ ngữ cảnh và giới hạn đồng thời', async t => {
  const database = await testDatabase(t, { demo: true });
  await database.setup('init');
  const { base } = await database.start();
  assert.deepEqual(await fetch(base + 'advisor/status').then(r => r.json()), { mode: 'catalog' });
  const catalog = await fetch(base + 'products').then(r => r.json());
  let response = await advice(base, 'Tư vấn chơi game từ 5 đến 8 triệu');
  assert.equal(response.status, 200);
  const budget = await response.json();
  assert.equal(budget.mode, 'catalog');
  assert.ok(budget.products.length);
  for (const product of budget.products) {
    assert.ok(product.price >= 5_000_000 && product.price <= 8_000_000);
    assert.ok(product.stock > 0);
    const variants = catalog.find(item => item.id === product.id).variants;
    assert.ok(variants.some(variant => variant.price === product.price && variant.stock === product.stock && variant.color === product.color));
  }
  const compare = await advice(base, 'So sánh iPhone 15 với Samsung A56').then(r => r.json());
  assert.deepEqual(new Set(compare.products.map(item => item.name)), new Set(['iPhone 15', 'Galaxy A56 5G']));
  const followup = await advice(base, 'Ưu tiên pin lâu', { recent: ['Dưới 8 triệu'] }).then(r => r.json());
  assert.ok(followup.products.length && followup.products.every(item => item.price <= 8_000_000));
  const policy = await advice(base, 'Có mã khuyến mãi và bảo hành hoặc trả góp không?').then(r => r.json());
  assert.match(policy.text, /PHONE5/);
  assert.match(policy.text, /mô phỏng/);
  assert.ok(policy.links.includes('support'));
  assert.equal((await advice(base, ' ')).status, 400);
  const burst = await Promise.all(Array.from({ length: 15 }, () => advice(base, 'Tư vấn học tập')));
  assert.equal(burst.filter(r => r.status === 200).length, 11);
  assert.equal(burst.filter(r => r.status === 429 && Number(r.headers.get('retry-after')) > 0).length, 4);
  await Promise.all(burst.map(r => r.text()));
});

test('Backend gửi dữ liệu công khai tới Responses API, xử lý lỗi bằng danh mục', async t => {
  const database = await testDatabase(t);
  const fixture = path.join(database.dir, 'openai-mock.mjs');
  await writeFile(fixture, `
    const fetchActual = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      if (url !== 'https://api.openai.com/v1/responses') return fetchActual(url,options);
      const body = JSON.parse(options.body);
      const input = JSON.parse(body.input);
      if (options.headers.Authorization !== 'Bearer advisor-test-key' || body.store !== false ||
        !input.products.length || input.products.some(p => 'cost' in p || 'password' in p)) {
        return Response.json({}, {status: 400});
      }
      if (input.question.includes('gián đoạn')) return Response.json({}, {status: 503});
      return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'Tư vấn AI kiểm thử.'}]}]});
    };
  `);
  await database.setup('init');
  const { base } = await database.start({
    OPENAI_API_KEY: 'advisor-test-key',
    NODE_OPTIONS: '--import=' + pathToFileURL(fixture).href
  });
  const answer = await advice(base, 'Tư vấn điện thoại dưới 20 triệu').then(r => r.json());
  assert.equal(answer.mode, 'ai');
  assert.equal(answer.text, 'Tư vấn AI kiểm thử.');
  assert.ok(answer.products.every(p => p.price <= 20_000_000));
  const fallback = await advice(base, 'Tư vấn điện thoại nếu AI gián đoạn').then(r => r.json());
  assert.equal(fallback.mode, 'catalog');
  assert.equal(fallback.fallback, true);
  assert.ok(fallback.products.length);
});
