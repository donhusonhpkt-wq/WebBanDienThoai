import { demoData } from './demo-data.js';
import { hashPassword, accountConfig } from './passwords.js';
import { one, run, q } from './db.js';

export async function seedDatabase(accounts = accountConfig()) {
  for (const account of accounts) {
    await run(
      'INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING',
      account.name,
      account.email,
      account.hash,
      account.role
    );
  }
  if (!(await one('SELECT id FROM products LIMIT 1'))) {
    const data = [
      [
        'iPhone 16 Pro Max',
        'Apple',
        '6.9 inch OLED',
        'A18 Pro',
        '48 MP + 48 MP + 12 MP',
        '4685 mAh',
        '#b3a38c',
        'Bán chạy',
        29990000,
        34990000,
        '256GB',
        'Titan tự nhiên'
      ],
      [
        'Galaxy S25 Ultra',
        'Samsung',
        '6.9 inch AMOLED',
        'Snapdragon 8 Elite',
        '200 MP + 50 MP + 50 MP + 10 MP',
        '5000 mAh',
        '#8292a3',
        'Giảm sốc',
        26990000,
        33990000,
        '256GB',
        'Titan xanh'
      ],
      [
        'Xiaomi 15',
        'Xiaomi',
        '6.36 inch AMOLED',
        'Snapdragon 8 Elite',
        '50 MP + 50 MP + 50 MP',
        '5240 mAh',
        '#90a88e',
        'Mới',
        17990000,
        19990000,
        '256GB',
        'Xanh'
      ],
      [
        'OPPO Find X8',
        'OPPO',
        '6.59 inch AMOLED',
        'Dimensity 9400',
        '50 MP + 50 MP + 50 MP',
        '5630 mAh',
        '#d0a4b0',
        'Ưu đãi',
        18990000,
        22990000,
        '256GB',
        'Hồng'
      ],
      [
        'iPhone 15',
        'Apple',
        '6.1 inch OLED',
        'A16 Bionic',
        '48 MP + 12 MP',
        '3349 mAh',
        '#93b9ac',
        'Bán chạy',
        15990000,
        19990000,
        '128GB',
        'Xanh'
      ],
      [
        'Galaxy A56 5G',
        'Samsung',
        '6.7 inch AMOLED',
        'Exynos 1580',
        '50 MP + 12 MP + 5 MP',
        '5000 mAh',
        '#a9abc9',
        'Giá tốt',
        8490000,
        9990000,
        '128GB',
        'Hồng'
      ],
      [
        'Redmi Note 14 Pro',
        'Xiaomi',
        '6.67 inch AMOLED',
        'Helio G100 Ultra',
        '200 MP + 8 MP + 2 MP',
        '5500 mAh',
        '#9a9bbd',
        'Giá tốt',
        6490000,
        7990000,
        '256GB',
        'Tím'
      ],
      [
        'OPPO Reno13 5G',
        'OPPO',
        '6.59 inch AMOLED',
        'Dimensity 8350',
        '50 MP + 8 MP',
        '5600 mAh',
        '#88a6cf',
        'Mới',
        11990000,
        13990000,
        '256GB',
        'Xanh'
      ],
      [
        'vivo V50 5G',
        'vivo',
        '6.77 inch AMOLED',
        'Snapdragon 7 Gen 3',
        '50 MP + 50 MP',
        '6000 mAh',
        '#b3898b',
        'Ưu đãi',
        10990000,
        12990000,
        '256GB',
        'Đỏ'
      ],
      [
        'realme 14 5G',
        'realme',
        '6.67 inch AMOLED',
        'Snapdragon 6 Gen 4',
        '50 MP',
        '6000 mAh',
        '#939ba1',
        'Giá tốt',
        7990000,
        8990000,
        '256GB',
        'Bạc'
      ]
    ];
    for (const [
      name,
      brand,
      screen,
      chip,
      camera,
      battery,
      color,
      tag,
      price,
      old,
      storage,
      finish
    ] of data) {
      let id = (
        await one(
          'INSERT INTO products(name,brand,description,screen,chip,camera,battery,color,tag) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
          name,
          brand,
          `${name} mang đến trải nghiệm giải trí, chụp ảnh và làm việc trên thiết bị di động. Khám phá các phiên bản bộ nhớ và màu sắc phù hợp với nhu cầu sử dụng.`,
          screen,
          chip,
          camera,
          battery,
          color,
          tag
        )
      ).id;
      await run(
        'INSERT INTO variants(product_id,storage,color,price,old_price,stock) VALUES($1,$2,$3,$4,$5,$6)',
        id,
        storage,
        finish,
        price,
        old,
        20
      );
      await run(
        'INSERT INTO variants(product_id,storage,color,price,old_price,stock) VALUES($1,$2,$3,$4,$5,$6)',
        id,
        storage,
        'Đen',
        price,
        old,
        12
      );
      await run(
        'INSERT INTO variants(product_id,storage,color,price,old_price,stock) VALUES($1,$2,$3,$4,$5,$6)',
        id,
        storage === '128GB' ? '256GB' : '512GB',
        finish,
        price + 2000000,
        old + 2000000,
        8
      );
    }
  }
  await run('INSERT INTO coupons VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', 'PHONE5', 5, 5000000, 1);
  if (!(await one("SELECT value FROM settings WHERE key='initialized'"))) {
    await run('UPDATE variants SET cost=floor(price*0.78)');
    await run(
      "INSERT INTO settings VALUES('initialized','1'),('sale_end',$1)",
      String(Date.now() + 7 * 86400000)
    );
    await run(
      'INSERT INTO banners(title,subtitle,product_id) VALUES($1,$2,$3)',
      'Flagship trong tầm tay',
      'Khám phá công nghệ mới · Ưu đãi đặc biệt',
      1
    );
    await run(
      'INSERT INTO suppliers(name,phone,email) VALUES($1,$2,$3)',
      'Nhà cung cấp mẫu',
      '0900000000',
      'supplier@example.test'
    );
  }
  await demoData({
    q, one, run, hash: hashPassword,
    adminEmail: accounts.find(account => account.role === 'admin').email,
    customerEmail: accounts.find(account => account.role === 'customer').email
  });
}
