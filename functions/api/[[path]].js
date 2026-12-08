/* Accounts for the Khatma site: a name + 4-digit PIN, progress kept in Cloudflare D1 (binding DB).
   POST /api/register {name, pin, state, updated}   new account, starts with this device's progress
   POST /api/login    {name, pin}                   returns the saved progress
   GET  /api/state                                  (signed in) saved progress
   PUT  /api/state    {state, updated}              (signed in) save progress
   POST /api/logout                                 (signed in) forget this device's sign-in */

const MAX_FAILS = 5, LOCK_MS = 15 * 60 * 1000, MAX_STATE = 200000;
const enc = new TextEncoder();

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}});
const fail = (error, status, extra = {}) => json({error, ...extra}, status);

const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
const randHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function pinHash(pin, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000}, key, 256));
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

const cleanName = n => String(n || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
const nameKey = n => cleanName(n).toLowerCase();
const okName = n => n.length >= 2 && n.length <= 30;
const okPin = p => /^\d{4}$/.test(String(p || ''));

async function body(req) { try { return await req.json(); } catch (e) { return {}; } }
function checkState(s) {
  if (s === null || s === undefined) return null;
  if (typeof s !== 'object' || Array.isArray(s)) throw 0;
  const str = JSON.stringify(s); if (str.length > MAX_STATE) throw 0;
  return str;
}

async function newToken(db, k) {
  const t = randHex(32);
  await db.prepare('INSERT INTO tokens (t, k, created) VALUES (?, ?, ?)').bind(await sha256(t), k, Date.now()).run();
  return t;
}
async function signedIn(req, db) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization') || '');
  if (!m) return null;
  return db.prepare('SELECT u.k, u.name, u.state, u.updated FROM tokens t JOIN users u ON u.k = t.k WHERE t.t = ?').bind(await sha256(m[1])).first();
}
const out = (u, token) => ({name: u.name, state: u.state ? JSON.parse(u.state) : null, updated: u.updated || 0, ...(token ? {token} : {})});

export async function onRequest({request: req, env, params}) {
  const db = env.DB; if (!db) return fail('nodb', 503);
  const path = [].concat(params.path || []).join('/'), m = req.method;
  try {
    if (path === 'register' && m === 'POST') {
      const b = await body(req), name = cleanName(b.name), k = nameKey(b.name);
      if (!okName(name)) return fail('name', 400);
      if (!okPin(b.pin)) return fail('pin', 400);
      let st; try { st = checkState(b.state); } catch (e) { return fail('state', 400); }
      const salt = randHex(16), now = Date.now();
      const r = await db.prepare('INSERT OR IGNORE INTO users (k, name, salt, pin, state, updated, fails, locked_until, created) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)')
        .bind(k, name, salt, await pinHash(String(b.pin), salt), st, st ? (+b.updated || now) : 0, now).run();
      if (!r.meta.changes) return fail('taken', 409);
      return json(out({name, state: st, updated: st ? (+b.updated || now) : 0}, await newToken(db, k)));
    }
    if (path === 'login' && m === 'POST') {
      const b = await body(req), k = nameKey(b.name), now = Date.now();
      if (!okPin(b.pin)) return fail('pin', 400);
      const u = await db.prepare('SELECT * FROM users WHERE k = ?').bind(k).first();
      if (!u) return fail('nouser', 404);
      if (u.locked_until > now) return fail('locked', 429, {wait: Math.ceil((u.locked_until - now) / 60000)});
      if (!same(await pinHash(String(b.pin), u.salt), u.pin)) {
        const fails = u.fails + 1, lock = fails >= MAX_FAILS;
        await db.prepare('UPDATE users SET fails = ?, locked_until = ? WHERE k = ?').bind(lock ? 0 : fails, lock ? now + LOCK_MS : 0, k).run();
        return lock ? fail('locked', 429, {wait: LOCK_MS / 60000}) : fail('wrongpin', 401, {left: MAX_FAILS - fails});
      }
      if (u.fails) await db.prepare('UPDATE users SET fails = 0 WHERE k = ?').bind(k).run();
      return json(out(u, await newToken(db, k)));
    }
    const u = await signedIn(req, db);
    if (!u) return fail('signin', 401);
    if (path === 'state' && m === 'GET') return json(out(u));
    if (path === 'state' && m === 'PUT') {
      const b = await body(req); let st;
      try { st = checkState(b.state); } catch (e) { return fail('state', 400); }
      if (!st) return fail('state', 400);
      const updated = +b.updated || Date.now();
      await db.prepare('UPDATE users SET state = ?, updated = ? WHERE k = ?').bind(st, updated, u.k).run();
      return json({updated});
    }
    if (path === 'logout' && m === 'POST') {
      const t = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization'))[1];
      await db.prepare('DELETE FROM tokens WHERE t = ?').bind(await sha256(t)).run();
      return json({ok: true});
    }
    return fail('notfound', 404);
  } catch (e) {
    return fail('server', 500);
  }
}
