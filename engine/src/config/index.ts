import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Raiz do repositório (engine/src/config -> engine/src -> engine -> raiz). */
export const ROOT_DIR = path.resolve(here, '..', '..', '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

/** Pastas de trabalho: imagens geradas e sessão do Playwright. */
export const STORAGE_DIR = path.join(ROOT_DIR, 'storage');
export const IMAGES_DIR = path.join(STORAGE_DIR, 'images');
export const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(ROOT_DIR, process.env.DATABASE_PATH)
  : path.join(STORAGE_DIR, 'affiliate.db');
export const PINTEREST_STATE_PATH = path.join(STORAGE_DIR, 'pinterest_state.json');
/** CSVs exportados do painel de afiliados ("Obter Link em Massa"). */
export const PANEL_LINKS_DIR = path.join(STORAGE_DIR, 'links');
export const DATAFEED_PATH = path.join(STORAGE_DIR, 'datafeed.csv');
/** `public/` é copiado para `dist/` pelo Vite e servido pela Vercel. */
export const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
export const PUBLIC_PINS_DIR = path.join(PUBLIC_DIR, 'pins');

/**
 * Fonte de mineração:
 * - `panel`  — CSVs do painel de afiliados (ÚNICA com link que gera comissão)
 * - `api`    — API de Afiliados da Shopee (automática, link rastreado, sem CSV)
 * - `mock`   — payload simulado, sem rede
 * - `shopee` — busca pública; links NÃO rastreiam comissão
 */
export type MinerSource = 'mock' | 'shopee' | 'panel' | 'api';

function asInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Palavras de busca por tema. A vitrine monta as coleções a partir delas. */
export const KEYWORDS = {
  casa: ['organizador de cozinha', 'utensílios de cozinha', 'organizador de armário', 'organizador de banheiro', 'potes herméticos', 'utilidades domésticas', 'decoração de sala'],
  beleza: ['maquiagem', 'skincare', 'acessórios para cabelo', 'kit manicure', 'organizador de maquiagem', 'escova secadora', 'perfume feminino'],
  presente: ['presente criativo', 'amigo secreto', 'kit presente feminino', 'presente para mãe'],
  natal: ['decoração de natal', 'enfeite de natal', 'pisca pisca', 'mesa posta natal'],
  escola: ['material escolar', 'estojo escolar', 'mochila escolar', 'lancheira térmica', 'garrafa de água infantil', 'etiqueta escolar'],
};

/** Natal vale de 1º de novembro a 25 de dezembro, no fuso de Brasília. */
export function isChristmasSeason(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const month = part('month');
  const day = part('day');
  return month === 11 || (month === 12 && day <= 25);
}

/** Volta às aulas vale de 1º de dezembro a 15 de março: a página precisa estar no ar antes da procura subir em janeiro. */
export function isBackToSchoolSeason(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const month = part('month');
  const day = part('day');
  return month === 12 || month === 1 || month === 2 || (month === 3 && day <= 15);
}

function defaultKeywords(): string[] {
  const { casa, beleza, presente, natal, escola } = KEYWORDS;
  return [...casa, ...beleza, ...presente, ...(isChristmasSeason() ? natal : []), ...(isBackToSchoolSeason() ? escola : [])];
}

export const config = {
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
  anthropicModel: process.env.ANTHROPIC_MODEL ?? 'claude-opus-5',

  /**
   * Escolha da foto do anúncio por visão de modelo. Sem a chave o pipeline cai
   * na heurística, que erra: infográfico e colagem de "como usar" são fotos com
   * texto por cima e nenhuma estatística de imagem os separa de uma cena.
   *
   * O free tier do Google AI Studio cobre este uso com folga — uma chamada por
   * oferta, algumas dezenas por lote.
   */
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-3.6-flash',

  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN ?? '',
    channelId: process.env.TELEGRAM_CHANNEL_ID ?? '',
  },

  pinterest: {
    email: process.env.PINTEREST_EMAIL ?? '',
    password: process.env.PINTEREST_PASSWORD ?? '',
    boardName: process.env.PINTEREST_BOARD_NAME ?? 'Achados da Semana',
  },

  miner: {
    source: (process.env.MINER_SOURCE ?? 'mock') as MinerSource,
    /** Palavras-chave usadas na busca, separadas por vírgula. */
    keywords: process.env.MINER_KEYWORDS
      ? process.env.MINER_KEYWORDS.split(',').map((k) => k.trim()).filter(Boolean)
      : defaultKeywords(),
    /** Quantidade de ofertas novas buscadas por execução. */
    limit: asInt(process.env.MINER_LIMIT, 10),
    /**
     * Abaixo de quantos produtos à espera de pin a execução diária volta a minerar.
     * Com o catálogo cheio ela só transforma o estoque em pins, sem buscar nada.
     */
    restockBelow: asInt(process.env.CATALOG_RESTOCK_BELOW, 40),
    /** Desconto mínimo (%) para uma oferta ser considerada. */
    minDiscount: asInt(process.env.MINER_MIN_DISCOUNT, 10),
  },

  /** API de Afiliados da Shopee (fonte `api`). As credenciais são segredos: nunca versione. */
  affiliateApi: {
    appId: process.env.AFFILIATE_APP_ID ?? '',
    secret: process.env.AFFILIATE_SECRET ?? '',
    /** Páginas (de 40 produtos) lidas por palavra-chave. */
    pages: asInt(process.env.AFFILIATE_PAGES, 2),
    /** Ordenações da API: 1 relevância, 2 mais vendidos, 5 maior comissão. Misturar evita ficar só no topo de comissão. */
    sorts: (process.env.AFFILIATE_SORTS ?? '2,1,5')
      .split(',')
      .map((v) => Number(v.trim()))
      .filter((v) => Number.isInteger(v) && v > 0),
    /** Comissão mínima (%). */
    minCommission: asInt(process.env.AFFILIATE_MIN_COMMISSION, 5),
    minSales: asInt(process.env.AFFILIATE_MIN_SALES, 100),
    /** Teto de preço em R$. Sem teto, a comissão em reais favorece móveis caros. 300 deixa entrar presente de Natal; a vitrine separa por faixa. */
    maxPrice: Number(process.env.AFFILIATE_MAX_PRICE ?? 300),
    /** Palavras de produtos fora do nicho (casa e cozinha). `*` no fim aceita variações (automotiv* = automotivo, automotiva). */
    blockTerms: (process.env.AFFILIATE_BLOCK_TERMS ?? 'automotiv*,veicular,pneu,pneus,moto,motos,carro,carros')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    minRating: Number(process.env.AFFILIATE_MIN_RATING ?? 4.5),
  },

  /** ID de afiliado Shopee (usado só pela fonte `shopee`, que não rastreia). */
  shopeeAffiliateId: process.env.SHOPEE_AFFILIATE_ID ?? 'an_18393280814',

  /** Pasta com os CSVs exportados do painel de afiliados. */
  panelLinksDir: process.env.PANEL_LINKS_DIR
    ? path.resolve(ROOT_DIR, process.env.PANEL_LINKS_DIR)
    : PANEL_LINKS_DIR,
  /** Cópia local do datafeed, usada só para enriquecer (imagem, desconto). */
  datafeedPath: process.env.DATAFEED_PATH
    ? path.resolve(ROOT_DIR, process.env.DATAFEED_PATH)
    : DATAFEED_PATH,
  /** URL tokenizada do datafeed — é CREDENCIAL, mantenha fora do repositório. */
  datafeedUrl: process.env.SHOPEE_DATAFEED_URL ?? '',

  /** Domínio público onde os pins ficam acessíveis (deploy da Vercel). */
  publicBaseUrl: (process.env.PUBLIC_BASE_URL ?? '').replace(/\/+$/, ''),

  /**
   * Qual foto da galeria vira o pin (0 = foto de catálogo, 1 = segunda).
   * A segunda costuma mostrar o produto ambientado, que converte melhor.
   */
  productImageIndex: asInt(process.env.PRODUCT_IMAGE_INDEX, 1),

  /**
   * Quantos itens o feed mantém.
   *
   * O Make consulta o Data Store uma vez por item, em toda execução — mesmo
   * quando nada mudou. A janela é multiplicador direto de custo: com 30 itens
   * e 3 execuções por dia são 90 operações diárias só para reconfirmar o que
   * já foi publicado, e o plano Free do Make dá ~33 por dia.
   *
   * Duas vezes o lote basta: cobre um ciclo mais a folga de um atraso do Make.
   * Quem garante que nada é republicado é o Data Store, não o tamanho daqui.
   */
  feedMaxItems: asInt(process.env.FEED_MAX_ITEMS, 6),

  /**
   * Formato do pin.
   *
   * - `clean`  — só a fotografia, sem faixa de preço e sem texto
   * - `banner` — foto em cima, faixa escura com preço e desconto embaixo
   *
   * O `banner` foi o formato dos primeiros ~15 pins, que deram zero clique. No
   * Pinterest a foto é o anúncio, e faixa de preço faz o pin parecer anúncio de
   * marketplace. O preço não some: fica no título e na descrição, que a
   * plataforma mostra ao lado do pin.
   */
  pinStyle: (process.env.PIN_STYLE ?? 'clean') as 'clean' | 'banner',

  /** Quantas ofertas publicar por ciclo — cadência conservadora evita bloqueio. */
  publishBatchSize: asInt(process.env.PUBLISH_BATCH_SIZE, 3),

  cronSchedule: process.env.CRON_SCHEDULE ?? '0 */2 * * *',
  logLevel: process.env.LOG_LEVEL ?? 'info',
} as const;

/** Proporção de pin exigida pelo Pinterest (2:3). */
export const PIN_WIDTH = 1000;
export const PIN_HEIGHT = 1500;
