const { sb, expire, handler } = require('./_lib');
// Data ringan untuk dinding: posisi, status, kota, penulis. ISI SURAT TIDAK DIKIRIM di sini
// (diambil per surat lewat /api/letters), supaya kuota egress Supabase hemat.
module.exports = handler(async (req, res) => {
  await expire();
  const plots = [];
  for (let f = 0; ; f += 1000) {
    const { data, error } = await sb.from('plots')
      .select('cell,c,q,w,h,city,author,anon,likes,status,created_at,published_at')
      .in('status', ['pending', 'moderasi', 'terbit']).order('id').range(f, f + 999);
    if (error) throw error;
    for (const d of data) {
      const ok = d.status === 'terbit';
      plots.push({ id: d.cell, c: d.c, q: d.q, w: d.w, h: d.h, status: ok ? 'terbit' : 'moderasi',
        city: ok ? d.city : '', author: ok ? d.author : '', anon: d.anon,
        likes: d.likes, date: d.published_at || d.created_at });
    }
    if (data.length < 1000) break;
  }
  // Cache 5 menit di CDN. ?fresh= dipakai pembeli/moderator yang perlu melihat perubahan segera.
  res.setHeader('Cache-Control', req.query.fresh ? 's-maxage=5' : 's-maxage=300, stale-while-revalidate=600');
  res.json({ plots });
});
