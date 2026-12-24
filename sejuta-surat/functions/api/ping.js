import { route, json } from '../_lib.js';
// Untuk monitor uptime: satu query kecil ke database (dihitung sebagai aktivitas, mencegah pause).
export const onRequest = route(async ({ db }) => {
  await db.get('plots?select=id&limit=1');
  return json({ ok: true }, 200, { 'Cache-Control': 'no-store' });
});
