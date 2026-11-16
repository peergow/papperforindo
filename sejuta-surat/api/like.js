const { sb, handler } = require('./_lib');
module.exports = handler(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  const id = Number((req.body || {}).id), d = Number((req.body || {}).delta) > 0 ? 1 : -1;
  if (!Number.isInteger(id) || id < 1 || id > 1e6) return res.status(400).json({ error: 'id tidak valid' });
  const { data, error } = await sb.rpc('bump_like', { p_cell: id, p_delta: d });
  if (error) throw error;
  res.json({ likes: data });
});
