// MVC no front-end: Model (dados) / View (DOM e gráficos) / Controller (laço)
const NOMES = ['Normal', 'Atenção', 'Crítico'];
const IDEAL = { temp: [20, 25], umid: [70, 85] };   // ver referências no painel "Guia"
const ACEITAVEL_TEMP = [15, 30];
const DICAS = [
  'O substrato deve ficar úmido como uma esponja torcida, nunca encharcado.',
  'Evite sol direto. Sombra e ventilação ajudam.',
  'Evite carnes, laticínios, frituras e muito cítrico nos resíduos.',
  'Minhocas fazem galerias que aumentam aeração e infiltração de água no solo.',
  'Calibre o sensor com o seu substrato: matéria orgânica não lê igual ao solo comum.',
  'Eisenia fetida é a minhoca-californiana. Nunca solte no ambiente natural.',
  'Referências: Embrapa e Steffen et al. (2013). Veja a aba Guia.'];

class Model {
  constructor() { this.dados = []; }
  async carregar() {
    if (location.search.includes('demo')) { this.dados = this.demo(); return; }
    try { this.dados = await (await fetch('/api/data')).json(); } catch { /* mantém */ }
  }
  demo() {
    const n = this.dados.length, bruta = 72 + 14 * Math.sin(n / 6) + (Math.random() - .5) * 8;
    const fil = (this.dados.slice(-4).reduce((a, d) => a + d.bruta, 0) + bruta) / (Math.min(n, 4) + 1);
    const temp = 23 + 5 * Math.sin(n / 9) + Math.random();
    return [...this.dados, { bruta, filtrada: fil, temp, ar: 70, estado: fil < 60 ? 2 : fil < 70 ? 1 : 0, bomba: 0, ts: Date.now() }].slice(-60);
  }
  get ultimo() { return this.dados[this.dados.length - 1]; }
  resumo(campo) {
    const v = this.dados.map(d => d[campo]).filter(x => x >= 0);
    if (!v.length) return null;
    return { min: Math.min(...v), max: Math.max(...v), med: v.reduce((a, b) => a + b) / v.length };
  }
}

