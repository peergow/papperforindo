import { route, json, readJson, sha, sigKeys, q } from '../_lib.js';

// Midtrans memanggil URL ini setiap status pembayaran berubah. Set di dashboard Midtrans:
// Settings > Payment > Notification URL = https://DOMAINMU/api/webhook
export const onRequest = route(async ({ request, env, db }) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const n = await readJson(request);
  let valid = false;
  if (n.order_id) for (const k of sigKeys(env))
    if (await sha('SHA-512', String(n.order_id) + n.status_code + n.gross_amount + k) === n.signature_key) valid = true;
  if (!valid) return json({ error: 'signature salah' }, 401);

  const rows = await db.get(`plots?select=*&order_id=eq.${q(n.order_id)}&limit=1`), p = rows[0];
  if (!p) return json({ ok: true });
  const t = n.transaction_status, paid = t === 'settlement' || (t === 'capture' && n.fraud_status === 'accept');

  if (paid) {
    if (['moderasi', 'terbit'].includes(p.status)) return json({ ok: true });            // sudah diproses (idempotent)
    if (Number(n.gross_amount) !== Number(p.price))
      await db.patch(`plots?id=eq.${p.id}`, { status: 'perlu_refund', flag: 'Nominal tidak cocok' });
    else {
      const now = new Date().toISOString(), next = env.HOLD_FLAGGED === 'true' && p.flag ? 'moderasi' : 'terbit';  // bawaan: semua tayang otomatis
      try {
        await db.patch(`plots?id=eq.${p.id}&status=in.(pending,kedaluwarsa)`, { status: next, paid_at: now, published_at: next === 'terbit' ? now : null });
      } catch (e) {
        if (e.code !== '23P01') throw e;
        // dibayar setelah area terlanjur dilepas dan dibeli orang lain
        await db.patch(`plots?id=eq.${p.id}`, { status: 'perlu_refund', paid_at: now });
      }
    }
  } else if (['expire', 'cancel', 'deny', 'failure'].includes(t)) {
    await db.patch(`plots?id=eq.${p.id}&status=eq.pending`, { status: 'kedaluwarsa' });
  }
  return json({ ok: true });
});
