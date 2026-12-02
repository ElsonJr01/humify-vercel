/* =========================================================
   HUMIFY — BASE DE CONHECIMENTO DAS MATÉRIAS (EC-2024)
   Somente dados: usado pelo assistente (assistente.js).
   Para mudar um texto do bot, edite aqui.
   ========================================================= */
'use strict';

const DISCIPLINAS = {
  estrutura: {
    nome: 'Estrutura de Dados',
    busca: /estrutura|vetor|circular|buffer|struct|registro/,
    curto: 'como as leituras são organizadas e guardadas.',
    resumo: 'Cada medição vira um registro e o histórico fica em um vetor circular, que mantém só as últimas leituras sem consumir memória continuamente.',
    assuntos: [
      'Registro ambiental (struct) com umidade, temperatura, horário e estado',
      'Vetor circular: sobrescreve a leitura mais antiga quando enche',
      'Filas (FIFO) que passam dados entre as tarefas do ESP32',
      'Histórico de até 100 leituras no painel e a tabela do banco'
    ],
    onde: [
      'Firmware, Model.h: RegistroAmbiental e VetorCircular (60 posições)',
      'Firmware, Controller.h: historico.push() protegido por mutex; filas qSensor, qView e qNet',
      'Painel, app.js: Model.dados (limite MAX_HISTORY) e a tabela "Resumo das leituras"',
      'Banco, schema.sql: tabela leituras, consultada em ordem de data'
    ],
    aoVivo: c => `Agora o painel guarda ${c.total} leitura(s) no histórico (limite de 100).`
  },

  comunicacoes: {
    nome: 'Teoria das Comunicações',
    busca: /teoria das comunica|comunica[çc][õo]es|\badc\b|amostragem|quantiza|sinal anal[óo]gico/,
    curto: 'como o sinal do sensor vira dado e viaja.',
    resumo: 'O sensor gera um sinal elétrico analógico. O conversor ADC do ESP32 faz a amostragem e a quantização em 12 bits (0 a 4095); depois o valor é convertido, codificado em JSON e transmitido.',
    assuntos: [
      'Sinal analógico, amostragem a cada 2 segundos e quantização',
      'Conversão do valor do ADC em % de umidade (calibração de 2 pontos)',
      'Ruído no sinal e por que ele aparece nas leituras',
      'Codificação dos dados em JSON para transmissão digital'
    ],
    onde: [
      'Firmware, Controller.h: analogRead() com resolução de 12 bits em taskSensor',
      'Firmware, Model.h: adcParaPercentual() e constantes CAL_ADC_1/2 em Config.h',
      'Firmware, Network.h: montagem do JSON (campo adc enviado junto)',
      'Painel: gráficos que reconstroem o sinal ao longo do tempo'
    ],
    aoVivo: null
  },

  pds: {
    nome: 'Processamento Digital de Sinais (PDS)',
    busca: /\bpds\b|processamento digital|filtro digital/,
    curto: 'como suavizamos o ruído do sensor.',
    resumo: 'Um filtro de média móvel de 5 amostras suaviza a leitura bruta: M = (x1 + x2 + x3 + x4 + x5) / 5. Assim um pico isolado quase não muda o valor usado nas decisões.',
    assuntos: [
      'Filtro de média móvel e tamanho da janela',
      'Compromisso entre menos ruído e mais atraso na resposta',
      'Diferença entre leitura bruta e filtrada',
      'Por que decidimos usando o sinal filtrado'
    ],
    onde: [
      'Firmware, Model.h: classe MediaMovel (JANELA_FILTRO = 5 em Config.h)',
      'Firmware, Controller.h: taskProcess aplica filtro.add() à leitura bruta',
      'Painel, aba Umidade: linha cinza (bruta) contra linha verde (filtrada)',
      'Painel, Visão geral: cartões "Umidade bruta" e "Umidade filtrada"'
    ],
    aoVivo: c => (c.u && numeroValido(c.u.bruta) && numeroValido(c.u.filtrada))
      ? `Agora: bruta ${c.u.bruta.toFixed(1)} %, filtrada ${c.u.filtrada.toFixed(1)} % (diferença de ${Math.abs(c.u.bruta - c.u.filtrada).toFixed(1)} ponto(s) percentual).`
      : null
  },

  redes: {
    nome: 'Redes de Computadores',
    busca: /\bredes?\b|wi-?fi|http|\bapi\b|servidor|protocolo|supabase/,
    curto: 'como os dados chegam ao servidor.',
    resumo: 'O ESP32 conecta no Wi-Fi e envia as leituras por HTTP POST (com TLS) para uma API na Vercel. A API autentica a chave, grava no banco e o painel consulta os dados por HTTP GET.',
    assuntos: [
      'Modelo cliente-servidor e requisições HTTP (POST e GET)',
      'Autenticação por chave no cabeçalho x-api-key',
      'Códigos de resposta: 201 (criado), 401 (chave inválida), 502 (erro no banco)',
      'Falhas de rede: reconexão do Wi-Fi e aviso de "sem sinal"'
    ],
    onde: [
      'Firmware, Network.h: Wi-Fi, reconexão e HTTP POST (WiFiClientSecure)',
      'API, data.js: rotas POST e GET e comunicação com o Supabase',
      'Painel, app.js: fetch("/api/data") a cada 5 s (POLL_INTERVAL)',
      'Painel: avisos "Falha de conexão" e "Sem sinal recente" (mais de 30 s)'
    ],
    aoVivo: c => c.erro
      ? `Atenção: a última consulta à API falhou (${c.erro}).`
      : (c.u ? `A última leitura chegou às ${new Date(c.u.ts).toLocaleTimeString('pt-BR')}.` : null)
  },

  embarcados: {
    nome: 'Sistemas Embarcados',
    busca: /embarcad|freertos|rtos|esp32|microcontrolador|tarefas?\b|\bfilas?\b|mutex/,
    curto: 'o ESP32 e as tarefas concorrentes.',
    resumo: 'O ESP32 roda o FreeRTOS com quatro tarefas concorrentes (sensores, processamento, rede e saídas), que trocam dados por filas e dividem o histórico com um mutex.',
    assuntos: [
      'Tarefas, prioridades e núcleos do ESP32',
      'Filas e mutex para comunicação segura entre tarefas',
      'Periféricos: ADC, DHT22, display OLED, LEDs, buzzer e saída da bomba',
      'Arquitetura MVC do firmware e monitor serial'
    ],
    onde: [
      'Firmware, Controller.h: taskSensor, taskProcess, taskNet e taskView',
      'Firmware, Controller.h: xQueueCreate, xQueueOverwrite e xSemaphoreCreateMutex',
      'Firmware, View.h: OLED, LEDs e buzzer; Config.h: mapa de pinos',
      'Evidência: Monitor Serial com os valores periódicos'
    ],
    aoVivo: null
  },

  controle: {
    nome: 'Sistemas de Controle I',
    busca: /controle|hister|realimenta|malha/,
    curto: 'realimentação, erro e histerese.',
    resumo: 'É um controle em malha fechada: o sensor mede (y), o sistema compara com a referência (r) e calcula o erro e = r − y. A histerese liga a bomba abaixo de 65 % e só desliga acima de 75 %, evitando liga e desliga repetido.',
    assuntos: [
      'Diagrama de blocos: controlador, irrigação e sensores na realimentação',
      'Erro e(t) = r(t) − y(t) e referência de umidade',
      'Histerese e trava de segurança de tempo da bomba',
      'Classificação Normal, Atenção e Crítico'
    ],
    onde: [
      'Firmware, Controller.h: ControladorHisterese (BOMBA_LIGA, BOMBA_DESLIGA, BOMBA_MAX_MS)',
      'Firmware, Controller.h: classifica() define o nível de alerta',
      'Firmware, View.h: LEDs e buzzer respondem ao nível',
      'Painel: cartão "Bomba de água" e faixa de status (a bomba é opcional e vem desabilitada)'
    ],
    aoVivo: c => (c.u && numeroValido(c.u.filtrada))
      ? `Agora: umidade filtrada ${c.u.filtrada.toFixed(1)} %, referência 75 %, erro e = ${(75 - c.u.filtrada).toFixed(1)} ponto(s); bomba ${c.u.bomba ? 'ligada' : 'desligada'}.`
      : null
  }
};
