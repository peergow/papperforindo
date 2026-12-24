import { route, json, q } from '../_lib.js';
// GET ?ids=1,2,3 → isi surat (maks 50) | GET ?q=kata → id surat yang memuat kata itu
export const onRequest = route(async ({ request, db }) => {
  const sp = new URL(request.url).searchParams, ids = sp.get('ids');
  if (ids) {
    const list = ids.split(',').map(Number).filter(n => Number.isInteger(n) && n > 0 && n <= 1e6).slice(0, 50);
    const letters = {};
    if (list.length) for (const d of await db.get(`plots?select=cell,msg&status=eq.terbit&cell=in.(${list.join(',')})`)) letters[d.cell] = d.msg;
    return json({ letters }, 200, { 'Cache-Control': 'public, max-age=3600' });
  }
  const term = String(sp.get('q') || '').trim().slice(0, 60).replace(/[%_*\\]/g, ' ');
  if (term.length < 3) return json({ ids: [] });
  const rows = await db.get(`plots?select=cell&status=eq.terbit&msg=ilike.*${q(term)}*&limit=300`);
  return json({ ids: rows.map(d => d.cell) }, 200, { 'Cache-Control': 'public, max-age=60' });
});
