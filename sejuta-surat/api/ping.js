const { sb, handler } = require('./_lib');
// Untuk monitor uptime: satu query kecil ke database (dihitung sebagai aktivitas, mencegah pause).
module.exports = handler(async (req, res) => {
  const { error } = await sb.from('plots').select('id').limit(1);
  if (error) throw error;
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true });
});
