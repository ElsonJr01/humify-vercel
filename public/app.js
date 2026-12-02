// Humify — painel de monitoramento. Organização: Model (dados), View (interface) e Controller (atualização).
const IDEAL = { temp: [20, 25], umid: [70, 85] };
const ACEITAVEL_TEMP = [15, 30];
const POLL_INTERVAL = 5000;
const MAX_HISTORY = 100;


function numeroValido(value) { return value !== null && value !== undefined && Number.isFinite(Number(value)); }
function normalizarLeitura(row) {
  if (!row || typeof row !== 'object') return null;
  const ts = Number(row.ts ?? (row.created_at ? Date.parse(row.created_at) : NaN));
  if (!Number.isFinite(ts)) return null;
  const toNum = key => numeroValido(row[key]) ? Number(row[key]) : null;
  return { bruta: toNum('bruta'), filtrada: toNum('filtrada'), temp: toNum('temp'), ar: toNum('ar'), estado: toNum('estado'), bomba: Boolean(row.bomba), ts };
}

class Model {
  constructor() { this.dados = []; this.erro = null; this.ultimaBusca = 0; }
  async carregar() {
    if (new URLSearchParams(location.search).has('demo')) { this.dados = this.demo(); this.erro = null; return; }
    try {
      const response = await fetch('/api/data', { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Servidor respondeu ${response.status}`);
      const payload = await response.json();
      if (!Array.isArray(payload)) throw new Error('Formato de dados inválido');
      this.dados = payload.map(normalizarLeitura).filter(Boolean).slice(-MAX_HISTORY);
      this.erro = null;
      this.ultimaBusca = Date.now();
    } catch (error) { this.erro = error.message || 'Não foi possível carregar os dados'; }
  }
  demo() {
    const n = this.dados.length;
    const bruta = Math.max(0, Math.min(100, 72 + 14 * Math.sin(n / 6) + (Math.random() - .5) * 8));
    const janela = [...this.dados.slice(-4).map(d => d.bruta).filter(numeroValido), bruta];
    const filtrada = janela.reduce((sum, value) => sum + value, 0) / janela.length;
    const temp = 23 + 5 * Math.sin(n / 9) + Math.random();
    const estado = filtrada < 60 ? 2 : filtrada < 70 ? 1 : 0;
    this.dados = [...this.dados, { bruta, filtrada, temp, ar: 70, estado, bomba: false, ts: Date.now() }].slice(-MAX_HISTORY);
  }
  get ultimo() { return this.dados.at(-1) || null; }
  resumo(campo) {
    const values = this.dados.map(d => d[campo]).filter(numeroValido);
    if (!values.length) return null;
    return { min: Math.min(...values), max: Math.max(...values), med: values.reduce((a,b) => a+b, 0) / values.length };
  }
}

class View {
  constructor() {
    this.$ = id => document.getElementById(id);
    this.gU = typeof Chart !== 'undefined' ? this.criarGrafico('g-umid', true, IDEAL.umid, [0, 100], 'Umidade (%)') : null;
    this.gT = typeof Chart !== 'undefined' ? this.criarGrafico('g-temp', false, IDEAL.temp, [10, 35], 'Temperatura (°C)') : null;
  }
  criarGrafico(id, duasSeries, faixa, limites, eixo) {
    const datasets = [];
    if (duasSeries) datasets.push({ label: 'Leitura bruta', data: [], borderColor: '#929292', borderWidth: 1.8, pointRadius: 0, tension: .18, spanGaps: true });
    datasets.push({ label: duasSeries ? 'Leitura filtrada' : 'Temperatura', data: [], borderColor: '#2e8b57', backgroundColor: 'rgba(46,139,87,.10)', borderWidth: 3, pointRadius: 0, tension: .25, spanGaps: true });
    datasets.push({ label: 'Limite superior', data: [], borderWidth: 0, pointRadius: 0, pointHitRadius: 0 });
    datasets.push({ label: 'Faixa de referência', data: [], borderWidth: 0, pointRadius: 0, pointHitRadius: 0, fill: '-1', backgroundColor: 'rgba(120,169,135,.22)' });
    return new Chart(this.$(id), { type: 'line', data: { labels: [], datasets }, options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0, color: '#806e65' } }, y: { min: limites[0], max: limites[1], title: { display: true, text: eixo, color: '#806e65' }, grid: { color: 'rgba(132,72,46,.09)' }, ticks: { color: '#806e65' } } },
      plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, padding: 18, color: '#60331f', filter: item => item.text !== 'Limite superior' && item.text !== 'Faixa de referência' } }, tooltip: { callbacks: { label: context => `${context.dataset.label}: ${Number(context.parsed.y).toFixed(1)}${duasSeries || id === 'g-temp' ? (duasSeries ? ' %' : ' °C') : ''}` } } }
    }, _faixa: faixa, _duas: duasSeries });
  }
  atualizaGrafico(chart, dados) {
    const labels = dados.map(d => new Date(d.ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    chart.data.labels = labels;
    const values = chart._duas ? [dados.map(d => d.bruta), dados.map(d => d.filtrada)] : [dados.map(d => d.temp)];
    values.forEach((serie, i) => { chart.data.datasets[i].data = serie; });
    const offset = values.length, [min, max] = chart._faixa;
    chart.data.datasets[offset].data = labels.map(() => max);
    chart.data.datasets[offset + 1].data = labels.map(() => min);
    chart.update('none');
  }
  status(u, erro) {
    if (erro) return { nivel: 1, rotulo: 'Falha de conexão', msg: `Não foi possível atualizar os dados: ${erro}. Verifique a API e a conexão do equipamento.` };
    if (!u) return { nivel: 1, rotulo: 'Sem dados', msg: 'Aguardando dados válidos. Verifique se o equipamento está enviando as leituras.' };
    if (Date.now() - u.ts > 30000) return { nivel: 1, rotulo: 'Sem sinal recente', msg: 'A última leitura está desatualizada. Verifique a alimentação e a conexão do equipamento.' };
    const t = u.temp;
    if (u.estado === 2 || (numeroValido(u.filtrada) && u.filtrada < 60)) return { nivel: 2, rotulo: 'Crítico', msg: 'A umidade está muito baixa. Verifique o substrato e faça a correção de forma gradual.' };
    if (numeroValido(t) && (t < ACEITAVEL_TEMP[0] || t > ACEITAVEL_TEMP[1])) return { nivel: 2, rotulo: 'Crítico', msg: `A temperatura de ${t.toFixed(1)} °C está fora da faixa tolerável adotada. Verifique o ambiente.` };
    if (u.estado === 1 || (numeroValido(u.filtrada) && u.filtrada < IDEAL.umid[0])) return { nivel: 1, rotulo: 'Atenção', msg: 'A umidade está abaixo da faixa ideal. Acompanhe o substrato e avalie a necessidade de umedecer.' };
    if (numeroValido(u.filtrada) && u.filtrada > IDEAL.umid[1]) return { nivel: 1, rotulo: 'Atenção', msg: 'A umidade está acima da faixa ideal. Verifique a drenagem e evite excesso de água.' };
    if (numeroValido(t) && (t < IDEAL.temp[0] || t > IDEAL.temp[1])) return { nivel: 1, rotulo: 'Atenção', msg: 'A temperatura está fora da faixa ideal de 20 a 25 °C, embora ainda esteja dentro da faixa tolerável configurada.' };
    return { nivel: 0, rotulo: 'Condições adequadas', msg: 'Os parâmetros monitorados estão dentro das faixas de referência.' };
  }
  render(model) {
    const u = model.ultimo;
    const format = (value, suffix = '', digits = 1) => numeroValido(value) ? `${Number(value).toFixed(digits)}${suffix}` : 'Indisponível';
    if (u) {
      this.$('v-fil').textContent = format(u.filtrada, ' %'); this.$('v-bru').textContent = format(u.bruta, ' %');
      this.$('v-tmp').textContent = format(u.temp, ' °C'); this.$('v-ar').textContent = format(u.ar, ' %', 0);
      this.$('v-bomba').textContent = u.bomba ? 'Ligada' : 'Desligada';
      this.$('v-ts').textContent = new Date(u.ts).toLocaleTimeString('pt-BR');
      this.$('last-update').textContent = `Atualizado às ${new Date(u.ts).toLocaleTimeString('pt-BR')}`;
    }
    const st = this.status(u, model.erro);
    const badge = this.$('badge'); badge.textContent = st.rotulo; badge.className = `badge s${st.nivel}`;
    const banner = this.$('banner'); banner.textContent = st.msg; banner.className = `status-banner s${st.nivel}`;
    this.$('connection-dot').className = `connection-dot ${model.erro || !u || Date.now()-u.ts>30000 ? 'warning' : 'online'}`;
    const row = (name, result, suffix) => result ? `<tr><td>${name}</td><td>${result.min.toFixed(1)}${suffix}</td><td>${result.med.toFixed(1)}${suffix}</td><td>${result.max.toFixed(1)}${suffix}</td></tr>` : '';
    this.$('resumo').innerHTML = '<thead><tr><th>Métrica</th><th>Mínimo</th><th>Média</th><th>Máximo</th></tr></thead><tbody>' + row('Umidade filtrada', model.resumo('filtrada'), ' %') + row('Temperatura', model.resumo('temp'), ' °C') + '</tbody>';
    if (this.gU) this.atualizaGrafico(this.gU, model.dados);
    if (this.gT) this.atualizaGrafico(this.gT, model.dados);
    return st;
  }
}

class Controller {
  constructor() {
    this.model = new Model();
    this.view = new View();
    this.busy = false;
    this.chatStep = 1;
    this.chatOpened = false;
    this.bindChat();
    document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => this.aba(button.dataset.tab)));
    document.querySelectorAll('[data-open-chat]').forEach(button => button.addEventListener('click', () => {
      this.abrirChat();
      const topic = button.dataset.openChat;
      if (topic === 'jornada') this.respostaBot('Vamos fazer uma verificação guiada. Primeiro, observe a umidade filtrada. Depois vamos interpretar a temperatura e pensar nos cuidados necessários.');
      if (topic === 'dados') this.respostaBot(this.resumoAtual());
    }));
    this.aba(location.hash.slice(1) || 'visao');
    this.iniciarBoot();
    this.ciclo();
    this.timer = setInterval(() => this.ciclo(), POLL_INTERVAL);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.ciclo(); });
  }

  iniciarBoot() {
    const boot = this.view.$('boot'), app = this.view.$('app');
    window.setTimeout(() => {
      boot.classList.add('is-hidden');
      app.classList.add('is-ready');
      app.setAttribute('aria-hidden', 'false');
    }, 1100);
  }

  aba(id) {
    if (!document.getElementById(id)) id = 'visao';
    document.querySelectorAll('.painel').forEach(panel => { panel.hidden = panel.id !== id; });
    document.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tab === id)));
    history.replaceState(null, '', `${location.pathname}${location.search}#${id}`);
    requestAnimationFrame(() => {
      if (this.view.gU) this.view.gU.resize();
      if (this.view.gT) this.view.gT.resize();
    });
  }

  bindChat() {
    const launcher = this.view.$('bot-launcher');
    const panel = this.view.$('bot-panel');
    const minimize = this.view.$('bot-minimize');
    launcher.addEventListener('click', () => this.abrirChat());
    minimize.addEventListener('click', () => this.fecharChat());
    this.view.$('bot-form').addEventListener('submit', event => {
      event.preventDefault();
      const input = this.view.$('bot-input');
      const message = input.value.trim();
      if (!message) return;
      this.mensagemUsuario(message);
      input.value = '';
      this.processarPergunta(message);
    });
    this.view.$('bot-quick-replies').addEventListener('click', event => {
      const button = event.target.closest('[data-question]');
      if (!button) return;
      const message = button.dataset.question;
      this.mensagemUsuario(message);
      this.processarPergunta(message);
    });
    panel.hidden = true;
  }

  abrirChat() {
    this.chatOpened = true;
    this.view.$('bot-panel').hidden = false;
    this.view.$('bot-launcher').hidden = true;
    this.view.$('bot-launcher').setAttribute('aria-expanded', 'true');
    this.view.$('bot-input').focus();
  }

  fecharChat() {
    this.chatOpened = false;
    this.view.$('bot-panel').hidden = true;
    this.view.$('bot-launcher').hidden = false;
    this.view.$('bot-launcher').setAttribute('aria-expanded', 'false');
  }

  mensagemUsuario(text) {
    this.adicionarMensagem(text, 'user-message');
    this.chatStep = Math.min(3, this.chatStep + 1);
    this.atualizarJornada();
  }

  respostaBot(text) {
    this.adicionarMensagem(text, 'bot-message');
  }

  adicionarMensagem(text, type) {
    const container = this.view.$('bot-messages');
    const bubble = document.createElement('div');
    const paragraph = document.createElement('p');
    bubble.className = `chat-message ${type}`;
    paragraph.textContent = text;
    bubble.appendChild(paragraph);
    container.appendChild(bubble);
    container.scrollTop = container.scrollHeight;
  }

  atualizarJornada() {
    const current = this.chatStep;
    this.view.$('journey-progress-label').textContent = `Etapa ${current} de 3`;
    this.view.$('journey-progress-fill').style.width = `${(current / 3) * 100}%`;
    document.querySelectorAll('.journey-step').forEach((step, index) => {
      step.classList.toggle('is-current', index + 1 === current);
      step.classList.toggle('is-complete', index + 1 < current);
    });
  }

  resumoAtual() {
    const u = this.model.ultimo;
    if (!u) return 'Ainda não recebi uma leitura válida do equipamento. Assim que os dados chegarem, poderei interpretar a umidade e a temperatura com você. Se estiver testando a interface, acrescente ?demo ao endereço para visualizar dados demonstrativos.';
    const umid = numeroValido(u.filtrada) ? `${u.filtrada.toFixed(1)}%` : 'indisponível';
    const temp = numeroValido(u.temp) ? `${u.temp.toFixed(1)} °C` : 'indisponível';
    const st = this.view.status(u, this.model.erro);
    return `A leitura mais recente indica umidade filtrada de ${umid} e temperatura de ${temp}. A situação do painel é: ${st.rotulo.toLowerCase()}. ${st.msg}`;
  }

  processarPergunta(message) {
    const q = message.toLocaleLowerCase('pt-BR');
    const u = this.model.ultimo;
    let answer;

    if (/umidade|úmid|seco|molhad|água|agua/.test(q)) {
      if (!u || !numeroValido(u.filtrada)) {
        answer = 'Ainda não tenho uma leitura válida de umidade. Confira se o equipamento está enviando dados. Para experimentar a conversa sem o sensor, abra o endereço do painel acrescentando ?demo.';
      } else {
        const value = u.filtrada;
        if (value < IDEAL.umid[0]) answer = `A umidade filtrada está em ${value.toFixed(1)}%. A referência do painel é de 70 a 85%. O valor está abaixo dessa faixa. Verifique o substrato e, se ele também estiver seco ao toque, umedeça gradualmente. Evite adicionar muita água de uma só vez.`;
        else if (value > IDEAL.umid[1]) answer = `A umidade filtrada está em ${value.toFixed(1)}%, acima da referência de 70 a 85%. Confira se há água acumulada e se a drenagem está funcionando. Evite acrescentar água até entender a condição do substrato.`;
        else answer = `Ótimo: a umidade filtrada está em ${value.toFixed(1)}%, dentro da faixa de referência de 70 a 85%. Continue acompanhando a tendência, pois uma leitura isolada não representa todo o substrato.`;
      }
    } else if (/temperatura|calor|frio|quente/.test(q)) {
      if (!u || !numeroValido(u.temp)) answer = 'Ainda não recebi uma temperatura válida. Verifique o sensor e a conexão do equipamento.';
      else {
        const value = u.temp;
        answer = `A temperatura registrada é ${value.toFixed(1)} °C. O painel utiliza 20 a 25 °C como faixa de referência. ${value < 20 ? 'Está abaixo da referência; observe se o ambiente está muito frio.' : value > 25 ? 'Está acima da referência; mantenha a composteira protegida do sol e observe a ventilação.' : 'Está dentro da faixa de referência.'} Considere também as condições físicas do substrato.`;
      }
    } else if (/bomba/.test(q)) {
      answer = u ? `O estado informado pela última leitura é: bomba ${u.bomba ? 'ligada' : 'desligada'}. Essa informação mostra o estado recebido do equipamento; não significa, por si só, que seja necessário ligar ou desligar manualmente.` : 'Ainda não recebi o estado da bomba. Quando o equipamento enviar uma leitura válida, poderei informar o estado registrado.';
    } else if (/ideal|faixa|70|85|referência|referencia/.test(q)) {
      answer = 'Para a umidade do substrato, o painel destaca a faixa de 70 a 85%. Abaixo de 70%, avalie se o material está ressecando. Acima de 85%, verifique excesso de água e drenagem. Para temperatura, a faixa de referência configurada é de 20 a 25 °C. Essas faixas são referências de acompanhamento e devem ser consideradas junto com a avaliação física do material.';
    } else if (/filtro|média|media|bruta|filtrad/.test(q)) {
      answer = 'A linha cinza representa a leitura bruta, recebida diretamente do sensor. A linha verde representa a leitura filtrada pela média móvel: o sistema calcula a média de um conjunto de medições recentes. Isso reduz o efeito de picos isolados e deixa a tendência mais fácil de interpretar, mas pode gerar um pequeno atraso diante de mudanças rápidas.';
    } else if (/cuid|composteira|minhoca|alimento|substrato|dica/.test(q)) {
      answer = 'Vamos aos cuidados básicos: mantenha o substrato úmido como uma esponja torcida, sem encharcar; proteja a composteira do sol direto; mantenha ventilação e drenagem; evite carnes, laticínios e frituras; e observe o material antes de corrigir a umidade. Quer começar verificando a umidade ou a temperatura?';
    } else if (/ajuda|olá|ola|oi|bom dia|boa tarde/.test(q)) {
      answer = `Olá! ${this.resumoAtual()} Você também pode me perguntar sobre umidade, temperatura, bomba de água, faixa ideal ou filtro de média móvel.`;
    } else {
      answer = `Posso ajudar com umidade, temperatura, bomba de água, faixa ideal, leitura bruta e filtrada ou cuidados com o substrato. ${this.resumoAtual()}`;
    }

    window.setTimeout(() => this.respostaBot(answer), 250);
  }

  async ciclo() {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.model.carregar();
      const state = this.view.render(this.model);
      const u = this.model.ultimo;
      const fmt = (value, suffix) => numeroValido(value) ? `${Number(value).toFixed(1)}${suffix}` : '--';
      this.view.$('side-humidity').textContent = fmt(u?.filtrada, ' %');
      this.view.$('side-temperature').textContent = fmt(u?.temp, ' °C');
      this.view.$('side-pump').textContent = u ? (u.bomba ? 'Ligada' : 'Desligada') : '--';
      this.view.$('side-status').textContent = state.msg;
      if (state.nivel === 2 && !this.chatOpened) {
        this.view.$('bot-launcher').classList.add('has-alert');
      } else {
        this.view.$('bot-launcher').classList.remove('has-alert');
      }
    } finally {
      this.busy = false;
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const controller = new Controller();
  if (typeof Chart === 'undefined') {
    document.getElementById('banner').textContent = 'A biblioteca dos gráficos não foi carregada. Os indicadores continuam disponíveis; verifique sua conexão para visualizar os gráficos.';
    document.getElementById('badge').textContent = 'Gráficos indisponíveis';
  }
});
