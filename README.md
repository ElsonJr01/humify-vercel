# Humify – Vercel (API + Dashboard)
- `api/data.js`: POST (ESP32) e GET (painel). Variável `API_KEY` obrigatória.
- `public/`: painel. Troque `public/logo.svg` pela sua logo (ou mude o `src` no `index.html`).
- Teste sem hardware: `/?demo`
- Persistência opcional: Upstash Redis (Vercel > Storage). Sem ele, o histórico fica em memória.
