// Função serverless (Vercel). Memória + Upstash Redis opcional (grátis).
const MAX = 100;
let mem = [];
const U = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL, T = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = async (cmds) => (await fetch(`${U}/pipeline`, {
  method: 'POST', headers: { Authorization: `Bearer ${T}` }, body: JSON.stringify(cmds) })).json();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'POST') {
    if (process.env.API_KEY && req.headers['x-api-key'] !== process.env.API_KEY)
      return res.status(401).json({ erro: 'chave inválida' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const reg = { ...b, ts: Date.now() };
    if (U) await redis([['LPUSH', 'humify', JSON.stringify(reg)], ['LTRIM', 'humify', 0, MAX - 1]]);
    else { mem.push(reg); mem = mem.slice(-MAX); }
    return res.status(201).json({ ok: true });
  }
  if (U) {
    const [{ result }] = await redis([['LRANGE', 'humify', 0, MAX - 1]]);
    return res.status(200).json((result || []).map(JSON.parse).reverse());
  }
  return res.status(200).json(mem);
}
