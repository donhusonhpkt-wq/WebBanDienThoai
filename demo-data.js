// Dữ liệu giả lập, không phải thông tin sản phẩm hoặc giao dịch đã xác minh.
import { readFileSync } from 'node:fs';
const imageRefs = JSON.parse(readFileSync(new URL('./IMAGE_SOURCES.json', import.meta.url), 'utf8'));
export async function demoData({ q, one, run, hash, adminEmail, customerEmail }) {
  if (process.env.PH_DEMO === '0' || (await one("SELECT value FROM settings WHERE key='demo_v4'"))) return;
  const catalog = [
    ['iPhone 16', 'Apple', '6.1 inch OLED', 'A18', '48 MP + 12 MP', '3561 mAh', '#79aab1', 18990000, '128GB'],
    [
      'iPhone 16 Plus',
      'Apple',
      '6.7 inch OLED',
      'A18',
      '48 MP + 12 MP',
      '4674 mAh',
      '#e8a9c0',
      21990000,
      '128GB'
    ],
    [
      'iPhone 16 Pro',
      'Apple',
      '6.3 inch OLED',
      'A18 Pro',
      '48 MP + 48 MP + 12 MP',
      '3582 mAh',
      '#c4b29e',
      25990000,
      '128GB'
    ],
    [
      'iPhone 15 Plus',
      'Apple',
      '6.7 inch OLED',
      'A16 Bionic',
      '48 MP + 12 MP',
      '4383 mAh',
      '#a8c5dd',
      18990000,
      '128GB'
    ],
    [
      'iPhone 14',
      'Apple',
      '6.1 inch OLED',
      'A15 Bionic',
      '12 MP + 12 MP',
      '3279 mAh',
      '#9fa3c9',
      11990000,
      '128GB'
    ],
    [
      'Galaxy S25',
      'Samsung',
      '6.2 inch AMOLED',
      'Snapdragon 8 Elite',
      '50 MP + 12 MP + 10 MP',
      '4000 mAh',
      '#92a6c4',
      18990000,
      '256GB'
    ],
    [
      'Galaxy S25+',
      'Samsung',
      '6.7 inch AMOLED',
      'Snapdragon 8 Elite',
      '50 MP + 12 MP + 10 MP',
      '4900 mAh',
      '#9aa5be',
      22990000,
      '256GB'
    ],
    [
      'Galaxy Z Flip6',
      'Samsung',
      '6.7 inch AMOLED',
      'Snapdragon 8 Gen 3',
      '50 MP + 12 MP',
      '4000 mAh',
      '#97b3a9',
      18990000,
      '256GB'
    ],
    [
      'Galaxy A36 5G',
      'Samsung',
      '6.7 inch AMOLED',
      'Snapdragon 6 Gen 3',
      '50 MP + 8 MP + 5 MP',
      '5000 mAh',
      '#bec5cd',
      6990000,
      '128GB'
    ],
    [
      'Galaxy A16 5G',
      'Samsung',
      '6.7 inch AMOLED',
      'Dimensity 6300',
      '50 MP + 5 MP + 2 MP',
      '5000 mAh',
      '#8aa09b',
      4490000,
      '128GB'
    ],
    [
      'Xiaomi 14T',
      'Xiaomi',
      '6.67 inch AMOLED',
      'Dimensity 8300 Ultra',
      '50 MP + 50 MP + 12 MP',
      '5000 mAh',
      '#a6b6ba',
      9990000,
      '256GB'
    ],
    [
      'Xiaomi 15 Ultra',
      'Xiaomi',
      '6.73 inch AMOLED',
      'Snapdragon 8 Elite',
      '50 MP + 50 MP + 50 MP + 200 MP',
      '5410 mAh',
      '#b7b9bc',
      29990000,
      '512GB'
    ],
    [
      'Redmi Note 14',
      'Xiaomi',
      '6.67 inch AMOLED',
      'Helio G99 Ultra',
      '108 MP + 2 MP + 2 MP',
      '5500 mAh',
      '#8bb4ae',
      4490000,
      '128GB'
    ],
    [
      'Redmi Note 14 Pro+ 5G',
      'Xiaomi',
      '6.67 inch AMOLED',
      'Snapdragon 7s Gen 3',
      '200 MP + 8 MP + 2 MP',
      '5110 mAh',
      '#a9a3c8',
      9990000,
      '256GB'
    ],
    [
      'OPPO Reno13 F',
      'OPPO',
      '6.67 inch AMOLED',
      'Snapdragon 6 Gen 1',
      '50 MP + 8 MP + 2 MP',
      '5800 mAh',
      '#b5a2cc',
      7990000,
      '256GB'
    ],
    [
      'OPPO A5 Pro',
      'OPPO',
      '6.67 inch LCD',
      'Snapdragon 6s 4G Gen 1',
      '50 MP + 2 MP',
      '5800 mAh',
      '#9ea9a0',
      5290000,
      '128GB'
    ],
    [
      'vivo V40 5G',
      'vivo',
      '6.78 inch AMOLED',
      'Snapdragon 7 Gen 3',
      '50 MP + 50 MP',
      '5500 mAh',
      '#9ea5cf',
      9990000,
      '256GB'
    ],
    [
      'vivo Y29',
      'vivo',
      '6.68 inch LCD',
      'Snapdragon 685',
      '50 MP + 2 MP',
      '6500 mAh',
      '#c1a78e',
      4990000,
      '128GB'
    ],
    [
      'realme 14 Pro 5G',
      'realme',
      '6.77 inch AMOLED',
      'Dimensity 7300 Energy',
      '50 MP + 2 MP',
      '6000 mAh',
      '#d0c5a9',
      8990000,
      '256GB'
    ],
    [
      'realme C75',
      'realme',
      '6.72 inch LCD',
      'Helio G92 Max',
      '50 MP',
      '6000 mAh',
      '#b5ad80',
      3990000,
      '128GB'
    ]
  ];
  for (const [name, brand, screen, chip, camera, battery, color, price, storage] of catalog) {
    if (await one('SELECT id FROM products WHERE name=$1', name)) continue;
    let id = (
      await one(
        'INSERT INTO products(name,brand,description,screen,chip,camera,battery,color,tag) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
        name,
        brand,
        `${name} thuộc danh mục điện thoại ${brand}, phù hợp để tham khảo lựa chọn theo màn hình, hiệu năng, camera và ngân sách. Thông số và giá cần đối chiếu theo phiên bản thực tế.`,
        screen,
        chip,
        camera,
        battery,
        color,
        price > 20000000 ? 'Cao cấp' : price < 6000000 ? 'Giá tốt' : 'Nổi bật'
      )
    ).id;
    for (let i = 0; i < 3; i++) {
      let amount = price + (i === 2 ? 1500000 : 0);
      await run(
        'INSERT INTO variants(product_id,storage,color,price,old_price,stock,cost) VALUES($1,$2,$3,$4,$5,$6,$7)',
        id,
        i === 2 ? (storage === '128GB' ? '256GB' : storage === '256GB' ? '512GB' : '1TB') : storage,
        i === 1 ? 'Đen' : imageRefs[name]?.color || 'Màu chủ đạo',
        amount,
        amount + 1000000 + (id % 4) * 500000,
        5 + ((id * 7 + i * 11) % 23),
        Math.floor(amount * 0.78)
      );
    }
  }
  const demoUsers = [];
  for (let i = 1; i <= 8; i++) {
    let email = `customer${i}@example.test`;
    await run(
      'INSERT INTO users(name,email,password) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      `Khách hàng mẫu ${i}`,
      email,
      hash()
    );
    demoUsers.push((await one('SELECT id FROM users WHERE email=$1', email)).id);
  }
  const suppliers = ['Phân phối mẫu Bắc', 'Phân phối mẫu Nam', 'Kho thiết bị mẫu'];
  for (let i = 0; i < suppliers.length; i++)
    await run(
      'INSERT INTO suppliers(name,phone,email) VALUES($1,$2,$3)',
      suppliers[i],
      `090000001${i}`,
      `supplier${i + 1}@example.test`
    );
  const variants = await q(
    'SELECT v.*,p.name FROM variants v JOIN products p ON p.id=v.product_id ORDER BY v.id'
  );
  for (let i = 0; i < 12; i++) {
    let v = variants[(i * 7) % variants.length],
      qty = 3,
      cost = v.cost,
      rid = (
        await one(
          'INSERT INTO receipts(supplier_id,variant_id,qty,cost,created) VALUES($1,$2,$3,$4,$5) RETURNING id',
          2 + (i % 3),
          v.id,
          qty,
          cost,
          new Date(Date.now() - (30 - i) * 86400000).toISOString().slice(0, 19).replace('T', ' ')
        )
      ).id;
    for (let j = 0; j < qty; j++)
      await run(
        'INSERT INTO imeis(code,variant_id,receipt_id) VALUES($1,$2,$3)',
        `9900000000${String(i * 3 + j + 1).padStart(5, '0')}`,
        v.id,
        rid
      );
    await run('UPDATE variants SET stock=stock+$1 WHERE id=$2', qty, v.id);
    await run(
      'INSERT INTO stock_log(variant_id,delta,reason) VALUES($1,$2,$3)',
      v.id,
      qty,
      `Nhập mẫu PN${rid}`
    );
  }
  const stages = ['Chờ xác nhận', 'Đã xác nhận', 'Đang giao', 'Hoàn thành'];
  for (let i = 0; i < 48; i++) {
    let u =
        i % 12 === 0
          ? (await one('SELECT id FROM users WHERE email=$1', customerEmail)).id
          : demoUsers[i % 8],
      v = variants[(i * 13) % variants.length],
      status =
        i % 11 === 0
          ? 'Đã hủy'
          : i % 7 === 0
            ? 'Đang giao'
            : i % 13 === 0
              ? 'Chờ xác nhận'
              : i % 9 === 0
                ? 'Đã xác nhận'
                : 'Hoàn thành',
      created = new Date(Date.now() - ((47 - i) * 0.58 + 1) * 86400000)
        .toISOString()
        .slice(0, 19)
        .replace('T', ' '),
      discount = i % 3 === 0 ? Math.floor(v.price * 0.05) : 0,
      shipping = v.price >= 5000000 ? 0 : 30000,
      order = (
        await one(
          'INSERT INTO orders(user_id,name,phone,address,payment,status,subtotal,discount,shipping,total,created) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id',
          u,
          i % 12 === 0 ? 'Khách hàng demo' : `Khách hàng mẫu ${(i % 8) + 1}`,
          '0900000000',
          'Địa chỉ giả lập, Hải Phòng',
          'COD',
          status,
          v.price,
          discount,
          shipping,
          v.price - discount + shipping,
          created
        )
      ).id;
    await run(
      'INSERT INTO order_items(order_id,variant_id,product_name,variant_name,price,qty,cost) VALUES($1,$2,$3,$4,$5,$6,$7)',
      order,
      v.id,
      v.name,
      v.storage + ' · ' + v.color,
      v.price,
      1,
      v.cost
    );
    for (let st of status === 'Đã hủy'
      ? ['Chờ xác nhận', 'Đã hủy']
      : stages.slice(0, stages.indexOf(status) + 1))
      await run('INSERT INTO order_history(order_id,status,created) VALUES($1,$2,$3)', order, st, created);
    if (status !== 'Đã hủy') {
      await run('UPDATE variants SET stock=stock-1 WHERE id=$1', v.id);
      await run(
        'INSERT INTO stock_log(variant_id,delta,reason,created) VALUES($1,$2,$3,$4)',
        v.id,
        -1,
        `Đơn mẫu PH${order}`,
        created
      );
      let imei = await one(
        'SELECT code FROM imeis WHERE variant_id=$1 AND order_id IS NULL ORDER BY code LIMIT 1',
        v.id
      );
      if (imei) await run('UPDATE imeis SET order_id=$1 WHERE code=$2', order, imei.code);
    }
    if (['Đang giao', 'Hoàn thành'].includes(status))
      await run(
        'INSERT INTO shipments VALUES($1,$2,$3,$4)',
        order,
        'Vận chuyển mô phỏng',
        `DEMO-${String(order).padStart(5, '0')}`,
        'Dữ liệu phục vụ trình diễn'
      );
    if (status === 'Hoàn thành')
      await run(
        'INSERT INTO reviews(user_id,product_id,rating,comment,created) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        u,
        v.product_id,
        4 + (i % 2),
        'Đánh giá minh họa của khách hàng mẫu.',
        created
      );
  }
  const user = (await one('SELECT id FROM users WHERE email=$1', customerEmail)).id;
  await run(
    'INSERT INTO addresses(user_id,name,phone,city,address) VALUES($1,$2,$3,$4,$5)',
    user,
    'Khách hàng demo',
    '0900000000',
    'Hải Phòng',
    'Địa chỉ minh họa'
  );
  await run(
    'INSERT INTO tradeins(user_id,model,condition,estimate,status) VALUES($1,$2,$3,$4,$5)',
    user,
    'iPhone 12',
    'Tốt',
    3500000,
    'Đã báo giá'
  );
  for (let [code, percent, min] of [
    ['WELCOME3', 3, 2000000],
    ['VIP8', 8, 20000000],
    ['FLASH3', 3, 5000000]
  ])
    await run('INSERT INTO coupons VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING', code, percent, min);
  for (let [title, subtitle, id] of [
    ['Galaxy · Bứt phá công nghệ', 'Khám phá dòng Galaxy với ưu đãi thành viên', 2],
    ['Xiaomi · Hiệu năng ấn tượng', 'Chọn điện thoại phù hợp ngân sách', 3]
  ])
    await run('INSERT INTO banners(title,subtitle,product_id) VALUES($1,$2,$3)', title, subtitle, id);
  const completed = await q("SELECT id,user_id FROM orders WHERE status='Hoàn thành' ORDER BY id LIMIT 3");
  for (let i = 0; i < completed.length; i++) {
    let o = completed[i],
      kind = i === 2 ? 'Đổi trả' : 'Bảo hành',
      status = i === 0 ? 'Đang xử lý' : 'Mới',
      tid = (
        await one(
          'INSERT INTO tickets(user_id,order_id,kind,subject,message,status,reply) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',
          o.user_id,
          o.id,
          kind,
          kind + ' minh họa',
          'Yêu cầu mẫu để trình diễn quy trình hỗ trợ.',
          status,
          i === 0 ? 'Đã tiếp nhận và kiểm tra thiết bị.' : ''
        )
      ).id;
    if (i === 0)
      await run(
        'INSERT INTO warranties(ticket_id,imei,diagnosis,status) VALUES($1,$2,$3,$4)',
        tid,
        '',
        'Đang kiểm tra tình trạng máy',
        'Kiểm tra'
      );
  }
  let admin = (await one('SELECT id FROM users WHERE email=$1', adminEmail)).id;
  await run(
    'INSERT INTO audit(user_id,action) VALUES($1,$2)',
    admin,
    'Khởi tạo dữ liệu minh họa phiên bản 4'
  );
  await run('INSERT INTO settings VALUES($1,$2)', 'demo_v4', '1');
}
