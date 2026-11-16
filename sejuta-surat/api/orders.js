const crypto = require('crypto');
const { sb, mt, SNAP, CORE, PRICE, C, R, cap, SPAM, expire, handler } = require('./_lib');

const EW = ['gopay', 'shopeepay', 'other_qris'];
const VA = ['bca_va', 'bni_va', 'bri_va', 'permata_va', 'other_va'];
// < Rp2 jt: QRIS + e-wallet | Rp2-10 jt: + transfer bank | > Rp10 jt: hanya transfer bank (QRIS maks Rp10 jt)
const methods = p => (p > 10e6 ? VA : p >= 2e6 ? [...EW, ...VA] : EW);

module.exports = handler(async (req, res) => {
  if (req.method === 'GET') {                       // cek status order (dipakai setelah bayar)
    const { order_id = '', claim = '' } = req.query;
    const { data } = await sb.from('plots').select('status').eq('order_id', order_id).eq('claim', claim).maybeSingle();
    return res.json({ status: data ? data.status : 'unknown' });
  }
  if (req.method !== 'POST') return res.status(405).end();
  const b = req.body || {};

  if (b.action === 'cancel') {                      // pembeli menutup popup sebelum memilih metode bayar
    const { data: p } = await sb.from('plots').select('id').eq('order_id', b.order_id || '').eq('claim', b.claim || '').eq('status', 'pending').maybeSingle();
    if (p) {
      const st = await mt(`${CORE}/${b.order_id}/status`);
      if (st.status === 404) await sb.from('plots').update({ status: 'kedaluwarsa' }).eq('id', p.id).eq('status', 'pending'); // belum ada transaksi di Midtrans → aman dilepas
    }
    return res.json({ ok: true });
  }

  const [c, q, w, h] = [b.c, b.q, b.w, b.h].map(Number);
  const city = String(b.city || '').trim(), msg = String(b.msg || '').trim();
  const anon = !!b.anon, author = anon ? '' : String(b.author || '').trim();
  if (![c, q, w, h].every(Number.isInteger) || c < 0 || q < 0 || w < 1 || h < 1 || c + w > C || q + h > R)
    return res.status(400).json({ error: 'Area tidak valid.' });
  if (!city || !msg || (!anon && !author) || city.length > 60 || author.length > 60)
    return res.status(400).json({ error: 'Kota, pesan, dan nama penulis wajib diisi.' });
  const price = w * h * PRICE;                      // harga SELALU dihitung server
  if (msg.length > cap(price)) return res.status(400).json({ error: `Pesan melebihi batas ${cap(price)} karakter.` });

  await expire();
  const dup = await sb.from('plots').select('id', { count: 'exact', head: true }).eq('msg', msg).in('status', ['pending', 'moderasi', 'terbit']);
  if (dup.count > 0) return res.status(409).json({ error: 'Pesan yang sama sudah pernah dikirim.' });

  const long = price >= 2e6;                        // nominal besar → VA, tahan area 24 jam
  const order_id = 'SSI-' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  const claim = crypto.randomBytes(12).toString('hex');
  const hold = (long ? 24 * 60 : 15) + 5;           // menit (+5 menit toleransi)
  const ins = await sb.from('plots').insert({
    cell: q * C + c + 1, c, q, w, h, city, msg, author, anon, price, order_id, claim,
    flag: SPAM.test(msg) ? 'Tautan atau kontak terdeteksi, perlu tinjauan manual.' : '',
    expires_at: new Date(Date.now() + hold * 60e3).toISOString(),
  });
  if (ins.error) {
    if (ins.error.code === '23P01') return res.status(409).json({ error: 'Area ini baru saja dipesan orang lain. Pilih area lain.' });
    throw ins.error;
  }
  const snap = await mt(SNAP + '/transactions', 'POST', {
    transaction_details: { order_id, gross_amount: price },
    item_details: [{ id: String(q * C + c + 1), price, quantity: 1, name: `Area ${w}x${h} (${w * h} titik)` }],
    enabled_payments: methods(price),
    expiry: long ? { unit: 'hours', duration: 24 } : { unit: 'minutes', duration: 15 },
  });
  if (!snap.data.token) {
    console.error('Snap error', snap);
    await sb.from('plots').update({ status: 'kedaluwarsa' }).eq('order_id', order_id);
    return res.status(502).json({ error: 'Gagal membuat pembayaran. Coba lagi.' });
  }
  res.json({ order_id, claim, token: snap.data.token, price });
});
