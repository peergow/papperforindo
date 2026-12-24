// Pustaka bersama untuk Cloudflare Pages Functions.
// Hanya memakai API web standar (fetch, crypto.subtle): tidak ada paket npm yang perlu dipasang.
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha = async (algo, s) => hex(await crypto.subtle.digest(algo, enc.encode(s)));
export const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
export const same = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
const hmac = async (key, msg) => {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
};

export const PRICE = 2027, C = 1600, R = 625;                       // harga per titik & ukuran dinding
const TIERS = [[0, 200], [100000, 400], [500000, 700], [2000000, 1000], [10000000, 1500]];
export const cap = price => TIERS.filter(t => price >= t[0]).pop()[1]; // batas karakter menurut harga
export const SPAM = /(https?:\/\/|www\.|\b\d{9,}\b|@\w+\.\w+|wa\.me|bit\.ly)/i;
export const ACTIVE = '(pending,moderasi,terbit)';
export const q = encodeURIComponent;

export const json = (data, status = 200, headers = {}) => raw(JSON.stringify(data), status, headers);
export const raw = (text, status = 200, headers = {}) =>
  new Response(text, { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
export const readJson = async req => { try { return (await req.json()) || {}; } catch { return {}; } };
export const route = fn => async ctx => {
  try { return await fn({ ...ctx, db: makeDb(ctx.env) }); }
  catch (e) { console.error(e); return json({ error: 'Terjadi kesalahan server.' }, 500); }
};

// ---- Klien database Supabase (PostgREST) tanpa paket tambahan ----
export const makeDb = env => {
  const base = String(env.SUPABASE_URL || '').replace(/\/+$/, '') + '/rest/v1/';
  const key = String(env.SUPABASE_SERVICE_KEY || '');
  const call = async (path, { method = 'GET', body, prefer } = {}) => {
    const r = await fetch(base + path, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
    });
    const text = await r.text();
    if (!r.ok) {
      let j = {}; try { j = JSON.parse(text); } catch {}
      const e = new Error(j.message || 'Database error ' + r.status); e.code = j.code; e.status = r.status; throw e;
    }
    const cr = r.headers.get('content-range') || '';
    const m = /^(\d+)-(\d+)\//.exec(cr), t = /\/(\d+)$/.exec(cr);
    return { text, n: m ? +m[2] - +m[1] + 1 : 0, total: t ? +t[1] : 0 };
  };
  return {
    page: path => call(path),
    get: async path => { const r = await call(path); return r.text ? JSON.parse(r.text) : null; },
    count: async path => (await call(path, { prefer: 'count=exact' })).total,
    patch: (path, body) => call(path, { method: 'PATCH', body, prefer: 'return=minimal' }),
    insert: (table, body) => call(table, { method: 'POST', body, prefer: 'return=minimal' }),
    rpc: async (name, args) => { const r = await call('rpc/' + name, { method: 'POST', body: args }); return r.text ? JSON.parse(r.text) : null; },
  };
};
// Lepas area dari order yang tidak dibayar sampai batas waktunya
export const expire = db => db.patch('plots?status=eq.pending&expires_at=lt.' + q(new Date().toISOString()), { status: 'kedaluwarsa' });

// ---- Midtrans ----
export const isProd = env => env.MIDTRANS_PRODUCTION === 'true';
export const snapBase = env => (isProd(env) ? 'https://app.midtrans.com/snap/v1' : 'https://app.sandbox.midtrans.com/snap/v1');
export const coreBase = env => (isProd(env) ? 'https://api.midtrans.com/v2' : 'https://api.sandbox.midtrans.com/v2');
export const mt = async (env, url, method = 'GET', body) => {
  const r = await fetch(url, { method, body: body && JSON.stringify(body), headers: {
    Authorization: 'Basic ' + btoa((env.MIDTRANS_SERVER_KEY || '') + ':'), Accept: 'application/json', 'Content-Type': 'application/json' } });
  let data = {}; try { data = await r.json(); } catch {}
  return { status: r.status, data };
};
// Kunci verifikasi notifikasi: Signature Secret Key (dashboard baru) dan/atau Server Key
export const sigKeys = env => [env.MIDTRANS_SIGNATURE_KEY, env.MIDTRANS_SERVER_KEY].filter(Boolean);

// ---- Token admin sederhana (HMAC, berlaku 12 jam) ----
export const mkToken = async env => { const exp = Date.now() + 12 * 3600e3; return exp + '.' + await hmac(env.ADMIN_SECRET || '', 'adm' + exp); };
export const okToken = async (req, env) => {
  const [exp, sig] = (req.headers.get('authorization') || '').replace('Bearer ', '').split('.');
  if (!exp || !sig || +exp < Date.now()) return false;
  return same(sig, await hmac(env.ADMIN_SECRET || '', 'adm' + exp));
};
