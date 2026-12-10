import express from 'express';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isDemoDatabase, q, one, run, standaloneDemo, tx, withDatabaseMode } from './db.js';
import { hashPassword as hash, matchesPassword as match, validEmail } from './passwords.js';
import { advanced } from './advanced.js';
import { advisorMode, answerAdvisor } from './advisor.js';
import {
  isDemoEmail, mainDemoAccounts, requireDatabaseMode, showDemoAccounts, verifiedDemoCredentials
} from './public-demo.js';

const app = express();
app.disable('x-powered-by');
const { VERCEL, NODE_ENV } = process.env;
const secureCookies = VERCEL === '1' || NODE_ENV === 'production';

function err(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

function cookieName(demo = isDemoDatabase()) {
  return demo && !standaloneDemo ? 'ph_demo' : 'ph';
}

function sessionCookie(req, token, maxAge, demo) {
  return `${cookieName(demo)}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secureCookies || req.socket?.encrypted ? '; Secure' : ''}`;
}

function sessionToken(req) {
  const pattern = new RegExp('(?:^|;\\s*)' + cookieName() + '=([a-f0-9]{64})(?:;|$)');
  return (req.headers.cookie || '').match(pattern)?.[1];
}

function auth(req) {
  const token = sessionToken(req);
  return token
    ? one(
        'SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE token=$1 AND expires>$2',
        token,
        Date.now()
      )
    : null;
}

async function need(req, admin = false) {
  const user = await auth(req);
  if (!user) err('Vui lòng đăng nhập', 401);
  if (admin && user.role !== 'admin') err('Không có quyền', 403);
  return user;
}

async function login(req, res, id) {
  const token = randomBytes(32).toString('hex');
  await run('INSERT INTO sessions VALUES($1,$2,$3)', token, id, Date.now() + 7 * 86400000);
  res.setHeader('Set-Cookie', sessionCookie(req, token, 604800));
  if (mainDemoAccounts && !standaloneDemo) res.append('Set-Cookie', sessionCookie(req, '', 0, !isDemoDatabase()));
}

async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 1_000_000) err('Dữ liệu quá lớn', 413);
    chunks.push(chunk);
  }
  let parsed;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    err('JSON không hợp lệ');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) err('JSON không hợp lệ');
  return parsed;
}

const money = (value) => Number.isSafeInteger(value) && value >= 0;
const extra = advanced({ q, one, run, need, err });

async function products(admin = false) {
  const catalog = await q('SELECT * FROM products ' + (admin ? '' : 'WHERE active=1 ') + 'ORDER BY id');
  const variants = await q('SELECT * FROM variants ORDER BY id');
  const reviews = await q(
    'SELECT r.product_id,r.rating,r.comment,r.created,u.name FROM reviews r JOIN users u ON r.user_id=u.id ORDER BY r.id'
  );
  return catalog.map((product) => ({
    ...product,
    variants: variants
      .filter((variant) => variant.product_id === product.id)
      .map(({ cost, ...variant }) => (admin ? { ...variant, cost } : variant)),
    reviews: reviews
      .filter((review) => review.product_id === product.id)
      .map(({ product_id, ...review }) => review)
  }));
}

async function orders(user) {
  const limits = user.role === 'admin' ? await requireDatabaseMode() : null;
  const filter = limits ? ' WHERE o.id<=$1' : user.role === 'admin' ? '' : ' WHERE o.user_id=$1';
  const params = filter ? [limits ? limits.lastOrderId : user.id] : [];
  const rows = await q('SELECT o.* FROM orders o' + filter + ' ORDER BY o.id DESC', ...params);
  const items = await q(
    'SELECT i.* FROM order_items i JOIN orders o ON o.id=i.order_id' + filter + ' ORDER BY i.variant_id',
    ...params
  );
  const history = await q(
    'SELECT h.order_id,h.status,h.created FROM order_history h JOIN orders o ON o.id=h.order_id' +
      filter +
      ' ORDER BY h.id',
    ...params
  );
  return rows.map((order) => ({
    ...order,
    items: items
      .filter((item) => item.order_id === order.id)
      .map(({ cost, ...item }) => (user.role === 'admin' ? { ...item, cost } : item)),
    history: history.filter((event) => event.order_id === order.id).map(({ order_id, ...event }) => event)
  }));
}