class View {
  constructor() {
    this.$ = id => document.getElementById(id);
    this.gU = this.grafico('g-umid', 'Umidade bruta (%)', 'Umidade filtrada (%)', IDEAL.umid, 'Faixa ideal 70–85 %', [0, 100]);
    this.gT = this.grafico('g-temp', 'Temperatura (°C)', null, IDEAL.temp, 'Faixa ideal 20–25 °C', [10, 35]);
    const w = '<svg class="worm" viewBox="0 0 90 30"><path d="M5 20 Q25 0 45 18 T85 12" fill="none" stroke="#e58f8f" stroke-width="9" stroke-linecap="round"/><circle cx="85" cy="12" r="2" fill="#000"/></svg>';
    this.$('mundo').innerHTML = w + w;
  }
  grafico(id, nomeA, nomeB, [min, max], nomeFaixa, [ymin, ymax]) {
    const ds = [{ label: nomeA, data: [], borderColor: nomeB ? '#999' : '#2e8b57', borderWidth: nomeB ? 2 : 3, pointRadius: 0, order: 1 }];
    if (nomeB) ds.push({ label: nomeB, data: [], borderColor: '#2e8b57', borderWidth: 3, pointRadius: 0, order: 1 });
    const i = ds.length;
    ds.push({ label: 'max', data: [], borderWidth: 0, pointRadius: 0, order: 3 },
            { label: nomeFaixa, data: [], borderWidth: 0, pointRadius: 0, fill: '-1', backgroundColor: 'rgba(46,139,87,.25)', order: 3 });
    return new Chart(this.$(id), { type: 'line', data: { labels: [], datasets: ds },
      options: { animation: false, scales: { y: { suggestedMin: ymin, suggestedMax: ymax } },
        plugins: { legend: { labels: { filter: it => it.text !== 'max' } } } }, _band: [min, max], _i: i });
  }
  atualizaGrafico(g, labels, series, [min, max]) {
    const d = g.data; d.labels = labels;
    series.forEach((s, k) => d.datasets[k].data = s);
    const n = series.length;
    d.datasets[n].data = labels.map(() => max); d.datasets[n + 1].data = labels.map(() => min);
    g.update();
  }
  render(m) {
    const u = m.ultimo; if (!u) return;
    const f = (x, s, c = 1) => (x < 0 || x == null) ? 'falha' : x.toFixed(c) + s;
    this.$('v-fil').textContent = f(u.filtrada, ' %'); this.$('v-bru').textContent = f(u.bruta, ' %');
    this.$('v-tmp').textContent = f(u.temp, ' °C'); this.$('v-ar').textContent = f(u.ar, ' %', 0);
    this.$('v-bomba').textContent = u.bomba ? 'Ligada' : 'Desligada';
    this.$('v-ts').textContent = new Date(u.ts).toLocaleTimeString('pt-BR');
    const st = this.status(u);
    const b = this.$('badge'); b.textContent = st.rotulo; b.className = 'badge s' + st.nivel;
    const bn = this.$('banner'); bn.textContent = st.msg; bn.className = 'banner s' + st.nivel;
    document.body.className = 's' + st.nivel;
    const lin = (nome, r, un) => r ? `<tr><td>${nome}</td><td>${r.min.toFixed(1)}</td><td>${r.med.toFixed(1)}</td><td>${r.max.toFixed(1)}${un}</td></tr>` : '';
    this.$('resumo').innerHTML = '<tr><th></th><th>mín</th><th>média</th><th>máx</th></tr>' +
      lin('Umidade %', m.resumo('filtrada'), '') + lin('Temp. °C', m.resumo('temp'), '');
    const lb = m.dados.map(d => new Date(d.ts).toLocaleTimeString('pt-BR'));
    this.atualizaGrafico(this.gU, lb, [m.dados.map(d => d.bruta), m.dados.map(d => d.filtrada)], IDEAL.umid);
    this.atualizaGrafico(this.gT, lb, [m.dados.map(d => d.temp < 0 ? null : d.temp)], IDEAL.temp);
  }
  status(u) {
    if (Date.now() - u.ts > 30000) return { nivel: 1, rotulo: 'Sem sinal', msg: 'Sem dados recentes. Verifique se o equipamento está ligado e no Wi-Fi.' };
    const t = u.temp, [a, c] = ACEITAVEL_TEMP;
    if (u.estado === 2) return { nivel: 2, rotulo: 'Crítico', msg: 'Terra muito seca! Umedeça o substrato e inspecione a composteira.' };
    if (t >= 0 && (t < a || t > c)) return { nivel: 2, rotulo: 'Crítico', msg: `Temperatura de ${t.toFixed(1)} °C está fora da faixa tolerável. Proteja as minhocas.` };
    if (u.estado === 1) return { nivel: 1, rotulo: 'Atenção', msg: 'A terra está ficando seca. Verifique o substrato.' };
    if (u.filtrada > IDEAL.umid[1]) return { nivel: 1, rotulo: 'Atenção', msg: 'Substrato úmido demais: excesso de água reduz o ar. Deixe drenar.' };
    if (t >= 0 && (t < IDEAL.temp[0] || t > IDEAL.temp[1])) return { nivel: 1, rotulo: 'Atenção', msg: 'Temperatura fora da faixa ideal (20 a 25 °C), mas ainda tolerável.' };
    return { nivel: 0, rotulo: 'Normal', msg: 'Tudo certo! As minhocas estão em condições confortáveis. 🌱' };
  }
  bot(txt) { this.$('bot-msg').textContent = txt; }
}

class Controller {
  constructor() {
    this.m = new Model(); this.v = new View(); this.i = 0;
    document.getElementById('bot-btn').onclick = () => this.v.bot(DICAS[this.i++ % DICAS.length]);
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => this.aba(b.dataset.tab));
    this.aba(location.hash.slice(1) || 'visao');
    this.ciclo(); setInterval(() => this.ciclo(), 3000);
  }
  aba(id) {
    if (!document.getElementById(id)) id = 'visao';
    document.querySelectorAll('.painel').forEach(p => p.hidden = p.id !== id);
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id));
    history.replaceState(null, '', location.search + '#' + id);
    this.v.gU.resize(); this.v.gT.resize();
  }
  async ciclo() {
    await this.m.carregar(); this.v.render(this.m);
    const u = this.m.ultimo; if (u) { const s = this.v.status(u); if (s.nivel > 0) this.v.bot(s.msg); }
  }
}
new Controller();
