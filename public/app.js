// MVC no front-end: Model (dados) / View (DOM) / Controller (laço)
const NOMES = ['Normal', 'Atenção', 'Crítico'];
const DICAS = [
  'O substrato deve ficar úmido, mas nunca encharcado: excesso de água reduz a aeração.',
  'Evite a composteira no sol direto. Sombra e ventilação ajudam.',
  'Evite carnes, laticínios, frituras e muito cítrico nos resíduos.',
  'Minhocas fazem galerias que aumentam aeração e infiltração de água no solo.',
  'Calibre o sensor com o seu substrato: matéria orgânica não lê igual ao solo comum.',
  'Eisenia fetida é a minhoca-californiana, muito usada em humifyostagem. Nunca solte no ambiente natural.',
  'Referências: Embrapa e Steffen et al. (2013).'];
const DICA_ESTADO = ['Tudo certo por aqui! 🌱',
  'Atenção: umidade se aproximando do limite. Verifique o substrato.',
  'Alerta! Umidade crítica. Inspecione a composteira agora.'];

class Model {
  constructor() { this.dados = []; }
  async carregar() {
    if (location.search.includes('demo')) { this.dados = this.demo(); return; }
    try { this.dados = await (await fetch('/api/data')).json(); } catch { /* mantém */ }
  }
  demo() { // dados simulados (só com ?demo)
    const n = this.dados.length, bruta = 50 + 25 * Math.sin(n / 6) + (Math.random() - .5) * 10;
    const fil = (this.dados.slice(-4).reduce((a, d) => a + d.bruta, 0) + bruta) / (Math.min(n, 4) + 1);
    const est = fil < 30 ? 2 : fil < 45 ? 1 : 0;
    return [...this.dados, { bruta, filtrada: fil, temp: 25 + Math.random(), ar: 70, estado: est, bomba: 0, ts: Date.now() }].slice(-60);
  }
  get ultimo() { return this.dados[this.dados.length - 1]; }
}

class View {
  constructor() {
    this.$ = id => document.getElementById(id);
    this.chart = new Chart(this.$('grafico'), { type: 'line',
      data: { labels: [], datasets: [
        { label: 'Bruta (%)', data: [], borderColor: '#999', pointRadius: 0 },
        { label: 'Filtrada (%)', data: [], borderColor: '#2e8b57', pointRadius: 0, borderWidth: 3 }] },
      options: { animation: false, scales: { y: { min: 0, max: 100 } } } });
    const w = '<svg class="worm" viewBox="0 0 90 30"><path d="M5 20 Q25 0 45 18 T85 12" fill="none" stroke="#e58f8f" stroke-width="9" stroke-linecap="round"/><circle cx="85" cy="12" r="2" fill="#000"/></svg>';
    this.$('mundo').innerHTML = w + w;
  }
  render(m) {
    const u = m.ultimo; if (!u) return;
    this.$('v-fil').textContent = u.filtrada.toFixed(1) + ' %';
    this.$('v-bru').textContent = u.bruta.toFixed(1) + ' %';
    this.$('v-tmp').textContent = u.temp < 0 ? 'falha' : u.temp.toFixed(1) + ' °C';
    this.$('v-ar').textContent = u.ar < 0 ? 'falha' : u.ar.toFixed(0) + ' %';
    this.$('v-bomba').textContent = u.bomba ? 'Ligada' : 'Desligada';
    this.$('v-ts').textContent = new Date(u.ts).toLocaleTimeString('pt-BR');
    const b = this.$('badge'); b.textContent = NOMES[u.estado]; b.className = 'badge s' + u.estado;
    document.body.className = 's' + u.estado;
    const c = this.chart.data;
    c.labels = m.dados.map(d => new Date(d.ts).toLocaleTimeString('pt-BR'));
    c.datasets[0].data = m.dados.map(d => d.bruta);
    c.datasets[1].data = m.dados.map(d => d.filtrada);
    this.chart.update();
  }
  bot(txt) { this.$('bot-msg').textContent = txt; }
}

class Controller {
  constructor() { this.m = new Model(); this.v = new View(); this.i = 0;
    document.getElementById('bot-btn').onclick = () => this.v.bot(DICAS[this.i++ % DICAS.length]);
    this.ciclo(); setInterval(() => this.ciclo(), 3000); }
  async ciclo() {
    await this.m.carregar(); this.v.render(this.m);
    if (this.m.ultimo && this.m.ultimo.estado > 0) this.v.bot(DICA_ESTADO[this.m.ultimo.estado]);
  }
}
new Controller();