async function quote(b) {
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 100)
    err('Giỏ hàng trống hoặc không hợp lệ');
  const seen = new Set();
  for (const i of b.items) {
    if (!Number.isInteger(i?.id) || !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 20 || seen.has(i.id))
      err('Số lượng không hợp lệ');
    seen.add(i.id);
  }
  const variants = await q(
    'SELECT v.*,p.name,p.active FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=ANY($1::int[])',
    [...seen]
  );
  const byId = new Map(variants.map((variant) => [variant.id, variant]));
  const items = b.items.map((i) => {
    const v = byId.get(i.id);
    if (!v || !v.active || v.stock < i.qty) err('Sản phẩm không đủ hàng');
    return { ...v, qty: i.qty };
  });
  let subtotal = items.reduce((s, i) => s + i.price * i.qty, 0),
    discount = 0;
  if (b.coupon) {
    if (
      String(b.coupon).toUpperCase() === 'FLASH3' &&
      Date.now() >= Number((await one("SELECT value FROM settings WHERE key='sale_end'")).value)
    )
      err('Flash Sale đã kết thúc');
    let c = await one('SELECT * FROM coupons WHERE code=$1 AND active=1', String(b.coupon).toUpperCase());
    if (!c || subtotal < c.min_total) err('Mã giảm giá không hợp lệ hoặc chưa đủ giá trị đơn');
    discount = Math.floor((subtotal * c.percent) / 100);
  }
  let shipping = subtotal >= 5000000 ? 0 : 30000;
  return { items, subtotal, discount, shipping, total: subtotal - discount + shipping };
}
const api = async (req, res, p, b) => {
  let m = req.method;
  if (p === '/api/advisor/status' && m === 'GET') return advisorMode();
  if (p === '/api/advisor' && m === 'POST') return answerAdvisor(req, res, b);
  if (p === '/api/demo/accounts' && m === 'GET') {
    if (!showDemoAccounts) err('Không tìm thấy API', 404);
    try {
      return await verifiedDemoCredentials();
    } catch {
      err('Tài khoản trải nghiệm đang được cấu hình.', 503);
    }
  }
  if (p === '/api/contact/info' && m === 'GET')
    return {
      address: process.env.PH_CONTACT_ADDRESS || 'Khu vực Lạch Tray, Hải Phòng, Việt Nam',
      phone: process.env.PH_CONTACT_PHONE || '0000 000 000',
      email: process.env.PH_CONTACT_EMAIL || 'support@phonehub.example',
      hours: process.env.PH_CONTACT_HOURS || '08:00 – 21:00, Thứ 2 – Chủ nhật',
      mapQuery: process.env.PH_CONTACT_MAP || 'Lạch Tray, Hải Phòng, Việt Nam',
      sample: process.env.PH_CONTACT_VERIFIED !== '1'
    };
  if (p === '/api/contact' && m === 'POST') {
    const u = await auth(req),
      name = String(b.name || '').trim(),
      email = String(b.email || '')
        .trim()
        .toLowerCase(),
      phone = String(b.phone || '').trim(),
      topic = String(b.topic || ''),
      message = String(b.message || '').trim();
    if (
      name.length < 2 ||
      name.length > 100 ||
      email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\+?[0-9 ()-]{8,20}$/.test(phone) ||
      phone.replace(/\D/g, '').length < 8 ||
      !['Tư vấn sản phẩm', 'Đơn hàng', 'Bảo hành & đổi trả', 'Góp ý', 'Khác'].includes(topic) ||
      message.length < 10 ||
      message.length > 2000
    )
      err('Vui lòng kiểm tra thông tin liên hệ và nội dung (10–2000 ký tự).');
    const token = randomBytes(16).toString('hex');
    const id = (
      await one(
        'INSERT INTO contacts(user_id,lookup_token,name,email,phone,topic,message) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',
        u?.id ?? null,
        token,
        name,
        email,
        phone,
        topic,
        message
      )
    ).id;
    return { id, code: token };
  }
  if (p === '/api/contact/mine' && m === 'GET') {
    const u = await need(req);
    return await q(
      'SELECT id,topic,message,status,reply,created,updated FROM contacts WHERE user_id=$1 ORDER BY id DESC',
      u.id
    );
  }
  if (p === '/api/contact/lookup' && m === 'POST') {
    const code = String(b.code || '')
      .trim()
      .toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(code)) err('Mã tra cứu không hợp lệ');
    const row = await one(
      'SELECT id,topic,message,status,reply,created,updated FROM contacts WHERE lookup_token=$1',
      code
    );
    if (!row) err('Không tìm thấy yêu cầu', 404);
    return row;
  }
  if (p === '/api/admin/contacts' && m === 'GET') {
    await need(req, true);
    return await q(
      'SELECT id,name,email,phone,topic,message,status,reply,created,updated FROM contacts ORDER BY id DESC'
    );
  }
  if (/^\/api\/admin\/contacts\/\d+$/.test(p) && m === 'POST') {
    await need(req, true);
    const id = Number(p.split('/').at(-1)),
      status = String(b.status || ''),
      reply = String(b.reply || '').trim();
    if (!(await one('SELECT id FROM contacts WHERE id=$1', id))) err('Không tìm thấy yêu cầu', 404);
    if (
      !['Mới', 'Đang xử lý', 'Đã giải quyết'].includes(status) ||
      reply.length > 2000 ||
      (status === 'Đã giải quyết' && !reply)
    )
      err('Kiểm tra trạng thái và nội dung phản hồi');
    await run('UPDATE contacts SET status=$1,reply=$2,updated=DEFAULT WHERE id=$3', status, reply, id);
    return { ok: true };
  }
  if (p.startsWith('/api/extra/')) {
    let x = await extra(req, p, b, m);
    if (x === undefined) err('Không tìm thấy API', 404);
    return x;
  }
  if (p === '/api/profile' && m === 'POST') {
    let u = await need(req),
      name = String(b.name || '').trim();
    if (isDemoDatabase() && isDemoEmail(u.email)) err('Thông tin tài khoản trải nghiệm được giữ cố định.', 403);
    if (!name || name.length > 100) err('Họ tên không hợp lệ');
    await run('UPDATE users SET name=$1 WHERE id=$2', name, u.id);
    return { ok: true };
  }
  if (p === '/api/password' && m === 'POST') {
    const u = await need(req);
    if (isDemoDatabase() && isDemoEmail(u.email)) err('Mật khẩu tài khoản trải nghiệm được giữ cố định.', 403);
    const row = await one('SELECT password FROM users WHERE id=$1', u.id);
    if (typeof b.current !== 'string' || !match(b.current, row.password)) err('Mật khẩu hiện tại không đúng');
    if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 128)
      err('Mật khẩu mới từ 8–128 ký tự');
    await run('UPDATE users SET password=$1 WHERE id=$2', hash(b.password), u.id);
    return { ok: true };
  }
  if (p === '/api/tickets' && m === 'GET') {
    let u = await need(req);
    if (isDemoDatabase() && u.role === 'admin') err('Hộp thư hỗ trợ được ẩn trong bản trải nghiệm.', 403);
    return await q(
      'SELECT t.*,u.name FROM tickets t JOIN users u ON u.id=t.user_id ' +
        (u.role === 'admin' ? '' : 'WHERE t.user_id=$1 ') +
        'ORDER BY t.id DESC',
      ...(u.role === 'admin' ? [] : [u.id])
    );
  }
  if (p === '/api/tickets' && m === 'POST') {
    let u = await need(req),
      kind = String(b.kind || ''),
      subject = String(b.subject || '').trim(),
      message = String(b.message || '').trim(),
      id = Number(b.order_id) || null;
    if (
      !['Tư vấn', 'Đơn hàng', 'Bảo hành', 'Đổi trả'].includes(kind) ||
      !subject ||
      subject.length > 120 ||
      message.length < 5 ||
      message.length > 2000
    )
      err('Kiểm tra nội dung yêu cầu');
    let o = id ? await one('SELECT * FROM orders WHERE id=$1 AND user_id=$2', id, u.id) : null;
    if (id && !o) err('Đơn hàng không hợp lệ');
    if (['Bảo hành', 'Đổi trả'].includes(kind) && o?.status !== 'Hoàn thành')
      err('Chọn đơn hàng đã hoàn thành');
    return {
      id: (
        await one(
          'INSERT INTO tickets(user_id,order_id,kind,subject,message) VALUES($1,$2,$3,$4,$5) RETURNING id',
          u.id,
          id,
          kind,
          subject,
          message
        )
      ).id
    };
  }
  if (/^\/api\/tickets\/\d+$/.test(p) && m === 'POST') {
    await need(req, true);
    let id = Number(p.split('/').at(-1)),
      reply = String(b.reply || '').trim();
    if (
      !['Mới', 'Đang xử lý', 'Đã giải quyết'].includes(b.status) ||
      !reply ||
      reply.length > 2000 ||
      !(await one('SELECT id FROM tickets WHERE id=$1', id))
    )
      err('Kiểm tra phản hồi');
    await run('UPDATE tickets SET status=$1,reply=$2 WHERE id=$3', b.status, reply, id);
    return { ok: true };
  }
  if (p === '/api/products' && m === 'GET') return products();
  if (p === '/api/me' && m === 'GET') return await auth(req);
  if (p === '/api/register' && m === 'POST') {
    let { name, email, password } = b;
    email = String(email || '')
      .trim()
      .toLowerCase();
    if (
      !String(name || '').trim() ||
      String(name).trim().length > 100 ||
      !validEmail(email) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    )
      err('Nhập họ tên, email và mật khẩu từ 8–128 ký tự');
    if (mainDemoAccounts && isDemoEmail(email)) err('Email này dành riêng cho tài khoản trải nghiệm.');
    if (await one('SELECT id FROM users WHERE email=$1', email)) err('Email đã tồn tại');
    let id = (
      await one(
        'INSERT INTO users(name,email,password) VALUES($1,$2,$3) RETURNING id',
        String(name).trim(),
        email,
        hash(password)
      )
    ).id;
    await login(req, res, id);
    return { ok: true, demo: isDemoDatabase() };
  }
  if (p === '/api/login' && m === 'POST') {
    let u = await one(
      'SELECT * FROM users WHERE email=$1',
      String(b.email || '')
        .trim()
        .toLowerCase()
    );
    if (!u || typeof b.password !== 'string' || !match(b.password, u.password))
      err('Email hoặc mật khẩu không đúng', 401);
    await login(req, res, u.id);
    return { ok: true, demo: isDemoDatabase() };
  }
  if (p === '/api/logout' && m === 'POST') {
    const t = sessionToken(req);
    if (t) await run('DELETE FROM sessions WHERE token=$1', t);
    res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    if (mainDemoAccounts && !standaloneDemo) res.append('Set-Cookie', sessionCookie(req, '', 0, !isDemoDatabase()));
    return { ok: true };
  }
  if (p === '/api/quote' && m === 'POST') {
    let x = await quote(b);
    return { ...x, items: x.items.map(({ cost, ...rest }) => rest) };
  }
  if (p === '/api/orders' && m === 'GET') return orders(await need(req));
  if (p === '/api/orders' && m === 'POST') {
    let u = await need(req);
    if (
      !String(b.name || '').trim() ||
      !/^0\d{9}$/.test(b.phone || '') ||
      String(b.address || '').trim().length < 8 ||
      !['COD', 'Chuyển khoản mô phỏng'].includes(b.payment)
    )
      err('Kiểm tra họ tên, số điện thoại và địa chỉ');
    let x = await quote(b),
      id = (
        await one(
          'INSERT INTO orders(user_id,name,phone,address,payment,subtotal,discount,shipping,total) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
          u.id,
          b.name,
          b.phone,
          b.address,
          b.payment,
          x.subtotal,
          x.discount,
          x.shipping,
          x.total
        )
      ).id;
    for (let i of x.items) {
      await run(
        'INSERT INTO order_items(order_id,variant_id,product_name,variant_name,price,qty,cost) VALUES($1,$2,$3,$4,$5,$6,$7)',
        id,
        i.id,
        i.name,
        `${i.storage} / ${i.color}`,
        i.price,
        i.qty,
        i.cost
      );
      for (let unit of await q(
        'SELECT code FROM imeis WHERE variant_id=$1 AND order_id IS NULL ORDER BY code LIMIT $2',
        i.id,
        Math.max(
          0,
          i.qty -
            (i.stock -
              (await one('SELECT count(*) n FROM imeis WHERE variant_id=$1 AND order_id IS NULL', i.id)).n)
        )
      ))
        await run('UPDATE imeis SET order_id=$1 WHERE code=$2', id, unit.code);
      await run('UPDATE variants SET stock=stock-$1 WHERE id=$2', i.qty, i.id);
      await run(
        'INSERT INTO stock_log(variant_id,delta,reason) VALUES($1,$2,$3)',
        i.id,
        -i.qty,
        `Đơn #${id}`
      );
    }
    await run('INSERT INTO order_history(order_id,status) VALUES($1,$2)', id, 'Chờ xác nhận');
    return { id, total: x.total };
  }
  if (/^\/api\/orders\/\d+\/status$/.test(p) && m === 'POST') {
    let u = await need(req),
      id = Number(p.split('/')[3]);
    let o = await one('SELECT * FROM orders WHERE id=$1', id);
    if (!o || (u.role !== 'admin' && o.user_id !== u.id)) err('Không tìm thấy đơn', 404);
    let next = {
      'Chờ xác nhận': ['Đã xác nhận', 'Đã hủy'],
      'Đã xác nhận': ['Đang giao', 'Đã hủy'],
      'Đang giao': ['Hoàn thành'],
      'Hoàn thành': [],
      'Đã hủy': []
    };
    if (
      !next[o.status].includes(b.status) ||
      (u.role !== 'admin' && (o.status !== 'Chờ xác nhận' || b.status !== 'Đã hủy'))
    )
      err('Không thể chuyển trạng thái');
    if (b.status === 'Đã hủy') await run('UPDATE imeis SET order_id=NULL WHERE order_id=$1', id);
    if (b.status === 'Đã hủy')
      for (let i of await q('SELECT * FROM order_items WHERE order_id=$1', id)) {
        await run('UPDATE variants SET stock=stock+$1 WHERE id=$2', i.qty, i.variant_id);
        await run(
          'INSERT INTO stock_log(variant_id,delta,reason) VALUES($1,$2,$3)',
          i.variant_id,
          i.qty,
          `Hủy đơn #${id}`
        );
      }
    await run('UPDATE orders SET status=$1 WHERE id=$2', b.status, id);
    await run('INSERT INTO order_history(order_id,status) VALUES($1,$2)', id, b.status);
    return { ok: true };
  }
  if (p === '/api/reviews' && m === 'POST') {
    let u = await need(req);
    if (
      !Number.isInteger(b.rating) ||
      b.rating < 1 ||
      b.rating > 5 ||
      !String(b.comment || '').trim() ||
      String(b.comment).length > 1000
    )
      err('Đánh giá không hợp lệ');
    if (
      !(await one(
        `SELECT o.id FROM orders o JOIN order_items i ON i.order_id=o.id JOIN variants v ON v.id=i.variant_id WHERE o.user_id=$1 AND o.status='Hoàn thành' AND v.product_id=$2`,
        u.id,
        b.product_id
      ))
    )
      err('Chỉ khách đã nhận sản phẩm mới được đánh giá');
    await run(
      'INSERT INTO reviews(user_id,product_id,rating,comment) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,product_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment',
      u.id,
      b.product_id,
      b.rating,
      b.comment
    );
    return { ok: true };
  }
  if (p.startsWith('/api/admin/')) {
    await need(req, true);
    if (p === '/api/admin/products' && m === 'GET') return products(true);
    if (p === '/api/admin/users' && m === 'GET') {
      if (isDemoDatabase()) {
        const { lastUserId } = await requireDatabaseMode();
        return q('SELECT id,name,email,role FROM users WHERE id<=$1 ORDER BY id', lastUserId);
      }
      return q('SELECT id,name,email,role FROM users');
    }
    if (p === '/api/admin/coupons' && m === 'GET') return await q('SELECT * FROM coupons');
    if (p === '/api/admin/stock' && m === 'GET')
      return await q(
        'SELECT l.*,p.name,v.storage,v.color FROM stock_log l JOIN variants v ON v.id=l.variant_id JOIN products p ON p.id=v.product_id ORDER BY l.id DESC'
      );
    if (p === '/api/admin/coupons' && m === 'POST') {
      if (
        !/^[A-Z0-9]{3,20}$/.test(b.code) ||
        !Number.isInteger(b.percent) ||
        b.percent < 1 ||
        b.percent > 50 ||
        !money(b.min_total)
      )
        err('Mã hoặc giá trị không hợp lệ');
      await run(
        'INSERT INTO coupons VALUES($1,$2,$3,$4) ON CONFLICT(code) DO UPDATE SET percent=excluded.percent,min_total=excluded.min_total,active=excluded.active',
        b.code,
        b.percent,
        b.min_total,
        b.active ? 1 : 0
      );
      return { ok: true };
    }
    if (p === '/api/admin/products' && m === 'POST') {
      if (
        !String(b.name || '').trim() ||
        !String(b.brand || '').trim() ||
        !String(b.description || '').trim()
      )
        err('Thiếu tên, hãng hoặc mô tả');
      let fields = ['name', 'brand', 'description', 'screen', 'chip', 'camera', 'battery', 'color', 'tag'];
      let vals = fields.map((k) => String(b[k] || ''));
      if (!/^#[0-9a-f]{6}$/i.test(vals[7])) vals[7] = '#9ba6bf';
      let id = b.id ? Number(b.id) : null;
      if (id) {
        await run(
          'UPDATE products SET ' +
            fields.map((key, index) => key + '=$' + (index + 1)).join(',') +
            ',active=$10 WHERE id=$11',
          ...vals,
          b.active ? 1 : 0,
          id
        );
      } else
        id = (
          await one(
            'INSERT INTO products(' +
              fields.join(',') +
              ',active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id',
            ...vals,
            b.active ? 1 : 0
          )
        ).id;
      return { id };
    }
    if (p === '/api/admin/variants' && m === 'POST') {
      if (
        !money(b.price) ||
        !b.price ||
        !money(b.old_price) ||
        b.old_price < b.price ||
        !money(b.stock) ||
        !b.storage ||
        !b.color
      )
        err('Kiểm tra giá, tồn kho và biến thể');
      let id = b.id,
        old = 0;
      if (id) {
        let v = await one('SELECT * FROM variants WHERE id=$1', id);
        if (!v) err('Không tìm thấy biến thể');
        old = v.stock;
        if (
          b.stock < (await one('SELECT count(*) n FROM imeis WHERE variant_id=$1 AND order_id IS NULL', id)).n
        )
          err('Tồn kho không thể thấp hơn số IMEI đang có');
        await run(
          'UPDATE variants SET storage=$1,color=$2,price=$3,old_price=$4,stock=$5 WHERE id=$6',
          b.storage,
          b.color,
          b.price,
          b.old_price,
          b.stock,
          id
        );
      } else
        id = (
          await one(
            'INSERT INTO variants(product_id,storage,color,price,old_price,stock) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',
            b.product_id,
            b.storage,
            b.color,
            b.price,
            b.old_price,
            b.stock
          )
        ).id;
      if (!b.id) await run('UPDATE variants SET cost=floor(price*0.78) WHERE id=$1', id);
      if (b.stock !== old)
        await run(
          'INSERT INTO stock_log(variant_id,delta,reason) VALUES($1,$2,$3)',
          id,
          b.stock - old,
          'Điều chỉnh quản trị'
        );
      return { id };
    }
  }
  err('Không tìm thấy API', 404);
};

