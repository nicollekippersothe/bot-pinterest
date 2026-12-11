# CLAUDE.md — Engine de Afiliados Multi-Canal

## 🎯 Objetivo do Projeto

Aplicação automatizada (Node.js + TypeScript) para mineração de ofertas de afiliados
(Shopee / Amazon), geração de anúncios enriquecidos com IA e publicação automatizada
em canais de alto tráfego (Pinterest via automação de navegador e Telegram via Bot API).

## 📌 Contexto deste repositório

Este repositório **já continha** um bot Pinterest-Shopee anterior: front-end React + Vite
com funções serverless em `api/` (Puppeteer), publicado na Vercel. Esse app continua
funcionando e **não foi alterado**.

A engine descrita aqui vive em `engine/`, isolada do app existente:

- `engine/` tem o próprio `tsconfig.json` e roda como processo Node de longa duração
  (o que a Fase 4 exige, já que Playwright com sessão persistente não funciona em
  funções serverless).
- O `package.json` é compartilhado — a engine adicionou scripts com prefixo `engine:`.
- O ID de afiliado Shopee (`an_18393280814`) foi reaproveitado de `api/shopee/search.js`.

## 🛠️ Tech Stack

| Camada | Ferramenta | Status |
| --- | --- | --- |
| Runtime | Node.js 22 + TypeScript | ✅ Fase 1 |
| Persistência | SQLite (`better-sqlite3`) | ✅ Fase 1 |
| Mineração | `fetch` na busca da Shopee + gerador mock | ✅ Fase 2 |
| IA & LLM | `@anthropic-ai/sdk` (copy, SEO, hashtags) | ✅ Fase 3 |
| Imagem | `sharp` (pin 1000x1500) | ✅ Fase 3 |
| Pinterest | Playwright com sessão persistente | ⏳ Fase 4 |
| Telegram | Bot API via `fetch` (sem dependência) | ✅ Fase 5 |
| Agendamento | `node-cron` | ✅ Fase 5 |

## 📁 Estrutura

```text
engine/
├── src/
│   ├── config/           # .env, caminhos e constantes         ✅
│   ├── database/         # db.ts, schema.ts, offers.ts         ✅
│   ├── miner/            # types, mock, shopee, index          ✅
│   ├── processor/        # copywriter.ts + image.ts            ✅
│   ├── publisher/        # telegram.ts ✅ | pinterest.ts ⏳ Fase 4
│   ├── scripts/           # smoke.ts + telegram-check.ts       ✅
│   ├── utils/            # logger.ts, links.ts                 ✅
│   └── index.ts          # orquestrador + node-cron             ✅
└── tsconfig.json
storage/                  # banco, imagens geradas e sessão do Playwright (git-ignored)
.env.example
```

## ⚙️ Comandos

```bash
npm run engine        # roda o pipeline uma vez (tsx)
npm run engine:test   # teste de fumaça das Fases 1-3 e 5 (sem rede)
npm run engine:cron   # modo agendado (CRON_SCHEDULE), processo longo
npm run engine:telegram        # valida token/canal e mostra prévia do post
npm run engine:telegram -- --send  # envia um post de teste ao canal
npm run engine:site   # gera a vitrine estática em public/achados/
npm run engine:build  # compila para engine/dist
npm run engine:start  # roda o build compilado

npm run dev / build   # app React+Vite existente (inalterado)
```

## 🔐 Variáveis de Ambiente

Copie `.env.example` para `.env`. Nada de segredo entra no repositório —
`.env` e `storage/` estão no `.gitignore`.

`MINER_SOURCE=mock` é o padrão e não faz nenhuma requisição de rede.

## 🗄️ Modelo de Dados

Tabela única `offers`. A coluna `product_key` é **UNIQUE** e é o que garante que o
mesmo produto nunca seja reprocessado nem repostado:

- Shopee: `shopee:<shopid>.<itemid>`, extraído da URL (query string ignorada).
- Fallback: `<plataforma>:<sha1 da URL limpa>`.

Toda escrita passa por `INSERT OR IGNORE`, então uma reexecução do pipeline é
idempotente. Status do ciclo de vida: `pending → processed → posted` (ou `failed`).

