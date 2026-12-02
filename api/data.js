// API do Humify (Vercel). Banco: Supabase (REST). Sem Supabase configurado, usa memória (só para teste).
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY; // chave secreta: só aqui no servidor!
const sbHeaders = () => {
  const h = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (SB_KEY.startsWith('eyJ')) h.Authorization = `Bearer ${SB_KEY}`; // chaves antigas (JWT)
  return h;
};
let mem = [];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'POST') {
      if (process.env.API_KEY && req.headers['x-api-key'] !== process.env.API_KEY)
        return res.status(401).json({ erro: 'chave inválida' });
      const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const reg = { adc: b.adc ?? null, bruta: b.bruta, filtrada: b.filtrada, temp: b.temp, ar: b.ar,
                    estado: b.estado, bomba: !!b.bomba };
      if (SB_URL) {
        const r = await fetch(`${SB_URL}/rest/v1/leituras`, { method: 'POST',
          headers: { ...sbHeaders(), Prefer: 'return=minimal' }, body: JSON.stringify(reg) });
        if (!r.ok) return res.status(502).json({ erro: 'supabase', detalhe: await r.text() });
      } else { mem.push({ ...reg, ts: Date.now() }); mem = mem.slice(-100); }
      return res.status(201).json({ ok: true });
    }
    if (SB_URL) {
      const r = await fetch(`${SB_URL}/rest/v1/leituras?select=*&order=created_at.desc&limit=100`,
        { headers: sbHeaders() });
      if (!r.ok) return res.status(502).json({ erro: 'supabase', detalhe: await r.text() });
      const rows = await r.json();
      return res.status(200).json(rows.reverse().map(x => ({ ...x, ts: Date.parse(x.created_at) })));
    }
    return res.status(200).json(mem);
  } catch (e) { return res.status(500).json({ erro: String(e) }); }
}