async function handleApi(req, res, p, b) {
  await requireDatabaseMode().catch(() => err('Cơ sở dữ liệu của môi trường chưa sẵn sàng.', 503));
  if (isDemoDatabase()) {
    const advancedRead = ['analytics', 'banners', 'suppliers', 'receipts', 'imeis'];
    const protectedPath = p.startsWith('/api/admin/contacts') || p.startsWith('/api/extra/reset-') ||
      (p.startsWith('/api/extra/admin/') &&
        (req.method !== 'GET' || !advancedRead.some(key => p === '/api/extra/admin/' + key)));
    if (protectedPath || (req.method === 'POST' &&
        (p.startsWith('/api/admin/') || /^\/api\/(orders\/\d+\/status|tickets\/\d+)$/.test(p)))) {
      err('Thao tác này bị giới hạn trong bản trải nghiệm.', 403);
    }
  }
  const execute = async () => {
    const value = await api(req, res, p, b);
    if (
      req.method === 'POST' &&
      !p.startsWith('/api/extra/') &&
      (p.startsWith('/api/admin/') || p.includes('/status') || p.startsWith('/api/tickets/'))
    ) {
      const actor = await auth(req);
      if (actor?.role === 'admin')
        await run('INSERT INTO audit(user_id,action) VALUES($1,$2)', actor.id, p);
    }
    return value;
  };
  const usesOwnTransaction = p === '/api/extra/reset-request' || p === '/api/extra/reset-confirm' || p === '/api/advisor';
  const value =
    req.method === 'POST' && p !== '/api/quote' && p !== '/api/contact/lookup' && !usesOwnTransaction
      ? await tx(execute)
      : await execute();
  return value;
}

