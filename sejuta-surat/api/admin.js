const { sb, E, mkToken, okToken, same, handler } = require('./_lib');
module.exports = handler(async (req, res) => {
  const b = req.body || {};
  if (req.method === 'POST' && b.action === 'login') {
    if (E.ADMIN_PASSWORD && same(b.password || '', E.ADMIN_PASSWORD)) return res.json({ token: mkToken() });
    await new Promise(r => setTimeout(r, 1000));                  // perlambat tebak-tebakan sandi
    return res.status(401).json({ error: 'Kata sandi salah.' });
  }
  if (!okToken(req)) return res.status(401).json({ error: 'Belum login.' });

  if (req.method === 'GET') {
    const [queue, refunds, stats] = await Promise.all([
      sb.from('plots').select('id,cell,w,h,city,msg,author,anon,flag,order_id,price').eq('status', 'moderasi').order('paid_at').limit(200),
      sb.from('plots').select('order_id,price').eq('status', 'perlu_refund').limit(200),
      sb.rpc('admin_stats'),
    ]);
    return res.json({ queue: queue.data || [], refunds: refunds.data || [], stats: stats.data || { gross: 0, published: 0 } });
  }
  const id = Number(b.id);
  if (b.action === 'approve')       // setujui → tayang
    await sb.from('plots').update({ status: 'terbit', published_at: new Date().toISOString() }).eq('id', id).eq('status', 'moderasi');
  else if (b.action === 'reject')   // tolak → area kembali kosong; dana dikembalikan MANUAL di dashboard Midtrans
    await sb.from('plots').update({ status: 'ditolak' }).eq('id', id).eq('status', 'moderasi');
  else return res.status(400).json({ error: 'aksi tidak dikenal' });
  res.json({ ok: true });
});
