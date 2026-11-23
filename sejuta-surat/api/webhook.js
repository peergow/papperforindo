const crypto = require('crypto');
const { sb, SIGKEYS, handler } = require('./_lib');

// Midtrans memanggil URL ini setiap status pembayaran berubah. Set di dashboard Midtrans:
// Settings > Payment > Notification URL = https://DOMAINMU/api/webhook
module.exports = handler(async (req, res) => {
  const n = req.body || {};
  const valid = n.order_id && SIGKEYS.some(k =>
    crypto.createHash('sha512').update(String(n.order_id) + n.status_code + n.gross_amount + k).digest('hex') === n.signature_key);
  if (!valid) return res.status(401).json({ error: 'signature salah' });

  const { data: p } = await sb.from('plots').select('*').eq('order_id', n.order_id).maybeSingle();
  if (!p) return res.json({ ok: true });
  const t = n.transaction_status;
  const paid = t === 'settlement' || (t === 'capture' && n.fraud_status === 'accept');

  if (paid) {
    if (['moderasi', 'terbit'].includes(p.status)) return res.json({ ok: true });        // sudah diproses (idempotent)
    if (Number(n.gross_amount) !== Number(p.price))
      await sb.from('plots').update({ status: 'perlu_refund', flag: 'Nominal tidak cocok' }).eq('id', p.id);
    else {
      const now = new Date().toISOString(), next = p.flag ? 'moderasi' : 'terbit';        // lolos filter → tayang otomatis
      const { error } = await sb.from('plots').update({ status: next, paid_at: now, published_at: next === 'terbit' ? now : null })
        .eq('id', p.id).in('status', ['pending', 'kedaluwarsa']);
      if (error) {
        if (error.code !== '23P01') throw error;
        // dibayar setelah area terlanjur dilepas dan dibeli orang lain
        await sb.from('plots').update({ status: 'perlu_refund', paid_at: now }).eq('id', p.id);
      }
    }
  } else if (['expire', 'cancel', 'deny', 'failure'].includes(t)) {
    await sb.from('plots').update({ status: 'kedaluwarsa' }).eq('id', p.id).eq('status', 'pending');
  }
  res.json({ ok: true });
});
