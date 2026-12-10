import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { one, run, tx } from './db.js';
import { disabledPassword, hashPassword, validEmail } from './passwords.js';

const localSecret = randomBytes(32);
const expiresIn = 10 * 60_000;
const retryAfter = 60_000;

export function resetDelivery() {
  if (process.env.RESEND_API_KEY && process.env.PH_RESET_FROM && process.env.PH_RESET_SECRET?.length >= 32)
    return 'email';
  if (process.env.PH_RESET_LOG === '1' && process.env.VERCEL !== '1' && process.env.NODE_ENV !== 'production')
    return 'terminal';
  return 'unavailable';
}

function digest(id, code) {
  return createHmac('sha256', process.env.PH_RESET_SECRET || localSecret)
    .update(`${id}:${code}`)
    .digest('hex');
}

export async function requestReset(email, err) {
  const delivery = resetDelivery();
  if (delivery === 'unavailable') err('Khôi phục mật khẩu chưa được cấu hình.', 503);
  if (!validEmail(email)) err('Email không hợp lệ');
  const pending = await tx(async () => {
    const user = await one('SELECT id FROM users WHERE email=$1 AND password<>$2', email, disabledPassword);
    if (!user) return;
    const now = Date.now();
    const old = await one('SELECT expires FROM reset_codes WHERE user_id=$1', user.id);
    if (old && old.expires > now + expiresIn - retryAfter) return;
    const code = String(randomInt(100000, 1000000));
    const codeHash = digest(user.id, code);
    await run(
      `INSERT INTO reset_codes(user_id,code_hash,expires,attempts) VALUES($1,$2,$3,0)
      ON CONFLICT(user_id) DO UPDATE SET code_hash=excluded.code_hash,expires=excluded.expires,attempts=0`,
      user.id,
      codeHash,
      now + expiresIn
    );
    return { id: user.id, code, codeHash };
  });
  if (!pending) return { ok: true };

  if (delivery === 'terminal') {
    console.log('[PhoneHub khôi phục local] ' + email + ': ' + pending.code);
    return { ok: true };
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.PH_RESET_FROM,
        to: [email],
        subject: 'Mã khôi phục mật khẩu PhoneHub',
        text: `Mã khôi phục của bạn là ${pending.code}. Mã có hiệu lực trong 10 phút.`
      }),
      signal: AbortSignal.timeout(8_000)
    });
    if (!response.ok) throw new Error('Email provider rejected the message');
  } catch {
    await run('DELETE FROM reset_codes WHERE user_id=$1 AND code_hash=$2', pending.id, pending.codeHash);
    console.error('PhoneHub không gửi được email khôi phục.');
  }
  return { ok: true };
}

export async function confirmReset(email, code, password, err) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    err('Mật khẩu từ 8–128 ký tự');
  }
  const failure = await tx(async () => {
    const row = await one(
      `SELECT r.* FROM reset_codes r JOIN users u ON u.id=r.user_id
      WHERE u.email=$1 AND u.password<>$2`,
      email,
      disabledPassword
    );
    if (!row || row.expires <= Date.now() || row.attempts >= 5) return 'Mã đã hết hạn hoặc không hợp lệ';
    if (row.code_hash !== digest(row.user_id, code)) {
      await run('UPDATE reset_codes SET attempts=attempts+1 WHERE user_id=$1', row.user_id);
      return 'Mã không đúng';
    }
    await run('UPDATE users SET password=$1 WHERE id=$2', hashPassword(password), row.user_id);
    await run('DELETE FROM sessions WHERE user_id=$1', row.user_id);
    await run('DELETE FROM reset_codes WHERE user_id=$1', row.user_id);
  });
  if (failure) err(failure);
  return { ok: true };
}
