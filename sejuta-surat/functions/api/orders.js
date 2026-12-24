import { route, json, readJson, rand, mt, snapBase, coreBase, expire, q, PRICE, C, R, cap, SPAM, ACTIVE } from '../_lib.js';

const list = (v, d) => (v ? v.split(',').map(x => x.trim()).filter(Boolean) : d);
// < Rp2 jt: QRIS/e-wallet | Rp2-10 jt: + transfer bank | > Rp10 jt: hanya transfer bank (QRIS maks Rp10 jt)
// Samakan dengan metode AKTIF di dashboard Midtrans; bisa diganti lewat variabel PAY_EWALLET / PAY_BANK.
const methods = (env, p) => {
  const EW = list(env.PAY_EWALLET, ['gopay']);                                              // GoPay (termasuk QRIS GoPay)
  const VA = list(env.PAY_BANK, ['bni_va', 'bri_va', 'permata_va', 'cimb_va', 'echannel']); // echannel = Mandiri
  return p > 10e6 ? VA : p >= 2e6 ? [...EW, ...VA] : EW;
};

export const onRequest = route(async ({ request, env, db }) => {
  const url = new URL(request.url);
  if (request.method === 'GET') {                       // cek status order (dipakai setelah bayar)
    const rows = await db.get(`plots?select=status&order_id=eq.${q(url.searchParams.get('order_id') || '')}&claim=eq.${q(url.searchParams.get('claim') || '')}&limit=1`);
    return json({ status: rows[0] ? rows[0].status : 'unknown' });
  }
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const b = await readJson(request);

  if (b.action === 'cancel') {                          // pembeli menutup popup sebelum memilih metode bayar
    const oid = String(b.order_id || '');
    const rows = await db.get(`plots?select=id&order_id=eq.${q(oid)}&claim=eq.${q(String(b.claim || ''))}&status=eq.pending&limit=1`);
    if (rows[0]) {
      const st = await mt(env, `${coreBase(env)}/${oid}/status`);
      if (st.status === 404) await db.patch(`plots?id=eq.${rows[0].id}&status=eq.pending`, { status: 'kedaluwarsa' }); // belum ada transaksi di Midtrans → aman dilepas
    }
    return json({ ok: true });
  }

  const [c, qq, w, h] = [b.c, b.q, b.w, b.h].map(Number);
  const city = String(b.city || '').trim(), msg = String(b.msg || '').trim();
  const anon = !!b.anon, author = anon ? '' : String(b.author || '').trim();
  if (![c, qq, w, h].every(Number.isInteger) || c < 0 || qq < 0 || w < 1 || h < 1 || c + w > C || qq + h > R)
    return json({ error: 'Area tidak valid.' }, 400);
  if (!city || !msg || (!anon && !author) || city.length > 60 || author.length > 60)
    return json({ error: 'Kota, pesan, dan nama penulis wajib diisi.' }, 400);
  const price = w * h * PRICE;                          // harga SELALU dihitung server
  if (msg.length > cap(price)) return json({ error: `Pesan melebihi batas ${cap(price)} karakter.` }, 400);

  await expire(db);
  if (await db.count(`plots?select=id&msg=eq.${q(msg)}&status=in.${ACTIVE}&limit=1`) > 0)
    return json({ error: 'Pesan yang sama sudah pernah dikirim.' }, 409);

  const long = price >= 2e6;                            // nominal besar → transfer bank, tahan area 24 jam
  const order_id = 'SSI-' + Date.now().toString(36) + rand(4), claim = rand(12), cell = qq * C + c + 1;
  const hold = (long ? 24 * 60 : 15) + 5;               // menit (+5 menit toleransi)
  try {
    await db.insert('plots', {
      cell, c, q: qq, w, h, city, msg, author, anon, price, order_id, claim,
      flag: SPAM.test(msg) ? 'Tautan atau kontak terdeteksi, perlu tinjauan manual.' : '',
      expires_at: new Date(Date.now() + hold * 60e3).toISOString(),
    });
  } catch (e) {
    if (e.code === '23P01') return json({ error: 'Area ini baru saja dipesan orang lain. Pilih area lain.' }, 409);
    throw e;
  }
  const snap = await mt(env, snapBase(env) + '/transactions', 'POST', {
    transaction_details: { order_id, gross_amount: price },
    item_details: [{ id: String(cell), price, quantity: 1, name: `Area ${w}x${h} (${w * h} titik)` }],
    enabled_payments: methods(env, price),
    expiry: long ? { unit: 'hours', duration: 24 } : { unit: 'minutes', duration: 15 },
  });
  if (!snap.data.token) {
    console.error('Snap error', JSON.stringify(snap));
    await db.patch(`plots?order_id=eq.${q(order_id)}`, { status: 'kedaluwarsa' });
    return json({ error: 'Gagal membuat pembayaran. Coba lagi.' }, 502);
  }
  return json({ order_id, claim, token: snap.data.token, price });
});
