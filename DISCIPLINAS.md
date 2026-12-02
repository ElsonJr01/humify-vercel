# Humify — onde cada matéria aparece no sistema

Lista de todos os pontos em que o sistema aborda as seis disciplinas da EC-2024. "Firmware" = pasta `humify-esp32/humify/`; "Painel" = `humify-vercel/public/`; "API" = `humify-vercel/api/data.js`.

## Mapa rápido

| Disciplina | Ideia em uma frase | Evidência para a comissão |
|---|---|---|
| Estrutura de Dados | Registros e vetor circular guardam o histórico | Tabela "Resumo das leituras" e linhas no Supabase |
| Teoria das Comunicações | Sinal analógico → amostragem → ADC 12 bits → JSON | Monitor Serial (campo `adc`) e gráficos |
| PDS | Média móvel de 5 amostras suaviza o ruído | Aba Umidade: linha cinza × linha verde |
| Redes de Computadores | Wi-Fi + HTTP POST/GET + API + banco | `POST -> 201` no Serial e dados no painel |
| Sistemas Embarcados | FreeRTOS com 4 tarefas, filas e mutex | Monitor Serial e OLED/LEDs/buzzer |
| Sistemas de Controle I | Erro e = r − y e histerese na bomba | Cartão "Bomba de água" e níveis Normal/Atenção/Crítico |

## 1. Estrutura de Dados

| Ponto | Onde | O que demonstra |
|---|---|---|
| Registro ambiental | Firmware, `Model.h`: `struct RegistroAmbiental` | Agrupa adc, umidade bruta e filtrada, temperatura, umidade do ar, tempo, nível e bomba |
| Vetor circular | Firmware, `Model.h`: `VetorCircular<T,N>` com `TAM_HISTORICO = 60` (`Config.h`) | Guarda as últimas 60 medições, sobrescrevendo a mais antiga |
| Uso do vetor | Firmware, `Controller.h`: `historico.push(r)` em `taskProcess`, protegido por mutex | Acesso seguro à estrutura por várias tarefas |
| Filas (FIFO) | Firmware, `Controller.h`: `qSensor`, `qView`, `qNet` | Transferência de dados entre tarefas |
| Histórico no painel | Painel, `app.js`: `Model.dados` limitado por `MAX_HISTORY` (100) | Lista ordenada por tempo, com descarte das mais antigas |
| Estatísticas | Painel, `app.js`: `Model.resumo()` e tabela da Visão geral | Mínimo, média e máximo sobre o histórico |
| Tabela do banco | `supabase/schema.sql`: tabela `leituras` e índice por data | Armazenamento persistente consultado por ordem de data |

## 2. Teoria das Comunicações

| Ponto | Onde | O que demonstra |
|---|---|---|
| Sinal analógico | Sensor capacitivo no GPIO34 (ligação na documentação) | O sensor produz uma tensão que varia com a umidade |
| Amostragem | Firmware, `taskSensor`: leitura a cada `PERIODO_LEITURA_MS` (2 s) | Sinal contínuo observado em instantes discretos |
| Quantização | Firmware, `Controller.h`: `analogReadResolution(12)` e `analogRead()` | Valores de 0 a 4095 (12 bits) |
| Conversão e representação | Firmware, `Model.h`: `adcParaPercentual()`; `Config.h`: `CAL_ADC_1/2`, `CAL_UMID_1/2` | Calibração de 2 pontos converte o código do ADC em % |
| Ruído | Aba Umidade: oscilações da linha bruta | Efeito do ruído e da interferência no sinal |
| Codificação e transmissão | Firmware, `Network.h`: JSON com `adc`, `bruta`, `filtrada`, `temp` etc. | Dados codificados em texto para transmissão digital |
| Reconstrução | Painel: gráficos de umidade e temperatura | O sinal reconstruído ao longo do tempo |

## 3. PDS (Processamento Digital de Sinais)

| Ponto | Onde | O que demonstra |
|---|---|---|
| Filtro de média móvel | Firmware, `Model.h`: classe `MediaMovel<N>` com `JANELA_FILTRO = 5` | M = (x1 + … + x5) / 5 |
| Aplicação do filtro | Firmware, `Controller.h`: `filtro.add(...)` em `taskProcess` | A decisão usa o sinal filtrado, não o bruto |
| Comparação dos sinais | Painel, aba Umidade: linha cinza (bruta) × linha verde (filtrada) | Redução de oscilações momentâneas |
| Cartões lado a lado | Painel, Visão geral: "Umidade bruta" e "Umidade filtrada" | Diferença numérica entre os dois sinais |
| Compromisso ruído × atraso | Texto explicativo da aba Umidade e resposta do bot | A filtragem reduz ruído, mas atrasa mudanças rápidas |

