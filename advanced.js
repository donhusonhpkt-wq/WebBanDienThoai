import { requestReset, confirmReset, resetDelivery } from './password-reset.js';
import { isDemoDatabase, standaloneDemo } from './db.js';
import { showDemoAccounts } from './public-demo.js';

export function advanced({ q, one, run, need, err }) {
  const str = (v, max = 200) =>
    String(v ?? '')
      .trim()
      .slice(0, max);
  const int = (v, min = 0, max = 1e9) => {
    v = Number(v);
    if (!Number.isSafeInteger(v) || v < min || v > max) err('Giá trị số không hợp lệ');
    return v;
  };
  const log = (u, a) => run('INSERT INTO audit(user_id,action) VALUES($1,$2)', u.id, a);
  const vlist = () =>
    q('SELECT v.*,p.name FROM variants v JOIN products p ON p.id=v.product_id ORDER BY v.id');
  return async function (req, p, b, m) {
    if (p === '/api/extra/store' && m === 'GET')
      return {
        banners: await q('SELECT * FROM banners WHERE active=1 ORDER BY id'),
        demo_accounts: showDemoAccounts,
        public_demo: isDemoDatabase(),
        standalone_demo: standaloneDemo,
        reset_delivery: isDemoDatabase() ? 'unavailable' : resetDelivery(),
        sale_end: Number((await one("SELECT value FROM settings WHERE key='sale_end'")).value),
        images: await q('SELECT * FROM product_images')
      };
    if (p === '/api/extra/reset-request' && m === 'POST')
      return requestReset(str(b.email).toLowerCase(), err);
    if (p === '/api/extra/reset-confirm' && m === 'POST')
      return confirmReset(str(b.email).toLowerCase(), str(b.code), b.password, err);
    if (p === '/api/extra/addresses') {
      let u = await need(req);
      if (m === 'GET') return await q('SELECT * FROM addresses WHERE user_id=$1', u.id);
      if (m === 'POST') {
        if (b.delete) {
          await run('DELETE FROM addresses WHERE id=$1 AND user_id=$2', int(b.id, 1), u.id);
          return { ok: true };
        }
        let a = [str(b.name), str(b.phone), str(b.city), str(b.address)];
        if (!a[0] || !/^0\d{9}$/.test(a[1]) || !a[2] || a[3].length < 5) err('Kiểm tra địa chỉ');
        if (b.id)
          await run(
            'UPDATE addresses SET name=$1,phone=$2,city=$3,address=$4 WHERE id=$5 AND user_id=$6',
            ...a,
            int(b.id, 1),
            u.id
          );
        else
          await run(
            'INSERT INTO addresses(user_id,name,phone,city,address) VALUES($1,$2,$3,$4,$5)',
            u.id,
            ...a
          );
        return { ok: true };
      }
    }
    if (p === '/api/extra/tradeins') {
      let u = await need(req);
      if (m === 'GET') return q('SELECT * FROM tradeins WHERE user_id=$1 ORDER BY id DESC', u.id);
      if (m !== 'POST') err('Không hỗ trợ', 405);
      let model = str(b.model),
        condition = str(b.condition);
      if (!model || !['Tốt', 'Trầy xước', 'Hư hỏng'].includes(condition)) err('Kiểm tra thông tin');
      let estimate = { Tốt: 4000000, 'Trầy xước': 2500000, 'Hư hỏng': 500000 }[condition];
      await run(
        'INSERT INTO tradeins(user_id,model,condition,estimate) VALUES($1,$2,$3,$4)',
        u.id,
        model,
        condition,
        estimate
      );
      return { ok: true };
    }
    if (p === '/api/extra/shipment' && m === 'GET') {
      let u = await need(req);
      return await q(
        'SELECT s.* FROM shipments s JOIN orders o ON o.id=s.order_id ' +
          (u.role === 'admin' ? '' : 'WHERE o.user_id=$1'),
        ...(u.role === 'admin' ? [] : [u.id])
      );
    }
    if (!p.startsWith('/api/extra/admin/')) return undefined;
    let u = await need(req),
      k = p.split('/').at(-1);
    if (u.role !== 'admin' && !(u.role === 'warehouse' && ['suppliers', 'receipts', 'imeis'].includes(k)))
      err('Không có quyền', 403);
    if (m === 'GET')
      switch (k) {
        case 'suppliers':
          return await q('SELECT * FROM suppliers');
        case 'receipts':
          return {
            rows: await q(
              'SELECT r.*,s.name supplier,p.name product FROM receipts r JOIN suppliers s ON s.id=r.supplier_id JOIN variants v ON v.id=r.variant_id JOIN products p ON p.id=v.product_id ORDER BY r.id DESC'
            ),
            suppliers: await q('SELECT * FROM suppliers'),
            variants: await vlist()
          };
        case 'imeis':
          return await q(
            'SELECT i.*,p.name FROM imeis i JOIN variants v ON v.id=i.variant_id JOIN products p ON p.id=v.product_id'
          );
        case 'banners':
          return {
            rows: await q('SELECT * FROM banners'),
            products: await q('SELECT id,name FROM products'),
            sale_end: Number((await one("SELECT value FROM settings WHERE key='sale_end'")).value),
            images: await q('SELECT * FROM product_images')
          };
        case 'tradeins':
          return await q(
            'SELECT t.*,u.name FROM tradeins t JOIN users u ON u.id=t.user_id ORDER BY t.id DESC'
          );
        case 'shipments':
          return {
            rows: await q('SELECT * FROM shipments'),
            orders: await q('SELECT id,status,name FROM orders ORDER BY id DESC')
          };
        case 'warranties':
          return {
            rows: await q('SELECT * FROM warranties'),
            tickets: await q("SELECT * FROM tickets WHERE kind IN ('Bảo hành','Đổi trả')")
          };
        case 'roles':
          return await q('SELECT id,name,email,role FROM users');
        case 'audit':
          return await q(
            'SELECT a.*,u.name FROM audit a JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 200'
          );
        case 'analytics':
          return {
            days: await q(
              "SELECT substr(created,1,10) AS day,sum(total) AS revenue,count(*) AS orders,sum(discount) AS discount FROM orders WHERE status='Hoàn thành' GROUP BY day ORDER BY day"
            ),
            items: await q(
              "SELECT i.product_name AS name,sum(i.qty) AS qty,sum(i.price*i.qty) AS sales,sum(i.cost*i.qty) AS cost FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.status='Hoàn thành' GROUP BY i.product_name ORDER BY qty DESC"
            ),
            orders: await q(
              "SELECT o.id,o.created,o.total,o.discount,o.shipping,coalesce(sum(i.cost*i.qty),0) AS cost FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.status='Hoàn thành' GROUP BY o.id"
            )
          };
      }
    if (m !== 'POST') err('Không hỗ trợ', 405);
    switch (k) {
      case 'suppliers': {
        let name = str(b.name),
          phone = str(b.phone),
          email = str(b.email);
        if (!name || !phone) err('Thiếu thông tin nhà cung cấp');
        if (b.id)
          await run(
            'UPDATE suppliers SET name=$1,phone=$2,email=$3 WHERE id=$4',
            name,
            phone,
            email,
            int(b.id, 1)
          );
        else await run('INSERT INTO suppliers(name,phone,email) VALUES($1,$2,$3)', name, phone, email);
        break;
      }
      case 'receipts': {
        let qty = int(b.qty, 1, 100),
          cost = int(b.cost, 1),
          vid = int(b.variant_id, 1),
          sid = int(b.supplier_id, 1),
          v = await one('SELECT * FROM variants WHERE id=$1', vid);
        if (!v || !(await one('SELECT id FROM suppliers WHERE id=$1', sid))) err('Dữ liệu không tồn tại');
        let codes = str(b.imeis, 2000)
          .split(/[\s,;]+/)
          .filter(Boolean);
        if (
          codes.length !== qty ||
          new Set(codes).size !== qty ||
          codes.some((c) => !/^\d{15}$/.test(c)) ||
          (await one('SELECT code FROM imeis WHERE code = ANY($1::text[])', codes))
        )
          err('Cần đúng số lượng IMEI 15 chữ số, không trùng');
        let rid = (
          await one(
            'INSERT INTO receipts(supplier_id,variant_id,qty,cost) VALUES($1,$2,$3,$4) RETURNING id',
            sid,
            vid,
            qty,
            cost
          )
        ).id;
        for (let c of codes)
          await run('INSERT INTO imeis(code,variant_id,receipt_id) VALUES($1,$2,$3)', c, vid, rid);
        await run(
          'UPDATE variants SET cost=$1,stock=stock+$2 WHERE id=$3',
          Math.round((v.cost * v.stock + cost * qty) / (v.stock + qty)),
          qty,
          vid
        );
        await run(
          'INSERT INTO stock_log(variant_id,delta,reason) VALUES($1,$2,$3)',
          vid,
          qty,
          'Phiếu nhập #' + rid
        );
        break;
      }
      case 'banners': {
        if (b.sale_end) {
          let end = new Date(b.sale_end).getTime();
          if (!Number.isFinite(end)) err('Ngày không hợp lệ');
          await run("UPDATE settings SET value=$1 WHERE key='sale_end'", String(end));
          break;
        }
        if (b.image) {
          let url = str(b.image, 1000);
          if (!/^https:\/\/[a-zA-Z0-9.-]+(?:\/[^\s<>"']*)?$/.test(url)) err('URL ảnh HTTPS không hợp lệ');
          await run(
            'INSERT INTO product_images VALUES($1,$2) ON CONFLICT DO NOTHING',
            int(b.product_id, 1),
            url
          );
          break;
        }
        let title = str(b.title),
          sub = str(b.subtitle),
          pid = int(b.product_id, 1),
          active = b.active === '1' ? 1 : 0;
        if (!title) err('Thiếu tiêu đề');
        if (b.id)
          await run(
            'UPDATE banners SET title=$1,subtitle=$2,product_id=$3,active=$4 WHERE id=$5',
            title,
            sub,
            pid,
            active,
            int(b.id, 1)
          );
        else
          await run(
            'INSERT INTO banners(title,subtitle,product_id,active) VALUES($1,$2,$3,$4)',
            title,
            sub,
            pid,
            active
          );
        break;
      }
      case 'tradeins':
        if (!['Chờ thẩm định', 'Đã báo giá', 'Chấp nhận', 'Từ chối'].includes(b.status))
          err('Trạng thái không hợp lệ');
        await run(
          'UPDATE tradeins SET status=$1,estimate=$2 WHERE id=$3',
          b.status,
          int(b.estimate),
          int(b.id, 1)
        );
        break;
      case 'shipments':
        await run(
          'INSERT INTO shipments VALUES($1,$2,$3,$4) ON CONFLICT(order_id) DO UPDATE SET carrier=excluded.carrier,tracking=excluded.tracking,note=excluded.note',
          int(b.order_id, 1),
          str(b.carrier),
          str(b.tracking),
          str(b.note)
        );
        break;
      case 'warranties': {
        let tid = int(b.ticket_id, 1),
          ticket = await one("SELECT * FROM tickets WHERE id=$1 AND kind IN ('Bảo hành','Đổi trả')", tid),
          imei = str(b.imei);
        if (!ticket || !['Tiếp nhận', 'Kiểm tra', 'Sửa chữa', 'Hoàn tất', 'Từ chối'].includes(b.status))
          err('Yêu cầu không hợp lệ');
        if (
          imei &&
          !(await one('SELECT code FROM imeis WHERE code=$1 AND order_id=$2', imei, ticket.order_id))
        )
          err('IMEI không thuộc đơn hàng');
        await run(
          'INSERT INTO warranties(ticket_id,imei,diagnosis,status) VALUES($1,$2,$3,$4) ON CONFLICT(ticket_id) DO UPDATE SET imei=excluded.imei,diagnosis=excluded.diagnosis,status=excluded.status',
          tid,
          imei,
          str(b.diagnosis, 1000),
          b.status
        );
        await run(
          'UPDATE tickets SET reply=$1,status=$2 WHERE id=$3',
          b.status + ': ' + str(b.diagnosis, 1000),
          ['Hoàn tất', 'Từ chối'].includes(b.status) ? 'Đã giải quyết' : 'Đang xử lý',
          tid
        );
        break;
      }
      case 'roles': {
        let id = int(b.id, 1);
        if (
          id === u.id ||
          (await one('SELECT role FROM users WHERE id=$1', id))?.role === 'admin' ||
          !['customer', 'warehouse'].includes(b.role)
        )
          err('Không thể sửa quyền này');
        await run('UPDATE users SET role=$1 WHERE id=$2', b.role, id);
        break;
      }
      default:
        err('API không tồn tại', 404);
    }
    await log(u, k + (b.id ? ' #' + int(b.id, 1) : ''));
    return { ok: true };
  };
}
