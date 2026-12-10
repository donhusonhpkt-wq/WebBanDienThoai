import { createHmac, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { isDemoDatabase, one, run } from './db.js';

const rateSecrets = new Map();
const tenMinutes = 600_000;
const hour = 3_600_000;

export async function installAdvisorStorage() {
  await run(`CREATE TABLE IF NOT EXISTS advisor_usage (
    bucket TEXT NOT NULL,
    window_start BIGINT NOT NULL,
    expires BIGINT NOT NULL,
    used INTEGER NOT NULL,
    PRIMARY KEY(bucket,window_start)
  ); CREATE INDEX IF NOT EXISTS advisor_usage_expiry_idx ON advisor_usage(expires)`);
  await run("INSERT INTO settings VALUES('advisor_rate_secret',$1) ON CONFLICT DO NOTHING",
    randomBytes(32).toString('hex'));
}

async function rateSecret() {
  const realm = isDemoDatabase();
  if (!rateSecrets.has(realm)) {
    const query = one("SELECT value FROM settings WHERE key='advisor_rate_secret'")
      .then(row => {
        if (!row?.value) throw new Error('Advisor is not initialized');
        return row.value;
      })
      .catch(error => {
        rateSecrets.delete(realm);
        throw error;
      });
    rateSecrets.set(realm, query);
  }
  return rateSecrets.get(realm);
}

async function useSlot(bucket, now, duration, max, prune = false) {
  const start = Math.floor(now / duration) * duration;
  const cleanup = prune ? 'WITH expired AS (DELETE FROM advisor_usage WHERE expires <= $2)' : '';
  const result = await run(`${cleanup}
    INSERT INTO advisor_usage(bucket,window_start,expires,used) VALUES($1,$2,$3,1)
    ON CONFLICT (bucket,window_start) DO UPDATE SET used=advisor_usage.used+1
    WHERE advisor_usage.used<$4 RETURNING used`, bucket, start, start + duration, max);
  return { allowed: result.rowCount === 1, retryAfter: Math.ceil((start + duration - now) / 1000) };
}

export async function claimVisitorSlot(req) {
  const forwarded = typeof req.headers['x-vercel-forwarded-for'] === 'string'
    ? req.headers['x-vercel-forwarded-for'].trim() : '';
  const address = process.env.VERCEL === '1' && isIP(forwarded) ? forwarded : req.socket.remoteAddress || 'unknown';
  const key = createHmac('sha256', await rateSecret()).update(address).digest('hex');
  return useSlot(key, Date.now(), tenMinutes, 15, true);
}

export async function claimModelSlot() {
  return (await useSlot('openai', Date.now(), hour, 120)).allowed;
}