## 4. Redes de Computadores

| Ponto | Onde | O que demonstra |
|---|---|---|
| Conexão Wi-Fi | Firmware, `Network.h`: `Rede::iniciar()` e `WiFi.reconnect()` | Modo estação e recuperação de queda |
| HTTP POST com TLS | Firmware, `Network.h`: `HTTPClient` + `WiFiClientSecure` | Envio de JSON por HTTPS |
| Autenticação | Cabeçalho `x-api-key` (firmware) e verificação em `api/data.js` | Controle de acesso por chave |
| API REST | API, `data.js`: rotas `POST` e `GET` | Modelo cliente-servidor |
| Códigos de resposta | `201` criado, `401` chave inválida, `502` erro do banco | Diagnóstico pelo Monitor Serial |
| Consulta periódica | Painel, `app.js`: `fetch('/api/data')` a cada `POLL_INTERVAL` (5 s) | Polling HTTP GET |
| Tolerância a falhas | Painel: "Falha de conexão" e "Sem sinal recente" (mais de 30 s) | Detecção de queda de rede ou equipamento |
| Banco via REST | API, `data.js`: chamadas ao Supabase (`/rest/v1/leituras`) | Integração com serviço em nuvem |

## 5. Sistemas Embarcados

| Ponto | Onde | O que demonstra |
|---|---|---|
| Microcontrolador | ESP32 (placa ESP32 Dev Module) | Sistema embarcado com Wi-Fi |
| Tarefas FreeRTOS | Firmware, `Controller.h`: `taskSensor`, `taskProcess`, `taskNet`, `taskView` | Concorrência com prioridades 3, 2, 1 e 1 |
| Núcleos | `xTaskCreatePinnedToCore`: rede no núcleo 0; demais no núcleo 1 | Rede isolada da coleta |
| Comunicação entre tarefas | `xQueueCreate`, `xQueueOverwrite`, `xQueuePeek` | Filas que impedem a rede de travar a coleta |
| Exclusão mútua | `xSemaphoreCreateMutex` protegendo o histórico | Evita condição de corrida |
| Periféricos | `View.h`: OLED I2C, LEDs, buzzer; `Controller.h`: DHT22; `PIN_BOMBA` | ADC, GPIO, I2C e sensor digital |
| Organização | MVC: `Model.h`, `View.h`, `Controller.h`, `Network.h`, `Config.h` | Arquitetura em camadas |
| Evidência | Monitor Serial (115200) com `Serial.printf` | Tarefas rodando e valores periódicos |

## 6. Sistemas de Controle I

| Ponto | Onde | O que demonstra |
|---|---|---|
| Diagrama de blocos | Controlador → Irrigação → saída, com sensores H1 (temperatura) e H2 (umidade) na realimentação negativa | Malha fechada |
| Erro | Firmware, `ControladorHisterese::atualiza`: `erro = BOMBA_DESLIGA − y` | e(t) = r(t) − y(t), com r = 75 % |
| Histerese | `BOMBA_LIGA = 65 %` e `BOMBA_DESLIGA = 75 %` (`Config.h`) | Evita liga e desliga repetido |
| Segurança do atuador | `BOMBA_MAX_MS` e `BOMBA_HABILITADA = false` | Limite de tempo e bomba desabilitada sem reservatório |
| Classificação | Firmware, `classifica()`: Crítico < 60 %, Atenção < 70 % | Estados Normal, Atenção e Crítico |
| Alertas | `View.h`: LED verde, amarelo e vermelho e buzzer | Resposta do sistema ao nível |
| Estado no painel | Cartão "Bomba de água", faixa de status e selo do cabeçalho | Acompanhamento da malha |
| Observação | A temperatura (H1) é monitorada e alertada, mas não compensa a umidade | Ponto a assumir na apresentação |

## Onde o assistente fala de cada matéria

O bot Humify tem a aba **Matérias** com uma opção por disciplina e uma "Visão geral". Cada resposta traz o resumo, os assuntos que ele explica e onde o tema aparece no sistema; em PDS, Controle e Redes ele também mostra valores ao vivo. O conteúdo está em `public/disciplinas.js`.