app.use(async (req, res, next) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (!pathname.startsWith('/api/')) return next();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const demoPrefix = '/api/demo/session';
    const demoRequest = pathname.startsWith(demoPrefix + '/');
    const p = demoRequest ? '/api' + pathname.slice(demoPrefix.length) : pathname;
    const demoListing = p === '/api/demo/accounts';
    if ((demoRequest || demoListing) && !showDemoAccounts) err('Không tìm thấy API', 404);
    const b = req.method === 'POST' ? await body(req) : {};
    const demoLogin = mainDemoAccounts && req.method === 'POST' && p === '/api/login' && isDemoEmail(b.email);
    const demo = standaloneDemo || demoRequest || demoListing || demoLogin;
    const value = await withDatabaseMode(demo, () => handleApi(req, res, p, b));
    res.json(value ?? null);
  } catch (error) {
    res.removeHeader('Set-Cookie');
    if (!error.status) console.error('PhoneHub API error', error.code ?? error.name);
    const invalid = ['22001', '22003', '22P02', '23503', '23505', '23514'].includes(error.code);
    res.status(error.status || (invalid ? 400 : 500)).json({
      error: error.status ? error.message : invalid ? 'Dữ liệu không hợp lệ' : 'Lỗi máy chủ'
    });
  }
});

app.use(
  express.static(fileURLToPath(new URL('./public/', import.meta.url)), {
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
  })
);
export default app;
