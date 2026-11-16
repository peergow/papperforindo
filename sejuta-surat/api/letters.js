const { sb, handler } = require('./_lib');
// GET ?ids=1,2,3  → isi surat (maks 50) | GET ?q=kata → id surat yang memuat kata itu
module.exports = handler(async (req, res) => {
  const { ids, q } = req.query;
  if (ids) {
    const list = String(ids).split(',').map(Number).filter(n => Number.isInteger(n) && n > 0 && n <= 1e6).slice(0, 50);
    const letters = {};
    if (list.length) {
      const { data, error } = await sb.from('plots').select('cell,msg').eq('status', 'terbit').in('cell', list);
      if (error) throw error;
      data.forEach(d => { letters[d.cell] = d.msg; });
    }
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.json({ letters });
  }
  const term = String(q || '').trim().slice(0, 60).replace(/[%_]/g, ' ');
  if (term.length < 3) return res.json({ ids: [] });
  const { data, error } = await sb.from('plots').select('cell').eq('status', 'terbit').ilike('msg', `%${term}%`).limit(300);
  if (error) throw error;
  res.setHeader('Cache-Control', 's-maxage=60');
  res.json({ ids: data.map(d => d.cell) });
});
