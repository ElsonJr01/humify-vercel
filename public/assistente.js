/* =========================================================
   HUMIFY — ASSISTENTE (CHAT)
   Depende de: disciplinas.js e das globais de app.js
   (IDEAL, numeroValido). Recebe o Model e a View do painel.
   ========================================================= */
'use strict';

class Assistente {
  constructor(model, view) {
    this.model = model;
    this.view = view;
    this.aberto = false;
    this.$ = id => document.getElementById(id);

    this.root = this.$('bot');
    this.launcher = this.$('bot-launcher');
    this.panel = this.$('bot-panel');
    this.mensagens = this.$('bot-messages');

    if (!this.root || !this.launcher || !this.panel || !this.mensagens) return;

    this.ligarEventos();
    this.boasVindas();
  }

  /* ---------- eventos ---------- */

  ligarEventos() {
    const form = this.$('bot-form');
    const input = this.$('bot-input');

    this.launcher.addEventListener('click', () => this.abrir());
    this.$('bot-minimize')?.addEventListener('click', () => this.fechar());

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && this.aberto) this.fechar();
    });

    form?.addEventListener('submit', event => {
      event.preventDefault();
      const texto = input.value.trim();
      if (!texto) return;
      input.value = '';
      this.perguntar(texto);
      input.focus();
    });

    this.panel.querySelectorAll('[data-group]').forEach(botao => {
      botao.addEventListener('click', () => this.mostrarGrupo(botao.dataset.group));
    });

    this.$('bot-menu')?.addEventListener('click', event => {
      const botao = event.target.closest('[data-question]');
      if (botao) this.perguntar(botao.dataset.question);
    });

    this.panel.hidden = true;
    this.launcher.hidden = false;
  }

  /* ---------- abrir, fechar e abas ---------- */

  abrir() {
    this.aberto = true;
    this.root.classList.add('is-open');
    this.panel.hidden = false;
    this.launcher.hidden = true;
    this.launcher.classList.remove('has-alert');
    this.launcher.setAttribute('aria-expanded', 'true');

    // No celular, não focamos o campo para o teclado não cobrir a conversa
    if (window.matchMedia('(hover: hover)').matches) this.$('bot-input')?.focus();
  }

  fechar() {
    this.aberto = false;
    this.root.classList.remove('is-open');
    this.panel.hidden = true;
    this.launcher.hidden = false;
    this.launcher.setAttribute('aria-expanded', 'false');
    this.launcher.focus();
  }

  mostrarGrupo(grupo) {
    this.panel.querySelectorAll('[data-group]').forEach(botao => {
      botao.setAttribute('aria-selected', String(botao.dataset.group === grupo));
    });
    this.panel.querySelectorAll('[data-group-panel]').forEach(area => {
      area.hidden = area.dataset.groupPanel !== grupo;
    });
  }

  // Botões laterais da página ("Receber orientação" e "Entender meus dados")
  abrirTopico(topico) {
    this.abrir();
    this.mostrarGrupo('dados');

    if (topico === 'jornada') {
      this.resposta('Vamos fazer uma verificação guiada. Primeiro, observe a umidade filtrada. Depois vamos interpretar a temperatura e pensar nos cuidados necessários.');
    } else if (topico === 'dados') {
      this.resposta(this.resumoAtual());
    }
  }

  /* ---------- mensagens ---------- */

  boasVindas() {
    this.resposta([
      '# Olá! Eu sou o Humify.',
      'Posso ajudar com dois tipos de assunto:',
      '• Composteira: umidade, temperatura, bomba, faixa ideal e cuidados',
      '• Matérias do projeto: Estrutura de Dados, Teoria das Comunicações, PDS, Redes, Sistemas Embarcados e Controle I',
      'Escolha uma opção abaixo ou escreva sua pergunta.'
    ].join('\n'));
  }

  perguntar(texto) {
    this.mensagem(texto, 'user-message');
    window.setTimeout(() => this.resposta(this.responder(texto)), 250);
  }

  resposta(texto) {
    this.mensagem(texto, 'bot-message');
  }

  mensagem(texto, tipo) {
    const balao = document.createElement('div');
    balao.className = `chat-message ${tipo}`;
    balao.appendChild(this.renderizar(texto));
    this.mensagens.appendChild(balao);
    this.mensagens.scrollTop = this.mensagens.scrollHeight;
  }

  // Formato simples: "# título", "## subtítulo", "• item" e texto comum
  renderizar(texto) {
    const fragmento = document.createDocumentFragment();
    let lista = null;

    texto.split('\n').forEach(linha => {
      if (!linha.trim()) { lista = null; return; }

      if (linha.startsWith('• ')) {
        if (!lista) {
          lista = document.createElement('ul');
          fragmento.appendChild(lista);
        }
        const item = document.createElement('li');
        item.textContent = linha.slice(2);
        lista.appendChild(item);
        return;
      }

      lista = null;
      const p = document.createElement('p');

      if (linha.startsWith('## ')) {
        p.className = 'msg-sub';
        p.textContent = linha.slice(3);
      } else if (linha.startsWith('# ')) {
        p.className = 'msg-title';
        p.textContent = linha.slice(2);
      } else {
        p.textContent = linha;
      }

      fragmento.appendChild(p);
    });

    return fragmento;
  }

  /* ---------- respostas ---------- */

  resumoAtual() {
    const u = this.model.ultimo;

    if (!u) {
      return 'Ainda não recebi uma leitura válida do equipamento. Assim que os dados chegarem, poderei interpretar a umidade e a temperatura com você. Se estiver testando a interface, acrescente ?demo ao endereço para visualizar dados demonstrativos.';
    }

    const umid = numeroValido(u.filtrada) ? `${u.filtrada.toFixed(1)}%` : 'indisponível';
    const temp = numeroValido(u.temp) ? `${u.temp.toFixed(1)} °C` : 'indisponível';
    const st = this.view.status(u, this.model.erro);

    return `A leitura mais recente indica umidade filtrada de ${umid} e temperatura de ${temp}. A situação do painel é: ${st.rotulo.toLowerCase()}. ${st.msg}`;
  }

  buscarDisciplina(q) {
    return Object.values(DISCIPLINAS).find(d => d.busca.test(q));
  }

  textoDisciplina(d) {
    const contexto = { u: this.model.ultimo, total: this.model.dados.length, erro: this.model.erro };
    const aoVivo = d.aoVivo ? d.aoVivo(contexto) : null;

    return [
      `# ${d.nome}`,
      d.resumo,
      aoVivo || '',
      '## Assuntos que posso explicar',
      ...d.assuntos.map(item => `• ${item}`),
      '## Onde aparece no sistema',
      ...d.onde.map(item => `• ${item}`)
    ].join('\n');
  }

  visaoMaterias() {
    return [
      '# Matérias abordadas no Humify',
      'O projeto integra seis disciplinas. Toque em uma delas na aba Matérias ou pergunte pelo nome:',
      ...Object.values(DISCIPLINAS).map(d => `• ${d.nome}: ${d.curto}`)
    ].join('\n');
  }

  responder(mensagem) {
    const q = mensagem.toLocaleLowerCase('pt-BR');
    const u = this.model.ultimo;

    const disciplina = this.buscarDisciplina(q);
    if (disciplina) return this.textoDisciplina(disciplina);

    if (/mat[ée]ria|disciplina|assunto|ec-2024|o que (voc[êe] )?(sabe|responde)/.test(q)) {
      return this.visaoMaterias();
    }

    if (/ideal|faixa|70|85|refer[êe]ncia/.test(q)) {
      return 'Para a umidade do substrato, o painel destaca a faixa de 70 a 85%. Abaixo de 70%, avalie se o material está ressecando. Acima de 85%, verifique excesso de água e drenagem. Para temperatura, a faixa de referência é de 20 a 25 °C. Essas faixas acompanham a literatura, mas devem ser consideradas junto com a avaliação física do material.';
    }

    if (/filtro|m[ée]dia|bruta|filtrad/.test(q)) {
      return 'A linha cinza é a leitura bruta, recebida direto do sensor. A linha verde é a leitura filtrada pela média móvel: o sistema calcula a média das medições recentes, o que reduz o efeito de picos isolados e deixa a tendência mais clara, com um pequeno atraso diante de mudanças rápidas. Esse assunto faz parte de PDS: veja a aba Matérias.';
    }

    if (/umidade|[úu]mid|seco|molhad|[áa]gua/.test(q)) {
      if (!u || !numeroValido(u.filtrada)) {
        return 'Ainda não tenho uma leitura válida de umidade. Confira se o equipamento está enviando dados. Para experimentar a conversa sem o sensor, abra o painel acrescentando ?demo ao endereço.';
      }

      const v = u.filtrada.toFixed(1);

      if (u.filtrada < IDEAL.umid[0]) {
        return `A umidade filtrada está em ${v}%, abaixo da faixa de 70 a 85%. Verifique o substrato e, se ele também estiver seco ao toque, umedeça gradualmente, sem adicionar muita água de uma só vez.`;
      }

      if (u.filtrada > IDEAL.umid[1]) {
        return `A umidade filtrada está em ${v}%, acima da faixa de 70 a 85%. Confira se há água acumulada e se a drenagem está funcionando antes de acrescentar mais água.`;
      }

      return `A umidade filtrada está em ${v}%, dentro da faixa de 70 a 85%. Continue acompanhando a tendência, pois uma leitura isolada não representa todo o substrato.`;
    }

    if (/temperatura|calor|frio|quente/.test(q)) {
      if (!u || !numeroValido(u.temp)) {
        return 'Ainda não recebi uma temperatura válida. Verifique o sensor e a conexão do equipamento.';
      }

      const t = u.temp;
      const situacao = t < IDEAL.temp[0]
        ? 'Está abaixo da referência; observe se o ambiente está muito frio.'
        : t > IDEAL.temp[1]
          ? 'Está acima da referência; proteja a composteira do sol e observe a ventilação.'
          : 'Está dentro da faixa de referência.';

      return `A temperatura registrada é ${t.toFixed(1)} °C. A faixa de referência é de 20 a 25 °C. ${situacao}`;
    }

    if (/bomba/.test(q)) {
      return u
        ? `A última leitura informa: bomba ${u.bomba ? 'ligada' : 'desligada'}. Esse é o estado enviado pelo equipamento e não significa que seja preciso ligar ou desligar algo manualmente. Para entender a lógica, veja Sistemas de Controle I na aba Matérias.`
        : 'Ainda não recebi o estado da bomba. Quando o equipamento enviar uma leitura válida, poderei informar.';
    }

    if (/cuid|composteira|minhoca|alimento|substrato|dica/.test(q)) {
      return 'Cuidados básicos: mantenha o substrato úmido como uma esponja torcida, sem encharcar; proteja a composteira do sol direto; garanta ventilação e drenagem; evite carnes, laticínios e frituras; e observe o material antes de corrigir a umidade.';
    }

    if (/(^|\s)(oi|ol[áa]|ajuda|bom dia|boa tarde|boa noite)(\s|[!?.,]|$)/.test(q)) {
      return `Olá! ${this.resumoAtual()} Você também pode me perguntar sobre as matérias do projeto.`;
    }

    return `Posso ajudar com umidade, temperatura, bomba, faixa ideal, cuidados e com as matérias do projeto (Estrutura de Dados, Teoria das Comunicações, PDS, Redes, Sistemas Embarcados e Controle I). ${this.resumoAtual()}`;
  }
}
