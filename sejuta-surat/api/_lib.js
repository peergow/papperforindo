const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
const E = process.env;
const sb = createClient(E.SUPABASE_URL, E.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

const PROD = E.MIDTRANS_PRODUCTION === 'true';
const SNAP = PROD ? 'https://app.midtrans.com/snap/v1' : 'https://app.sandbox.midtrans.com/snap/v1';
const CORE = PROD ? 'https://api.midtrans.com/v2' : 'https://api.sandbox.midtrans.com/v2';
const AUTH = 'Basic ' + Buffer.from((E.MIDTRANS_SERVER_KEY || '') + ':').toString('base64');
const mt = async (url, method = 'GET', body) => {
  const r = await fetch(url, { method, headers: { Authorization: AUTH, Accept: 'application/json', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})) };
};

// Kunci untuk memverifikasi notifikasi: Signature Secret Key (dashboard baru) dan/atau Server Key
const SIGKEYS = [E.MIDTRANS_SIGNATURE_KEY, E.MIDTRANS_SERVER_KEY].filter(Boolean);
const PRICE = 2026, C = 1600, R = 625;                      // harga per titik & ukuran dinding
const TIERS = [[0, 200], [100000, 400], [500000, 700], [2000000, 1000], [10000000, 1500]];
const cap = price => TIERS.filter(t => price >= t[0]).pop()[1];   // batas karakter menurut harga
const SPAM = /(https?:\/\/|www\.|\b\d{9,}\b|@\w+\.\w+|wa\.me|bit\.ly)/i;

// Token admin sederhana (HMAC, berlaku 12 jam)
const sign = s => crypto.createHmac('sha256', E.ADMIN_SECRET).update(s).digest('hex');
const mkToken = () => { const exp = Date.now() + 12 * 3600e3; return exp + '.' + sign('adm' + exp); };
const okToken = req => {
  const [exp, sig] = (req.headers.authorization || '').replace('Bearer ', '').split('.');
  if (!exp || !sig || +exp < Date.now()) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign('adm' + exp));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const same = (a, b) => crypto.timingSafeEqual(
  crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());

// Lepas area dari order yang tidak dibayar sampai batas waktunya
const expire = () => sb.from('plots').update({ status: 'kedaluwarsa' }).eq('status', 'pending').lt('expires_at', new Date().toISOString());
const handler = fn => async (req, res) => {
  try { await fn(req, res); } catch (e) { console.error(e); res.status(500).json({ error: 'Terjadi kesalahan server.' }); }
};
module.exports = { sb, mt, E, SIGKEYS, SNAP, CORE, PRICE, C, R, cap, SPAM, mkToken, okToken, same, expire, handler };