Colunas adicionadas depois da Fase 1 (copy, hashtags, caminho do pin) são aplicadas
via `ALTER TABLE` na conexão, então bancos antigos migram sozinhos.

## 🚀 Fases de Desenvolvimento

### ✅ Fase 1 — Fundação & Banco de Dados

Projeto TypeScript, camada SQLite (`engine/src/database/`) e controle de duplicidade.

### ✅ Fase 2 — Mineração de Ofertas

`engine/src/miner/` captura título, preços original/com desconto, imagem em alta
resolução e link de afiliado, tudo normalizado no contrato `MinedOffer`.

- `mock.ts` — payload simulado, imagens reais e baixáveis (para testar a Fase 3).
- `shopee.ts` — busca real; falha de rede apenas registra aviso e pula a palavra-chave.
  A Shopee costuma bloquear IPs de datacenter, então em CI o mock é o caminho padrão.

### ✅ Fase 3 — Agente de IA & Visual

1. `processor/copywriter.ts` — chamada ao Claude (`claude-opus-5` por padrão) com
   **structured outputs**, garantindo título com gatilho mental (≤100 caracteres),
   descrição de conversão/SEO (≤500) e hashtags. O prompt proíbe inventar
   características, prazos ou avaliações que não estejam nos dados da oferta.
   Há um **fallback de template local** para quando não existe `ANTHROPIC_API_KEY`,
   a chamada falha ou o modelo recusa — a IA nunca derruba o pipeline.
2. `processor/image.ts` com `sharp` — baixa a imagem (com limite de tamanho e
   timeout), monta o pin **1000x1500 (2:3)**: fundo desfocado derivado da própria
   foto, produto inteiro via `fit: 'contain'` (produto quadrado não é cortado) e
   faixa inferior com preço, preço original riscado e selo de desconto.

A faixa de preço usa SVG com `DejaVu Sans` e alternativas; em uma máquina sem
fontes instaladas o texto não renderiza — instale `fonts-dejavu-core`.

Estilo padrão do pin (`PIN_STYLE=ambiente`, desde 11/12/2026): foto de cena no pin
inteiro, frase de benefício à mão (Gochi Hand, branca) no topo e "BANCA DE ACHADINHOS"
no pé. A frase vem da coluna `pin_headline` (campo `pinHeadline` do copywriter, até 32
caracteres, sem inventar); sem IA, usa o começo do título. Foto de catálogo (moldura
branca) não serve pra isso e cai no estilo `clean`. As fontes ficam em TTF em
`engine/assets/fonts/` e os workflows as instalam: o sharp não lê WOFF2 e troca a
fonte por uma comum sem avisar.

Vídeo do pin (`processor/video.ts`, `PIN_VIDEO=false` desliga): o feed gera, com
`ffmpeg`, 5 s de zoom lento sobre o pin pronto (720x1080, ~430 KB) e põe o link em
`videoUrl` no `feed.json`; a imagem segue como capa. O MP4 é apagado de `public/pins/`
quando o item sai da janela do feed, pra não inchar o repositório. Falha no vídeo não
tira o pin do feed. O Make aceita vídeo (5 MB no plano gratuito), baixando pelo
"HTTP Get a file"; o módulo de vídeo do Pinterest no Make ainda não foi testado.

### ⏳ Fase 4 — Publisher Pinterest

**Decisão: usar a API oficial via Make, não Playwright.** A automação de login com
credenciais contraria os termos de uso e arrisca a conta; o Make usa a API oficial
e já foi validado ponta a ponta (pin criado com sucesso em 2026-08-11).

Achados do teste real, que valem para qualquer implementação:

- **A imagem NÃO pode estar em `pinimg.com`/`pinterest.com`.** A API recusa com
  `400 {"code":2787,"message":"Sorry! Something went wrong on our end."}` — mensagem
  genérica que esconde erro de validação. Como é 400 e não 5xx, repetir não resolve.
- Imagem do CDN da Shopee (`cf.shopee.com.br/file/...`) funciona.
- Quem baixa a imagem é o servidor do Pinterest: a URL precisa ser pública e servir
  o binário direto (link do Google Drive não serve — devolve HTML).
