import { route, json, readJson, sha, same, mkToken, okToken } from '../_lib.js';
export const onRequest = route(async ({ request, env, db }) => {
  const b = request.method === 'POST' ? await readJson(request) : {};
  if (request.method === 'POST' && b.action === 'login') {
    if (env.ADMIN_PASSWORD && same(await sha('SHA-256', String(b.password || '')), await sha('SHA-256', env.ADMIN_PASSWORD)))
      return json({ token: await mkToken(env) });
    await new Promise(r => setTimeout(r, 1000));                  // perlambat tebak-tebakan sandi
    return json({ error: 'Kata sandi salah.' }, 401);
  }
  if (!(await okToken(request, env))) return json({ error: 'Belum login.' }, 401);

  if (request.method === 'GET') {
    const [queue, refunds, stats] = await Promise.all([
      db.get('plots?select=id,cell,w,h,city,msg,author,anon,flag,order_id,price&status=eq.moderasi&order=paid_at&limit=200'),
      db.get('plots?select=order_id,price&status=eq.perlu_refund&limit=200'),
      db.rpc('admin_stats', {}),
    ]);
    return json({ queue: queue || [], refunds: refunds || [], stats: stats || { gross: 0, published: 0 } });
  }
  const id = Number(b.id);
  if (!Number.isInteger(id)) return json({ error: 'id tidak valid' }, 400);
  if (b.action === 'approve')       // setujui → tayang
    await db.patch(`plots?id=eq.${id}&status=eq.moderasi`, { status: 'terbit', published_at: new Date().toISOString() });
  else if (b.action === 'reject')   // tolak → area kembali kosong; dana dikembalikan MANUAL di dashboard Midtrans
    await db.patch(`plots?id=eq.${id}&status=eq.moderasi`, { status: 'ditolak' });
  else return json({ error: 'aksi tidak dikenal' }, 400);
  return json({ ok: true });
});
