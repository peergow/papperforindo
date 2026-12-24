import { route, json, readJson } from '../_lib.js';
export const onRequest = route(async ({ request, db }) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const b = await readJson(request), id = Number(b.id), d = Number(b.delta) > 0 ? 1 : -1;
  if (!Number.isInteger(id) || id < 1 || id > 1e6) return json({ error: 'id tidak valid' }, 400);
  return json({ likes: await db.rpc('bump_like', { p_cell: id, p_delta: d }) });
});