- A URL longa de afiliado, com todos os parâmetros de rastreio, é aceita no campo
  de destino.

Pendência: os pins gerados pelo `processor/image.ts` (1000x1500 com faixa de preço)
ficam em `storage/images/` na máquina local. Para o Pinterest consumi-los é preciso
hospedagem pública. Usar a imagem crua da Shopee funciona, mas ela é quadrada (1:1)
e perde a faixa de preço — que é justamente o que faz o pin converter.

### ✅ Fase 5 — Publisher Telegram & Orquestrador

`publisher/telegram.ts` envia o pin com `sendPhoto` (Bot API via `fetch`, sem
dependência extra), legenda em HTML e **botão inline** com o link de afiliado —
o botão converte melhor que link solto na legenda.

- O bot precisa ser **administrador do canal**; `TELEGRAM_CHANNEL_ID` é o @ do canal.
- A legenda é montada pelo publisher: chamada da IA + preço/desconto + hashtags.
  A copy não repete preço nem link (respeita o limite de 1024 do Telegram).
- `PUBLISH_BATCH_SIZE` (padrão 3) e 5s entre posts mantêm cadência conservadora.
- `npm run engine:cron` roda o pipeline no `CRON_SCHEDULE` e evita sobreposição
  de ciclos.

Desde 11/12/2026 o canal (`@bancadeachadinhos`, público) tem cadência própria: workflow
"Canal do Telegram" (`npm run engine:telegram:post`), 5 execuções x 2 ofertas = 10 por dia.
Não muda o status da oferta, só grava `telegram_message_id` (que impede repetir). Ordem:
vitrine (`feed_at`), mais recente primeiro; depois o estoque `pending`. O pipeline não publica
mais no Telegram: marcar `posted` antes do feed tirava a oferta do Pinterest e da vitrine.
O site mostra o convite (faixa no pé, topo e rodapé; evento GA `click_telegram`).
`TELEGRAM_INVITE_URL` troca o link; link de bot (`_bot`) é recusado.

## 🛍️ Vitrine pública (`/achados/`)

Marca: **Banca de Achadinhos**. Endereço público: `www.bancadeachadinhos.com.br` (a raiz sem www redireciona com 308; `bancadeachadinhos.vercel.app` também serve a vitrine). Todos são domínios
adicionais do projeto na Vercel. Neles, a raiz mostra `/achados/` sem mudar a URL (`routes` em
`vercel.json`, condicionado ao host e antes do `filesystem`; um `middleware.ts` derrubou
o deploy e `rewrites` perdem para o `index.html` do app na raiz). Desde 09/12/2026 a regra vale para qualquer host, então `bot-pinterest.vercel.app` também abre a vitrine e o app React antigo saiu da raiz; é lá que
ficam as imagens dos pins já publicados. `SITE_BASE_URL` troca o endereço usado no canonical e no sitemap.

`publisher/site.ts` gera HTML estático em `public/achados/` a partir do banco: home,
uma página por categoria (`c/<slug>/`), uma por produto (`p/<id>-<slug>/`), privacidade
e `sitemap.xml`. Roda no workflow diário logo depois do feed (`npm run engine:site`).

- Entra o que tem `feed_at` (mesmo critério do Pinterest). As páginas geradas são
  apagadas e reescritas a cada execução; `assets/` (CSS, JS, fontes) é escrito à mão.
- Categoria é deduzida do título (`CATEGORIES` em `site.ts`), no máximo seis grupos.
- Coleções (`COLLECTIONS` em `site.ts`) cruzam as categorias: Natal (só de 1/11 a 25/12),
  Presentes e faixas de preço (até R$20, R$50, R$100). Ocasião vem da coluna
  `search_term`, a palavra de busca que trouxe o produto, ou do título. Coleção com
  menos de 4 produtos, ou que repete a vitrine inteira, não ganha página.
- As palavras de busca da fonte `api` ficam em `KEYWORDS` (`config/index.ts`), por tema:
  casa, beleza, presente e natal (este só na época). `MINER_KEYWORDS` no ambiente
  substitui tudo. O lote reveza entre palavras para nenhum tema tomar o lote inteiro.
  Teto de preço padrão: R$300 (`AFFILIATE_MAX_PRICE`).
