# Humify — painel de monitoramento da composteira

Dashboard estático para Vercel com API serverless e persistência opcional no Supabase.

## Identidade visual
- Rosa: `#ff9595`
- Marrom: `#84482e`
- Logo horizontal: `public/humify-logo.svg` (HumifyCompleta.svg)
- Símbolo usado na inicialização: `public/humify-mark.svg` (HumifySolo.svg)

## Executar e publicar
1. Importe o repositório na Vercel.
2. Mantenha `public` como diretório de saída (configurado em `vercel.json`).
3. Para persistência, configure `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` e `API_KEY` nas variáveis de ambiente do projeto.
4. Execute `supabase/schema.sql` no SQL Editor do Supabase.
5. Configure o dispositivo para enviar `POST /api/data` com o cabeçalho `x-api-key` igual à variável `API_KEY`.
6. O dashboard consulta `GET /api/data` a cada 5 segundos.

## Teste visual
Acesse `/?demo` para gerar leituras simuladas no navegador. O modo demonstração não envia dados ao banco.

## Formato de envio do dispositivo
```json
{
  "adc": 1830,
  "bruta": 74.2,
  "filtrada": 73.8,
  "temp": 24.1,
  "ar": 68,
  "estado": 0,
  "bomba": false
}
```

Os campos numéricos são validados pela API. `bruta` e `filtrada` devem estar entre 0 e 100; `temp` entre -20 e 100; `ar` entre 0 e 100; `estado` entre 0 e 2. Campos de medição podem ser nulos quando indisponíveis.

## Observações de operação
- Sem Supabase, a API usa memória apenas como fallback de teste. Em funções serverless, a memória pode ser reiniciada e não é armazenamento persistente.
- A chave `SUPABASE_SERVICE_KEY` deve permanecer exclusivamente nas variáveis de ambiente da Vercel. Nunca a coloque no JavaScript do navegador.
- A variável `API_KEY` protege o endpoint de escrita. Gere uma chave longa e aleatória e configure a mesma no firmware do dispositivo.
- O gráfico de umidade apresenta a leitura bruta e a filtrada recebidas da API. O cálculo da média móvel deve ser realizado no firmware ou no processo que envia `filtrada`; o dashboard apenas exibe o valor informado.
- O intervalo ideal mostrado é um parâmetro de referência do projeto e deve ser validado conforme o substrato e a calibração do sensor.

## Estrutura de arquivos do painel
| Arquivo | Função |
|---|---|
| `public/index.html` | Estrutura da página, abas e janela do assistente |
| `public/style.css` | Estilos gerais do painel |
| `public/bot.css` | Estilos do assistente Humify (botão, janela, abas e mensagens) |
| `public/app.js` | Painel: Model (dados), View (gráficos) e Controller (ciclo) |
| `public/assistente.js` | Chat do Humify e suas respostas |
| `public/disciplinas.js` | Texto das matérias que o bot explica (somente dados) |
| `api/data.js` | API: POST do ESP32 e GET do painel |
| `DISCIPLINAS.md` | Onde cada matéria aparece no sistema |

## Assistente
Com o chat fechado, aparece a Foto1; ao passar o mouse (ou focar com o teclado) troca para a Foto2. A janela tem duas abas: Composteira e Matérias.
