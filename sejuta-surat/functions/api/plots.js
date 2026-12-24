import { route, raw, expire } from '../_lib.js';

// Data ringan untuk dinding. Isi surat TIDAK dikirim di sini (lihat /api/letters).
// Hemat CPU (batas 10 ms paket gratis): hasil dari view `public_plots` diteruskan sebagai teks, tanpa parse/stringify.
let memo = { t: 0, body: '' };
export const onRequest = route(async ({ request, db }) => {
  const fresh = new URL(request.url).searchParams.has('fresh');
  if (memo.body && Date.now() - memo.t < (fresh ? 3000 : 60000)) return raw(memo.body, 200, { 'Cache-Control': 'public, max-age=30' });
  await expire(db);
  const parts = [];
  try {
    for (let f = 0; f < 49000; f += 1000) {             // maks 49 permintaan (batas 50 per panggilan di paket gratis)
      const r = await db.page('public_plots?select=*&order=_seq&limit=1000&offset=' + f);
      const inner = r.text.slice(1, -1).trim();
      if (inner) parts.push(inner);
      if (r.n < 1000) break;
    }
  } catch (e) {
    if (e.status !== 404) throw e;
    // Cadangan jika view belum dibuat: ambil dari tabel (lebih boros CPU)
    parts.length = 0;
    for (let f = 0; f < 49000; f += 1000) {
      const rows = JSON.parse((await db.page('plots?select=cell,c,q,w,h,city,author,anon,likes,status,created_at,published_at&status=in.(pending,moderasi,terbit)&order=id&limit=1000&offset=' + f)).text);
      for (const d of rows) { const ok = d.status === 'terbit';
        parts.push(JSON.stringify({ id: d.cell, c: d.c, q: d.q, w: d.w, h: d.h, status: ok ? 'terbit' : 'moderasi', city: ok ? d.city : '', author: ok ? d.author : '', anon: d.anon, likes: d.likes, date: d.published_at || d.created_at })); }
      if (rows.length < 1000) break;
    }
  }
  memo = { t: Date.now(), body: '{"plots":[' + parts.join(',') + ']}' };
  return raw(memo.body, 200, { 'Cache-Control': 'public, max-age=30' });
});