- A página do produto usa o pin 2:3 como `og:image`; a foto na tela é a tratada
  (`img/`), com a da Shopee e depois o pin como reserva se ela falhar.
- Links de compra levam `rel="sponsored"`; a divulgação de afiliado aparece no topo
  de toda página e o preço mostra a data em que foi consultado.
- Fontes servidas do próprio site (Familjen Grotesk e Gochi Hand, licença OFL).
- Fotos tratadas por `processor/photo.ts` (sharp): corta a borda branca, centraliza com
  respiro em fundo branco e grava WebP 720px em `img/<id>.webp`. O cache só é refeito
  para produto novo; foto de produto que saiu é apagada. Oferta cuja foto é banner de
  promoção entra em `BANNER_PHOTOS` (`site.ts`) e fica fora da vitrine.
- Ofertas por categoria (`/achados/ofertas/`): uma página por departamento da Shopee, definida em
  `publisher/shopee-offers.ts`, com texto de orientação (SEO), o link de afiliado da categoria
  (exportado do painel, tipo "Category", 1,5% de comissão) e até 8 achados da vitrine que combinam
  (mínimo 3, senão a seção some). Não são cupons: a API e o painel não entregam cupom, só campanhas
  de categoria. Os textos não citam preço nem desconto.
- Descrições: sem `ANTHROPIC_API_KEY`, o copywriter usa o Gemini (`GEMINI_API_KEY`, a mesma
  chave da escolha de foto). O workflow "Escrever descrições" (`npm run engine:describe`)
  reescreve o que está com template; o pin depois reaproveita esse texto. A página do
  produto leva JSON-LD `Product` com preço (sem `aggregateRating`: a API não dá o número
  de avaliações, e vendas não servem como contagem).
- Guias (`publisher/guides.ts`, rota `g/<slug>/`): presente (amigo secreto, Natal, mãe, skincare, mesa posta) e organização de cozinha e banheiro pequenos. Os de organização excluem móvel grande (`FURNITURE`).
- A página do produto tem "Por que entrou na banca" (`whyHere`): até 3 fatos tirados dos dados (posição em vendas na prateleira, nota, preço relativo, desconto). Nada escrito à mão nem inventado. "Leva junto" mostra 6: mesma prateleira, depois preço mais próximo.
- A descrição exibida passa por `stripFiller`, que tira as frases de enchimento do
  template do copywriter ("Ideal para quem procura...", "Confira a oferta...").
- Catálogo com índice de categorias fixo ao rolar, busca sem acento, ordenação, estado
  vazio e fechamento da edição. Tudo funciona sem JS.
- Visual definido com a skill Impeccable: `PRODUCT.md` (ficha do produto), `DESIGN.md`
  (sistema visual) e `.impeccable/surfaces/` (contrato da direção). Mundo: catálogo de
  revendedora com banca de feira. Fundo branco com filetes, azul #2547D0 e rosa
  #FF8AA8 na capa, células em verde-limão, damasco, azul-céu e rosa, preço escrito à
  mão em plaquinha kraft com tachinha, toldo azul e amarelo. Antes de mudar o visual,
  leia esses três arquivos.
- Google Analytics 4 opcional: com `GA_MEASUREMENT_ID` (variável do repositório no GitHub, passada ao
  passo `engine:site` dos workflows) o site ganha aviso de cookies e o GA só carrega após o
  "Aceitar" (`assets/consent.js`, escolha em `localStorage`). Cliques em links de compra viram o
  evento `click_oferta`. Sem a variável, nada de GA nem aviso, e a privacidade volta ao texto sem cookies.

## ⚠️ Notas operacionais

- Automação de login do Pinterest com credenciais em `.env` é frágil e contraria os
  termos de uso da plataforma; a conta pode ser limitada ou bloqueada. Vale usar uma
  conta dedicada e cadência conservadora.
- Scraping da Shopee é instável por design. O `MINER_SOURCE` existe para que o
  pipeline seja desenvolvido e testado sem depender disso.
