// API Humify: recebe leituras do dispositivo e entrega o histórico ao dashboard.
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const API_KEY = process.env.API_KEY || '';
const MAX_ROWS = 100;
let memoryRows = []; // Apenas fallback de desenvolvimento; ambientes serverless não garantem persistência.

function headersSupabase() {
  if (!SB_URL || !SB_KEY) throw new Error('Configure SUPABASE_URL e SUPABASE_SERVICE_KEY na Vercel.');
  return { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' };
}
function numberOrNull(value, field, min, max) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Campo ${field} fora do intervalo permitido.`);
  return n;
}
function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Corpo JSON inválido.');
  const estado = body.estado === null || body.estado === undefined ? null : numberOrNull(body.estado, 'estado', 0, 2);
  return {
    adc: body.adc === null || body.adc === undefined ? null : numberOrNull(body.adc, 'adc', 0, 65535),
    bruta: numberOrNull(body.bruta, 'bruta', 0, 100),
    filtrada: numberOrNull(body.filtrada, 'filtrada', 0, 100),
    temp: numberOrNull(body.temp, 'temp', -20, 100),
    ar: numberOrNull(body.ar, 'ar', 0, 100),
    estado,
    bomba: Boolean(body.bomba)
  };
}
function send(res, status, payload) { return res.status(status).json(payload); }

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { erro: 'Método não permitido.' });
  }
  try {
    if (req.method === 'POST') {
      if (!API_KEY) return send(res, 503, { erro: 'API_KEY não configurada no ambiente do servidor.' });
      if (req.headers['x-api-key'] !== API_KEY) return send(res, 401, { erro: 'Chave de API inválida.' });
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return send(res, 400, { erro: 'JSON malformado.' }); } }
      const record = validate(body);
      if (SB_URL) {
        const response = await fetch(`${SB_URL}/rest/v1/leituras`, { method: 'POST', headers: { ...headersSupabase(), Prefer: 'return=minimal' }, body: JSON.stringify(record) });
        if (!response.ok) return send(res, 502, { erro: 'Falha ao gravar no banco de dados.', detalhe: await response.text() });
      } else {
        memoryRows.push({ ...record, ts: Date.now() });
        memoryRows = memoryRows.slice(-MAX_ROWS);
      }
      return send(res, 201, { ok: true, mensagem: 'Leitura recebida.' });
    }
    if (SB_URL) {
      const response = await fetch(`${SB_URL}/rest/v1/leituras?select=*&order=created_at.desc&limit=${MAX_ROWS}`, { headers: headersSupabase() });
      if (!response.ok) return send(res, 502, { erro: 'Falha ao consultar o banco de dados.', detalhe: await response.text() });
      const rows = await response.json();
      return send(res, 200, rows.reverse().map(row => ({ ...row, ts: Date.parse(row.created_at) })));
    }
    return send(res, 200, memoryRows);
  } catch (error) {
    const message = error?.message || 'Erro interno.';
    const clientError = /inválido|intervalo|campo/i.test(message);
    return send(res, clientError ? 400 : 500, { erro: message });
  }
}
