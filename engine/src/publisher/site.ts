import fs from 'node:fs';
import { GUIDES, GUIDE_LIMIT, MIN_GUIDE_ITEMS, type Guide } from './guides.js';
import path from 'node:path';
import { OFFER_ITEMS_LIMIT, OFFER_ITEMS_MIN, SHOPEE_OFFERS, type ShopeeOffer } from './shopee-offers.js';
import { config, isChristmasSeason, KEYWORDS, PUBLIC_DIR } from '../config/index.js';
import { getDb } from '../database/db.js';
import type { OfferRow } from '../database/offers.js';
import { OFFER_STATUS } from '../database/schema.js';
import { treatProductPhoto } from '../processor/photo.js';
import { logger } from '../utils/logger.js';
import sharp from 'sharp';

/**
 * Vitrine pública dos achados, gerada como HTML estático em `public/achados/`.
 *
 * Mesmo caminho do feed: o Vite copia `public/` para `dist/` e a Vercel serve.
 * Nada roda no servidor, então a página abre rápido mesmo no 4G de quem chega
 * pelo Pinterest ou pelo link da bio.
 *
 * O HTML é apagado e reescrito a cada execução. As fotos tratadas (`img/`)
 * ficam em cache e só saem quando o produto sai. CSS, JS e fontes (`assets/`)
 * são escritos à mão e não são tocados.
 */

export const SITE_PATH = '/achados';
const SITE_DIR = path.join(PUBLIC_DIR, 'achados');
const IMG_DIR = path.join(SITE_DIR, 'img');
/** Imagem de compartilhamento (WhatsApp, Facebook): o pin 2:3 reduzido e leve. */
const OG_DIR = path.join(SITE_DIR, 'og');
const OG_WIDTH = 600;
const OG_HEIGHT = 900;
/** Prévia da home: a foto do achado em destaque no hero, quadrada. */
const HOME_OG = 800;
const BRAND = 'Banca de Achadinhos';
// Google Analytics só entra com ID configurado e só carrega depois do aceite no aviso.
const GA_ID = /^G-[A-Z0-9]+$/.test(process.env.GA_MEASUREMENT_ID ?? '') ? process.env.GA_MEASUREMENT_ID! : '';
const PINTEREST_URL = 'https://www.pinterest.com/achadosdobr/';
/**
 * Convite do canal do Telegram. `TELEGRAM_INVITE_URL` troca o endereço padrão. Link de bot (termina em `_bot`) é recusado: abriria conversa com o robô, não o canal.
 */
const TELEGRAM_URL = (() => {
  const url = (process.env.TELEGRAM_INVITE_URL || 'https://t.me/bancadeachadinhos').trim();
  return /^https:\/\/t\.me\/[\w+\/-]+$/.test(url) && !/_?bot\/?$/i.test(url) ? url : '';
})();
/**
 * Endereço público da vitrine. Nele a página inicial abre na raiz (rewrite em
 * `vercel.json`); o endereço antigo continua servindo os arquivos dos pins.
 */
const DEFAULT_BASE = 'https://www.bancadeachadinhos.com.br';

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

interface Category {
  slug: string;
  name: string;
  /** Frase curta usada no topo da página da categoria. */
  blurb: string;
  match: RegExp;
}

/**
 * O banco não guarda categoria para a maior parte das ofertas, então ela é
 * deduzida do título. A ordem importa: "Armário de cozinha" é móvel, não
 * utensílio, por isso organização vem antes de cozinha.
 *
 * Seis grupos no máximo, mais o "Todos": sete opções visíveis (lei de Hick).
 */
const CATEGORIES: Category[] = [
  {
    slug: 'organizacao',
    name: 'Organização',
    blurb: 'Armários, nichos e tudo que põe a casa em ordem.',
    match: /arm[aá]rio|livreiro|espelheira|carrinho organizador|nicho|prateleira|organizador/i,
  },
  {
    slug: 'cozinha',
    name: 'Cozinha',
    blurb: 'Potes, panelas e utensílios para o dia a dia.',
    match: /pote|marmita|panela|liquidificador|iogurte|batedor|mixer|tempero|esponja|cozinha|copos?/i,
  },
  {
    slug: 'limpeza',
    name: 'Cama e limpeza',
    blurb: 'Lençóis, tira-manchas e panos de prato.',
    match: /len[cç]ol|percarbonato|tira manchas|alvejante|panos? de limpeza|areia/i,
  },
  {
    slug: 'beleza',
    name: 'Beleza e cuidado',
    blurb: 'Cabelo, pele e higiene do dia a dia.',
    match: /depilat|queratina|m[aá]scara|shampoo|condicionador|escova de dentes|acne|hidrocol|creatina|maquiagem|batom|gloss|r[ií]mel|c[ií]lios|sobrancelha|esmalte|manicure|\bunhas?\b|skin ?care|s[eé]rum|hidratante|protetor solar|perfume|body splash|secador|escova secadora|chapinha|prancha|babyliss|cabelo|pinc[eé]is/i,
  },
  {
    slug: 'decoracao',
    name: 'Decoração',
    blurb: 'Quadros, plantas e detalhes para a casa.',
    match: /quadro|arranjo|vaso|decorat|fita dupla|natal|pisca|guirlanda/i,
  },
  {
    slug: 'outros',
    name: 'Outros',
    blurb: 'O que não cabe nas outras prateleiras.',
    match: /.*/,
  },
];

/** A palavra de busca vence o título: um "kit pincel" que veio de "maquiagem" é beleza. */
function categoryFromTerm(term: string | null): Category | undefined {
  if (!term) return undefined;
  if (KEYWORDS.beleza.includes(term)) return CATEGORIES.find((category) => category.slug === 'beleza');
  if (KEYWORDS.natal.includes(term)) return CATEGORIES.find((category) => category.slug === 'decoracao');
  return undefined;
}

function categorize(offer: OfferRow): Category {
  const fromTerm = categoryFromTerm(offer.search_term);
  if (fromTerm) return fromTerm;
  const haystack = `${offer.category ?? ''} ${offer.title}`;
  return CATEGORIES.find((category) => category.match.test(haystack)) ?? CATEGORIES[CATEGORIES.length - 1];
}

// ---------------------------------------------------------------------------
// Coleções
// ---------------------------------------------------------------------------

/**
 * Coleções cruzam as prateleiras: um pisca-pisca de R$15 está em Decoração, em
 * Natal e em "Até R$20". Ocasião vem da palavra de busca que trouxe o produto
 * (ou do título); preço vem do preço.
 */
interface Collection {
  slug: string;
  name: string;
  /** Rótulo curto da faixa de atalhos. */
  label: string;
  blurb: string;
  heading: string;
  includes: (item: SiteItem) => boolean;
  /** Título e começo da descrição para o Google, com o termo que as pessoas buscam. */
  metaTitle?: string;
  metaLead?: string;
  /** Fora da época a coleção não aparece. */
  active?: () => boolean;
}

/** Coleção com menos que isso não ganha página: estante vazia passa abandono. */
const MIN_COLLECTION = 4;

const COLLECTIONS: Collection[] = [
  {
    slug: 'natal',
    name: 'Achadinhos de Natal',
    label: 'Natal',
    blurb: 'Enfeites, luzes e mesa posta para a festa.',
    heading: 'Para enfeitar o <span class="hand">Natal</span>',
    metaTitle: 'Achadinhos de Natal da Shopee: enfeites e luzes',
    metaLead: 'Achados de Natal da Shopee: enfeites, pisca-pisca, cascata de LED, Papai Noel e mesa posta.',
    includes: (item) => KEYWORDS.natal.includes(item.searchTerm ?? '') || /natal|natalin|papai noel|pisca[ -]?pisca|guirlanda/i.test(item.title),
    active: () => isChristmasSeason(),
  },
  {
    slug: 'presentes',
    name: 'Ideias de presente',
    label: 'Presentes',
    blurb: 'Para amigo secreto, mãe, sogra e quem mais estiver na lista.',
    heading: 'Para dar de <span class="hand">presente</span>',
    includes: (item) => KEYWORDS.presente.includes(item.searchTerm ?? '') || /presente|amigo secreto/i.test(item.title),
  },
  // Faixas sem sobreposição: com "até R$50" incluindo o que custa até R$20, as páginas
  // mostravam quase os mesmos produtos no topo.
  ...([
    [0, 20, 'ate-20', 'Até R$20', 'Achados até R$20'],
    [20, 50, 'de-20-a-50', 'R$20 a R$50', 'Achados de R$20 a R$50'],
    [50, 100, 'de-50-a-100', 'R$50 a R$100', 'Achados de R$50 a R$100'],
    [100, Infinity, 'acima-de-100', 'Acima de R$100', 'Achados acima de R$100'],
  ] as const).map(([min, max, slug, label, name]) => ({
    slug,
    name,
    label,
    blurb: max === Infinity ? `Produtos acima de R$${min},00 hoje.` : `Produtos ${min ? `acima de R$${min},00 e ` : ''}até R$${max},00 hoje.`,
    heading: `<span class="hand">${label}</span>`,
    includes: (item: SiteItem) => item.price > min && item.price <= max,
  })),
];

/** Coleções que valem página: na época, com estoque, e que não repetem a vitrine inteira. */
function liveCollections(items: SiteItem[]): Collection[] {
  return COLLECTIONS.filter((collection) => {
    if (collection.active && !collection.active()) return false;
    const count = items.filter(collection.includes).length;
    return count >= MIN_COLLECTION && count < items.length;
  });
}

// ---------------------------------------------------------------------------
// Formatação
// ---------------------------------------------------------------------------

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const brlNumber = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function brl(value: number): string {
  return `R$ ${brlNumber.format(value)}`;
}

function soldLabel(sold: number | null): string | null {
  if (!sold || sold <= 0) return null;
  if (sold === 1) return '1 vendido';
  if (sold < 1000) return `${sold} vendidos`;
  return `${oneDecimal.format(sold / 1000)} mil vendidos`;
}

function dateBR(iso: string): string {
  // `created_at` vem do SQLite como "AAAA-MM-DD HH:MM:SS", em UTC.
  const date = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

/** Tira o grito de marketplace do começo ("QUEIMA DE ESTOQUE PROMOÇÃO!") e espaços duplos. */
export function cleanTitle(title: string): string {
  return title
    .replace(/^[A-ZÀ-Ý0-9 ]{6,}!+\s*/u, '')
    .replace(/\s+,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Nome curto para a vitrine: o título da Shopee vem cheio de palavra-chave
 * ("Kit 3/5/10 Panos de Prato Copa Premium Jacquard Atoalhado Toalha De...").
 * Corta no primeiro separador, tira contagens de kit e fica com até 7 palavras.
 * O título completo continua na página do produto e na busca.
 */
export function shortTitle(title: string): string {
  let text = cleanTitle(title)
    .split(/\s[-|–]\s|,\s|\s\(|\s\/\s/)[0]
    .replace(/^(\d+\s*(-|a|\/)\s*)?\d+\s*(p[cç]s|pe[cç]as|un(idades)?)\.?\s+/iu, '')
    .replace(/\b\d+(\s?(\/|-|e|a)\s?\d+)+\b\s*/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const words = text.split(' ');
  if (words.length > 7) text = words.slice(0, 7).join(' ');
  text = text.replace(/(\s+(de|do|da|dos|das|com|para|e|em|c\/|\d+[.,]?))+$/iu, '');
  text = text
    .split(' ')
    .map((word) => (word.length > 3 && word === word.toUpperCase() && /\p{L}/u.test(word) ? word.charAt(0) + word.slice(1).toLowerCase() : word))
    .join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Nome para o título do Google: o trecho inicial do título da Shopee, mais
 * longo que o da vitrine (que para em 7 palavras), para casar com a busca
 * ("porta skincare", "cascata de natal 10 metros"). Sem contagem de kit.
 */
export function seoName(item: { title: string; fullTitle: string }): string {
  const text = cleanTitle(item.fullTitle)
    .split(/\s[-|–]\s|,\s|\s\(/)[0]
    .replace(/\b\d+(\s?(\/|-|e|a)\s?\d+)+\b\s*/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .split(' ')
    .map((word) => (word.length > 3 && word === word.toUpperCase() && /\p{L}/u.test(word) ? word.charAt(0) + word.slice(1).toLowerCase() : word))
    .join(' ');
  return text.length > item.title.length ? text.charAt(0).toUpperCase() + text.slice(1) : item.title;
}

/**
 * Título da aba e do Google na página do produto: nome + preço em até 60
 * caracteres, que é onde o Google corta. Encurta o nome por palavra, sem a marca.
 */
export function productPageTitle(name: string, price: number): string {
  const suffix = ` por ${brl(price)}`;
  const max = 60 - suffix.length;
  let text = name;
  if (text.length > max) {
    const words = text.split(' ');
    while (words.length > 1 && words.join(' ').length > max) words.pop();
    text = words.join(' ').replace(/(\s+(de|do|da|dos|das|com|para|e|em|c\/|\d+[.,]?))+$/iu, '');
  }
  return `${text}${suffix}`;
}

const DEDUPE_STOP = new Set('de do da dos das com para e em o a os as kit jogo conjunto pcs pçs un unidades x c'.split(' '));

/** Primeiras palavras que dizem o que o produto é, sem número nem conectivo. */
function keyTokens(title: string): string[] {
  return searchKey(title)
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !DEDUPE_STOP.has(word) && !/^\d/.test(word))
    .slice(0, 6);
}

/**
 * Tira da vitrine os quase iguais: três percarbonatos e quatro jogos de lençol
 * em sequência passam catálogo repetido. Fica o mais vendido de cada grupo.
 * Mesmo grupo = as duas primeiras palavras iguais, ou 60% das palavras em comum.
 */
function dedupe(items: SiteItem[]): SiteItem[] {
  const kept: { item: SiteItem; tokens: string[] }[] = [];
  for (const item of [...items].sort(byPopularity)) {
    const tokens = keyTokens(item.fullTitle);
    const twin = kept.some((other) => {
      if (tokens.slice(0, 2).join(' ') === other.tokens.slice(0, 2).join(' ')) return true;
      const shared = tokens.filter((word) => other.tokens.includes(word)).length;
      return shared / Math.max(1, Math.min(tokens.length, other.tokens.length)) >= 0.6;
    });
    if (!twin) kept.push({ item, tokens });
  }
  const keep = new Set(kept.map(({ item }) => item.id));
  return items.filter((item) => keep.has(item.id));
}

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .split('-')
    .filter(Boolean)
    .slice(0, 7)
    .join('-')
    .slice(0, 60)
    .replace(/-+$/, '');
}

/** Texto de busca sem acento e em minúsculas: "lençol" acha "LENCOL" (lei de Postel). */
function searchKey(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// ---------------------------------------------------------------------------
// Ícones: SVG de traço único, nada de caractere unicode.
// ---------------------------------------------------------------------------

const ICONS = {
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  send: '<path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m21 3-11 10"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor" stroke="none"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  pin: '<path d="M12 21v-6m0 0c3.3 0 6-2.4 6-5.5S15.3 3.5 12 3.5 6 6 6 9.5 8.7 15 12 15Z"/>',
} as const;

function icon(name: keyof typeof ICONS, cls = 'ico'): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
}

// ---------------------------------------------------------------------------
// Modelo da vitrine
// ---------------------------------------------------------------------------

interface SiteItem {
  id: number;
  /** Nome curto, o que aparece na vitrine. */
  title: string;
  /** Título original da Shopee: página do produto e busca. */
  fullTitle: string;
  description: string;
  category: Category;
  searchTerm: string | null;
  price: number;
  originalPrice: number | null;
  discount: number;
  rating: number | null;
  sold: number | null;
  shop: string | null;
  /** Foto tratada, servida daqui; ou a da Shopee, se o tratamento falhou. */
  image: string;
  /** Reserva quando `image` não carrega. */
  fallback: string | null;
  pinImage: string | null;
  /** Pin reduzido para prévia de link; o WhatsApp ignora imagem acima de ~300 KB. */
  shareImage: string | null;
  link: string;
  path: string;
  /** Data em que o preço foi consultado. */
  checkedAt: string;
  /** Ordem de entrada na vitrine (maior = mais novo). */
  addedAt: number;
  /** Última atualização da oferta (AAAA-MM-DD), para o sitemap. */
  lastmod: string;
}

const FILLER = [/\s*Ideal para quem procura[^.]*\./gi, /\s*Confira a oferta antes que o pre[cç]o mude\./gi];

function stripFiller(text: string): string {
  return FILLER.reduce((acc, re) => acc.replace(re, ''), text).trim();
}

/**
 * Ofertas cuja foto da Shopee é um banner de promoção e não mostra o produto.
 * A vitrine não exibe produto sem foto do produto. Edite à mão quando aparecer outra.
 */
/** Gera (uma vez) a imagem de compartilhamento a partir do pin em disco. */
async function makeShareImage(pinPath: string, id: number, baseUrl: string): Promise<string | null> {
  const file = path.join(OG_DIR, `${id}.jpg`);
  try {
    if (!fs.existsSync(file)) {
      fs.mkdirSync(OG_DIR, { recursive: true });
      await sharp(pinPath)
        .resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover' })
        .jpeg({ quality: 78, mozjpeg: true })
        .toFile(file);
    }
    return `${baseUrl}${SITE_PATH}/og/${id}.jpg`;
  } catch (error) {
    logger.warn(`Imagem de compartilhamento falhou para a oferta ${id}: ${(error as Error).message}`);
    return null;
  }
}

const BANNER_PHOTOS = new Set<number>([7]);

async function toSiteItem(offer: OfferRow, baseUrl: string): Promise<SiteItem | null> {
  const pinFile = offer.pin_image_path ? path.basename(offer.pin_image_path) : null;
  const pinOnDisk = pinFile && fs.existsSync(path.join(PUBLIC_DIR, 'pins', pinFile));
  const pinImage = pinOnDisk ? `${baseUrl}/pins/${pinFile}` : null;
  const shareImage = pinOnDisk ? await makeShareImage(path.join(PUBLIC_DIR, 'pins', pinFile), offer.id, baseUrl) : null;
  const remote = offer.image_url ?? pinImage;
  if (!remote || BANNER_PHOTOS.has(offer.id)) return null;

  const treated = offer.image_url
    ? await treatProductPhoto(offer.image_url, path.join(IMG_DIR, `${offer.id}.webp`))
    : false;

  const title = cleanTitle(offer.title);
  // A descrição de reserva do copywriter termina com frases de enchimento que os
  // dados não sustentam ("Ideal para...", "Confira antes que o preço mude").
  // Na vitrine fica só o que é fato.
  const description = stripFiller(offer.pin_description?.trim() ?? '') || `${title} por ${brl(offer.price)} na Shopee.`;

  return {
    id: offer.id,
    title: shortTitle(offer.title),
    fullTitle: title,
    description,
    category: categorize(offer),
    searchTerm: offer.search_term ?? null,
    price: offer.price,
    originalPrice: offer.original_price && offer.original_price > offer.price ? offer.original_price : null,
    discount: offer.discount,
    rating: offer.rating,
    sold: offer.sold,
    shop: offer.shop_name,
    image: treated ? `${SITE_PATH}/img/${offer.id}.webp` : remote,
    fallback: treated ? remote : pinImage,
    pinImage,
    shareImage,
    link: offer.affiliate_url,
    path: `${SITE_PATH}/p/${offer.id}-${slugify(title)}/`,
    checkedAt: dateBR(offer.created_at),
    addedAt: Date.parse(offer.feed_at ?? offer.created_at) || offer.id,
    lastmod: (offer.updated_at ?? offer.created_at).slice(0, 10),
  };
}

/**
 * A vitrine mostra o catálogo inteiro: tudo que passou nos filtros da mineração e
 * não falhou. O Pinterest vai recebendo esse mesmo catálogo aos poucos.
 */
async function loadItems(baseUrl: string): Promise<SiteItem[]> {
  const rows = getDb()
    .prepare(
      `SELECT * FROM offers
       WHERE status IN (?, ?, ?)
       ORDER BY COALESCE(feed_at, created_at) DESC`,
    )
    .all(OFFER_STATUS.PENDING, OFFER_STATUS.PROCESSED, OFFER_STATUS.POSTED) as OfferRow[];

  const items: SiteItem[] = [];
  for (const row of rows) {
    const item = await toSiteItem(row, baseUrl);
    if (item) items.push(item);
  }
  const unique = dedupe(items);
  if (unique.length < items.length) logger.info(`Vitrine: ${items.length - unique.length} produto(s) parecido(s) com outro mais vendido ficaram de fora.`);
  return unique;
}

/** "Em alta": mais vendidos primeiro, nota como desempate. É a ordem padrão da vitrine. */
function byPopularity(a: SiteItem, b: SiteItem): number {
  return (b.sold ?? 0) - (a.sold ?? 0) || (b.rating ?? 0) - (a.rating ?? 0);
}

/** Código do produto, como num catálogo de revendedora: é o id real da oferta. */
function code(item: SiteItem): string {
  return `cód. ${String(item.id).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Peças de HTML
// ---------------------------------------------------------------------------

interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  image?: string | null;
  type?: 'website' | 'product';
  /** Dados estruturados (schema.org), para o Google mostrar preço e nota. */
  jsonLd?: object;
}

/** Data desta edição, no fuso de quem compra. */
const EDITION = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });

/** Meta description de até 155 caracteres, cortada em fim de frase ou de palavra. */
function metaDescription(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 155) return clean;
  const cut = clean.slice(0, 154);
  const sentence = cut.lastIndexOf('. ');
  if (sentence > 80) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

/**
 * Meta description do produto: preço e desconto primeiro, que é o que faz
 * clicar numa busca de achadinho, depois o texto da oferta.
 */
function productMetaDescription(item: SiteItem): string {
  const off = item.discount > 0 ? ` com ${item.discount}% de desconto` : '';
  const lead = `${brl(item.price)} na Shopee${off} (preço visto em ${item.checkedAt}).`;
  return metaDescription(`${lead} ${stripFiller(item.description)}`);
}

/** Foto tratada do achado do hero (o mais barato) em JPEG, que todo app de mensagem lê. */
async function makeHomeShareImage(items: SiteItem[]): Promise<void> {
  const hero = [...items].sort((a, b) => a.price - b.price || byPopularity(a, b))[0];
  const photo = path.join(IMG_DIR, `${hero.id}.webp`);
  if (!fs.existsSync(photo)) return;
  fs.mkdirSync(OG_DIR, { recursive: true });
  await sharp(photo)
    .resize(HOME_OG, HOME_OG, { fit: 'contain', background: '#FFFFFF' })
    .flatten({ background: '#FFFFFF' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(path.join(OG_DIR, 'home.jpg'));
}

function ogSize(width: number, height: number): string {
  return `<meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="${width}">
  <meta property="og:image:height" content="${height}">`;
}

function layout(meta: PageMeta, body: string, bodyClass = ''): string {
  const image = meta.image
    ? `<meta property="og:image" content="${esc(meta.image)}">
  ${meta.image.startsWith('https://') ? `<meta property="og:image:secure_url" content="${esc(meta.image)}">` : ''}
  ${meta.image.includes(`${SITE_PATH}/og/`) && !meta.image.includes('/og/home.jpg') ? ogSize(OG_WIDTH, OG_HEIGHT) : ''}
  ${meta.image.includes('/og/home.jpg') ? ogSize(HOME_OG, HOME_OG) : ''}
  <meta property="og:image:alt" content="${esc(meta.title)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(meta.title)}">
  <meta name="twitter:description" content="${esc(meta.description)}">
  <meta name="twitter:image" content="${esc(meta.image)}">`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(meta.title)}</title>
  <meta name="description" content="${esc(meta.description)}">
  <link rel="canonical" href="${esc(meta.canonical)}">
  ${meta.jsonLd ? `<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
  <meta name="theme-color" content="#2547D0">
  <meta property="og:site_name" content="${BRAND}">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:type" content="${meta.type ?? 'website'}">
  <meta property="og:title" content="${esc(meta.title)}">
  <meta property="og:description" content="${esc(meta.description)}">
  <meta property="og:url" content="${esc(meta.canonical)}">
  ${image}
  <link rel="preload" href="${SITE_PATH}/assets/fonts/familjen-grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${SITE_PATH}/assets/fonts/gochi-hand-400-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${SITE_PATH}/assets/site.css">
  <script>document.documentElement.classList.add('js')</script>
  <script src="${SITE_PATH}/assets/site.js" defer></script>
  ${GA_ID ? `<meta name="ga-id" content="${GA_ID}">\n  <script src="${SITE_PATH}/assets/consent.js" defer></script>` : ''}
</head>
<body class="${bodyClass}">
  <a class="skip" href="#conteudo">Pular para os produtos</a>
  <div class="awning" aria-hidden="true"></div>
  ${header()}
  <p class="disclosure">Links de afiliado: você paga o mesmo e a gente ganha comissão. <a href="${SITE_PATH}/#como-funciona">Como funciona</a></p>
  <main id="conteudo">
${body}
  </main>
  <a class="totop" href="#catalogo" data-totop>Voltar à busca</a>
  ${telegramBand()}
  ${footer()}
  ${GA_ID ? consentBanner() : ''}
</body>
</html>
`;
}

function header(): string {
  return `<header class="site-header">
    <a class="wordmark" href="${SITE_PATH}/" aria-label="${BRAND}, página inicial">Banca de<span>Achadinhos</span></a>
    <p class="edition">Edição de ${EDITION}</p>
    <a class="site-header__pin" href="${PINTEREST_URL}" rel="noopener" target="_blank">${icon('pin')}<span>Pinterest</span></a>
    ${TELEGRAM_URL ? `<a class="site-header__tg" href="${esc(TELEGRAM_URL)}" rel="noopener" target="_blank" data-telegram>${icon('send')}<span>Telegram</span></a>` : ''}
  </header>`;
}

/** Faixa de convite do canal, no pé de toda página. */
function telegramBand(): string {
  if (!TELEGRAM_URL) return '';
  return `<aside class="tg-band" aria-label="Canal do Telegram">
    <p class="tg-band__text"><span class="hand">Não perde nenhum achado</span> Os achados do dia chegam no Telegram, uns dez por dia. Entra, silencia quando quiser e sai com um toque.</p>
    <a class="btn btn--blue" href="${esc(TELEGRAM_URL)}" rel="noopener" target="_blank" data-telegram>${icon('send')} Entrar no canal</a>
  </aside>`;
}

function footer(): string {
  const year = new Date().getFullYear();
  return `<footer class="site-footer">
    <p>© ${year} ${BRAND} · catálogo diário de achados da Shopee. Preço e estoque podem mudar na loja.</p>
    <nav aria-label="Rodapé">
      <a href="${SITE_PATH}/#como-funciona">Como a gente ganha</a>
      <a href="${SITE_PATH}/ofertas/">Ofertas por categoria</a>
      <a href="${SITE_PATH}/privacidade/">Privacidade</a>
      <a href="${PINTEREST_URL}" rel="noopener" target="_blank">Pinterest</a>
      ${TELEGRAM_URL ? `<a href="${esc(TELEGRAM_URL)}" rel="noopener" target="_blank" data-telegram>Telegram</a>` : ''}
    </nav>
  </footer>`;
}

/**
 * Plaquinha de feira: papelão, tachinha e preço escrito à mão. É a assinatura
 * da vitrine e aparece só no preço: em toda célula, no destaque da abertura e
 * na página do produto.
 */
function board(item: SiteItem, size: 'cell' | 'hero' | 'big', extra = ''): string {
  const [int, cents] = brlNumber.format(item.price).split(',');
  const old = item.originalPrice ? `<s>de ${brl(item.originalPrice)}</s>` : '';
  return `<p class="board board--${size}">${extra}${old}<b><small>R$</small> ${int},${cents}</b></p>`;
}

function metaLine(item: SiteItem): string {
  const parts = [code(item)];
  const sold = soldLabel(item.sold);
  if (sold) parts.push(sold);
  if (item.rating) parts.push(`nota ${oneDecimal.format(item.rating)} na Shopee`);
  return parts.join(' · ');
}

function ctaButton(item: SiteItem, extraClass = ''): string {
  // rel="sponsored": é o que o Google pede para link de afiliado.
  return `<a class="btn ${extraClass}" href="${esc(item.link)}" rel="sponsored nofollow noopener" target="_blank">Ver na Shopee ${icon('arrow')}</a>`;
}

function img(item: SiteItem, opts: { alt: string; eager?: boolean; size?: number }): string {
  const size = opts.size ?? 720;
  return `<img src="${esc(item.image)}" alt="${esc(opts.alt)}" width="${size}" height="${size}" loading="${opts.eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer"${item.fallback ? ` data-fallback="${esc(item.fallback)}"` : ''}>`;
}

/** Célula do catálogo: foto num bloco de cor, plaquinha presa embaixo, código e nome. */
function cell(item: SiteItem, eager = false): string {
  return `<article class="cell" data-cat="${item.category.slug}" data-price="${item.price}" data-sold="${item.sold ?? 0}" data-added="${item.addedAt}" data-q="${esc(searchKey(`${item.fullTitle} ${item.category.name} ${item.id} ${String(item.id).padStart(2, '0')}`))}">
      <a class="cell__photo" href="${item.path}" tabindex="-1" aria-hidden="true">${img(item, { alt: '', eager })}</a>
      ${board(item, 'cell')}
      <p class="cell__meta">${metaLine(item)}</p>
      <h3 class="cell__title"><a href="${item.path}">${esc(item.title)}</a></h3>
      ${ctaButton(item, 'btn--text')}
    </article>`;
}

function index(items: SiteItem[], active: string | null): string {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.category.slug, (counts.get(item.category.slug) ?? 0) + 1);

  const all = `<a href="${SITE_PATH}/#catalogo"${active ? '' : ' aria-current="page"'}>Todos <span>${items.length}</span></a>`;
  const rest = CATEGORIES.filter((category) => counts.has(category.slug))
    .map((category) => {
      const on = category.slug === active;
      return `<a href="${SITE_PATH}/c/${category.slug}/#catalogo"${on ? ' aria-current="page"' : ''}>${esc(category.name)} <span>${counts.get(category.slug)}</span></a>`;
    })
    .join('');
  return `<nav class="index" aria-label="Categorias"><div class="index__list">${all}${rest}</div></nav>`;
}

/**
 * Ordem padrão da grade: revezamento entre categorias, cada uma na sua ordem de
 * popularidade. Produtos parecidos não ficam lado a lado e cada página abre diferente.
 */
function mixed(items: SiteItem[]): SiteItem[] {
  const queues = new Map<string, SiteItem[]>();
  for (const item of [...items].sort(byPopularity)) {
    queues.set(item.category.slug, [...(queues.get(item.category.slug) ?? []), item]);
  }
  const lists = [...queues.values()];
  const out: SiteItem[] = [];
  while (out.length < items.length) {
    for (const queue of lists) {
      const next = queue.shift();
      if (next) out.push(next);
    }
  }
  return out;
}

function catalog(allItems: SiteItem[], shown: SiteItem[], active: string | null, heading: string): string {
  const sorted = mixed(shown);
  return `${index(allItems, active)}
  <section class="catalog" id="catalogo" aria-labelledby="catalogo-titulo">
    <div class="catalog__head">
      <h2 class="catalog__title" id="catalogo-titulo">${heading}</h2>
      <p class="catalog__count" data-results aria-live="polite">${shown.length} ${shown.length === 1 ? 'achado' : 'achados'}</p>
      <div class="catalog__tools">
        <label class="search">
          ${icon('search')}
          <span class="sr">Buscar nos achados</span>
          <input type="search" data-search placeholder="Nome ou código" autocomplete="off" enterkeyhint="search">
        </label>
        <label class="sort">
          <span class="sr">Ordenar por</span>
          <select data-sort>
            <option value="mix">Misturado</option>
            <option value="popular">Mais vendidos</option>
            <option value="new">Novidades</option>
            <option value="price">Menor preço</option>
          </select>
        </label>
      </div>
    </div>
    <div class="grid" data-grid>
      ${sorted.map((item, i) => cell(item, i < 4)).join('\n      ')}
    </div>
    <div class="empty" data-empty hidden>
      <p class="empty__title">Nada com esse nome <span class="hand">por aqui.</span></p>
      <p>Tente outra palavra ou veja todos os achados.</p>
      <button class="btn btn--line" type="button" data-clear>${icon('close')} Limpar busca</button>
    </div>
  </section>`;
}

function editionEnd(active: boolean): string {
  return `<section class="end" aria-labelledby="fim-titulo">
    <div class="end__note">
      <h2 id="fim-titulo">${active ? 'Fim desta <span class="hand">prateleira.</span>' : 'Fim da edição <span class="hand">de hoje.</span>'}</h2>
      <p>Entra produto novo todo dia de manhã.</p>
    </div>
    <div class="end__cta">
      <p>Todo dia tem achado novo no Pinterest.</p>
      <a class="btn btn--blue" href="${PINTEREST_URL}" rel="noopener" target="_blank">Siga no Pinterest ${icon('arrow')}</a>
    </div>
  </section>`;
}

function howItWorks(): string {
  return `<section class="how" id="como-funciona" aria-labelledby="como-titulo">
    <h2 id="como-titulo">Como a gente <span class="hand">ganha</span></h2>
    <div class="how__text">
      <p>Os links daqui são de afiliado. Quando você compra na Shopee depois de clicar, a loja paga uma comissão pra gente. Você paga o mesmo preço.</p>
      <p>O preço de cada produto é consultado no dia em que ele entra no catálogo. Promoção acaba e estoque muda, então confira o valor final na Shopee antes de fechar a compra.</p>
      <p>Entram aqui produtos baratos e com muita venda na Shopee, quase todos de casa, cozinha e beleza. A compra, a entrega e a garantia são com a Shopee e com a loja vendedora.</p>
    </div>
  </section>`;
}

// ---------------------------------------------------------------------------
// Páginas
// ---------------------------------------------------------------------------

/** Faixa de atalhos para as coleções, logo abaixo da capa. */
/** Guias com produto suficiente para valer página. */
function liveGuides(items: SiteItem[]): Guide[] {
  return GUIDES.filter((guide) => items.filter(guide.includes).length >= MIN_GUIDE_ITEMS);
}

function guideItems(items: SiteItem[], guide: Guide): SiteItem[] {
  return items.filter(guide.includes).sort(byPopularity).slice(0, GUIDE_LIMIT);
}

function guideShelf(items: SiteItem[], active: string | null = null): string {
  const live = liveGuides(items);
  if (live.length === 0) return '';
  const links = live
    .map((guide) => `<a href="${SITE_PATH}/g/${guide.slug}/"${guide.slug === active ? ' aria-current="page"' : ''}><b>${esc(guide.name)}</b></a>`)
    .join('');
  return `<nav class="shelves" aria-label="Guias"><p class="shelves__label"><a href="${SITE_PATH}/g/">Guias</a></p><div class="shelves__list">${links}</div></nav>`;
}

function guidePage(items: SiteItem[], guide: Guide, baseUrl: string): string {
  const shown = guideItems(items, guide);
  const url = `${SITE_PATH}/g/${guide.slug}/`;
  const body = `
  <section class="spread spread--cat" aria-labelledby="capa-titulo">
    <div class="spread__cover">
      <nav class="crumbs" aria-label="Você está em"><a href="${SITE_PATH}/">Início</a> / <a href="${SITE_PATH}/g/">Guias</a> / <span aria-current="page">${esc(guide.name)}</span></nav>
      <h1 id="capa-titulo">${esc(guide.name)}</h1>
      <p>${esc(guide.description)}</p>
    </div>
  </section>
  <article class="prose prose--guide">
    ${guide.intro.map((p) => `<p>${esc(p)}</p>`).join('\n    ')}
    ${(guide.sections ?? [])
      .map(
        (section) =>
          `<h2>${esc(section.title)}</h2>${(section.paragraphs ?? []).map((p) => `<p>${esc(p)}</p>`).join('')}${section.list ? `<ul>${section.list.map((li) => `<li>${esc(li)}</li>`).join('')}</ul>` : ''}`,
      )
      .join('\n    ')}
    <h2>Dicas antes de comprar</h2>
    <ul>${guide.tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}</ul>
    ${guide.links?.length ? `<p>Leia também: ${guide.links.map((link) => `<a href="${link.href}">${esc(link.label)}</a>`).join(' · ')}</p>` : ''}
  </article>
  <section class="catalog catalog--more" aria-labelledby="guia-titulo">
    <div class="catalog__head"><h2 class="catalog__title" id="guia-titulo">${guide.heading}</h2></div>
    <div class="grid">
      ${shown.map((item) => cell(item)).join('\n      ')}
    </div>
  </section>
  ${guideShelf(items, guide.slug)}
  ${editionEnd(true)}
`;
  return layout(
    {
      title: `${guide.metaTitle} · ${BRAND}`,
      description: guide.description,
      canonical: `${baseUrl}${url}`,
      image: shown[0]?.shareImage ?? shown[0]?.pinImage ?? shown[0]?.fallback ?? null,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [breadcrumbLd(baseUrl, [['Guias', `${SITE_PATH}/g/`], [guide.name, url]]), itemListLd(baseUrl, shown)],
      },
    },
    body,
    'page-category',
  );
}

function guidesIndexPage(items: SiteItem[], guides: Guide[], baseUrl: string): string {
  const body = `
  <section class="spread spread--cat" aria-labelledby="capa-titulo">
    <div class="spread__cover">
      <nav class="crumbs" aria-label="Você está em"><a href="${SITE_PATH}/">Início</a> / <span aria-current="page">Guias</span></nav>
      <h1 id="capa-titulo">Guias</h1>
      <p>Listas prontas com os achados da vitrine: presente, organização da casa e mais.</p>
    </div>
  </section>
  <section class="prose prose--guide">
    <ul class="guides">${guides
      .map((guide) => `<li><a href="${SITE_PATH}/g/${guide.slug}/"><b>${esc(guide.name)}</b></a><br>${esc(guide.description)}</li>`)
      .join('')}</ul>
  </section>
  ${editionEnd(true)}
`;
  return layout(
    {
      title: `Guias de presente e organização · ${BRAND}`,
      description: 'Guias com achados da Shopee: amigo secreto até R$30 e R$50, lembrancinhas de Natal, presente para mãe, skincare, mesa posta e organização de cozinha e banheiro pequenos.',
      canonical: `${baseUrl}${SITE_PATH}/g/`,
      jsonLd: { '@context': 'https://schema.org', '@graph': [breadcrumbLd(baseUrl, [['Guias', `${SITE_PATH}/g/`]])] },
    },
    body,
    'page-prose',
  );
}

function shelves(items: SiteItem[], active: string | null = null): string {
  const live = liveCollections(items);
  if (live.length === 0) return '';
  const links = live
    .map((collection) => {
      const count = items.filter(collection.includes).length;
      const on = collection.slug === active;
      return `<a href="${SITE_PATH}/c/${collection.slug}/#catalogo"${on ? ' aria-current="page"' : ''}><b>${esc(collection.label)}</b> <span>${count}</span></a>`;
    })
    .join('');
  return `<nav class="shelves" aria-label="Coleções"><p class="shelves__label">Atalhos</p><div class="shelves__list">${links}</div></nav>`;
}

/** Trilha "Início > ..." em schema.org, para o Google mostrar o caminho no resultado. */
function breadcrumbLd(baseUrl: string, trail: Array<[string, string]>): object {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [['Início', '/'] as [string, string], ...trail].map(([name, url], index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: `${baseUrl}${url}`,
    })),
  };
}

/** Lista dos produtos da página, na ordem em que aparecem. */
function itemListLd(baseUrl: string, shown: SiteItem[]): object {
  return {
    '@type': 'ItemList',
    itemListElement: shown.slice(0, 50).map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: `${baseUrl}${item.path}`,
      name: item.fullTitle,
    })),
  };
}

function collectionPage(items: SiteItem[], collection: Collection, baseUrl: string): string {
  const shown = items.filter(collection.includes);
  const body = `
  <section class="spread spread--cat" aria-labelledby="capa-titulo">
    <div class="spread__cover">
      <nav class="crumbs" aria-label="Você está em"><a href="${SITE_PATH}/">Início</a> / <span aria-current="page">${esc(collection.label)}</span></nav>
      <h1 id="capa-titulo">${esc(collection.name)}</h1>
      <p>${esc(collection.blurb)}</p>
    </div>
  </section>
  ${shelves(items, collection.slug)}
  ${catalog(items, shown, collection.slug, collection.heading)}
  ${editionEnd(true)}
`;
  return layout(
    {
      title: collection.metaTitle ? `${collection.metaTitle} · ${BRAND}` : `${collection.name} · ${BRAND}`,
      description: `${collection.metaLead ?? collection.blurb} ${shown.length} achados da Shopee a partir de ${brl(Math.min(...shown.map((i) => i.price)))}.`,
      canonical: `${baseUrl}${SITE_PATH}/c/${collection.slug}/`,
      image: shown[0]?.shareImage ?? shown[0]?.pinImage ?? shown[0]?.fallback ?? null,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          breadcrumbLd(baseUrl, [[collection.label, `${SITE_PATH}/c/${collection.slug}/`]]),
          itemListLd(baseUrl, mixed(shown)),
        ],
      },
    },
    body,
    'page-category',
  );
}

function homePage(items: SiteItem[], baseUrl: string): string {
  const cheapest = [...items].sort((a, b) => a.price - b.price || byPopularity(a, b))[0];

  // Página dupla de catálogo: a capa em azul, o achado mais barato em destaque
  // no rosa. No celular o destaque some e a grade sobe para a primeira tela.
  const body = `
  <section class="spread" aria-labelledby="capa-titulo">
    <div class="spread__cover">
      <h1 id="capa-titulo">O catálogo dos achados <span class="hand">baratinhos</span></h1>
      <p>Coisas úteis da Shopee a partir de ${brl(cheapest.price)}, escolhidas todo dia.</p>
    </div>
    <a class="spread__feature" href="${cheapest.path}">
      <span class="spread__photo">${img(cheapest, { alt: '', eager: true })}</span>
      ${board(cheapest, 'hero', `<span class="board__meta">${metaLine(cheapest)}</span>`)}
      <span class="spread__caption">
        <span class="spread__name">${esc(cheapest.title)}</span>
        <span class="btn btn--line spread__cta">Ver achado</span>
      </span>
    </a>
  </section>

  ${shelves(items)}
  ${guideShelf(items)}
  ${catalog(items, items, null, 'Saindo mais <span class="hand">hoje</span>')}
  ${editionEnd(false)}
  ${howItWorks()}
`;

  return layout(
    {
      title: isChristmasSeason()
        ? `Achadinhos da Shopee e de Natal, com canal no Telegram`
        : `Achadinhos da Shopee todo dia, com canal no Telegram · ${BRAND}`,
      description: isChristmasSeason()
        ? `Achadinhos da Shopee escolhidos todo dia, com achados de Natal: ${items.length} produtos a partir de ${brl(cheapest.price)}, preço com data e canal no Telegram.`
        : `${items.length} achadinhos úteis da Shopee a partir de ${brl(cheapest.price)}, escolhidos todo dia. Preço com data, link direto e canal no Telegram.`,
      canonical: `${baseUrl}/`,
      image: `${baseUrl}${SITE_PATH}/og/home.jpg?v=${cheapest.id}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebSite',
            name: BRAND,
            url: `${baseUrl}/`,
            inLanguage: 'pt-BR',
          },
          {
            '@type': 'Organization',
            name: BRAND,
            url: `${baseUrl}/`,
            sameAs: [PINTEREST_URL],
          },
        ],
      },
    },
    body,
    'page-home',
  );
}

function categoryPage(items: SiteItem[], category: Category, baseUrl: string): string {
  const shown = items.filter((item) => item.category.slug === category.slug);
  const body = `
  <section class="spread spread--cat" aria-labelledby="capa-titulo">
    <div class="spread__cover">
      <nav class="crumbs" aria-label="Você está em"><a href="${SITE_PATH}/">Início</a> / <span aria-current="page">${esc(category.name)}</span></nav>
      <h1 id="capa-titulo">${esc(category.name)}</h1>
      <p>${esc(category.blurb)}</p>
    </div>
  </section>
  ${catalog(items, shown, category.slug, `Mais vendidos da <span class="hand">prateleira</span>`)}
  ${editionEnd(true)}
`;
  return layout(
    {
      title: `${category.name} · ${BRAND}`,
      description: `${category.blurb} ${shown.length} achados da Shopee a partir de ${brl(Math.min(...shown.map((i) => i.price)))}.`,
      canonical: `${baseUrl}${SITE_PATH}/c/${category.slug}/`,
      image: shown[0]?.shareImage ?? shown[0]?.pinImage ?? shown[0]?.fallback ?? null,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          breadcrumbLd(baseUrl, [[category.name, `${SITE_PATH}/c/${category.slug}/`]]),
          itemListLd(baseUrl, mixed(shown)),
        ],
      },
    },
    body,
    'page-category',
  );
}

/**
 * "Por que entrou na banca": só fatos tirados dos dados da oferta, comparados com
 * a própria prateleira. Dá a cada página um texto que não existe na Shopee.
 */
function whyHere(item: SiteItem, items: SiteItem[]): string[] {
  const shelf = items.filter((other) => other.category.slug === item.category.slug);
  const reasons: string[] = [];
  if (item.sold && shelf.length >= 4) {
    const rank = [...shelf].sort(byPopularity).findIndex((other) => other.id === item.id) + 1;
    if (rank > 0 && rank <= 3) reasons.push(`É o ${rank}º mais vendido entre os ${shelf.length} achados de ${item.category.name.toLowerCase()} da banca.`);
    else if (item.sold >= 1000) reasons.push(`Já passou de ${soldLabel(item.sold)} na Shopee.`);
  }
  if (item.rating && item.rating >= 4.5) reasons.push(`Nota ${oneDecimal.format(item.rating)} de 5 dada por quem comprou na Shopee.`);
  if (shelf.length >= 4) {
    const cheaper = shelf.filter((other) => other.price < item.price).length;
    if (cheaper === 0) reasons.push(`É o mais barato da prateleira de ${item.category.name.toLowerCase()}.`);
    else if (cheaper / shelf.length <= 0.25) reasons.push(`Está entre os mais baratos da prateleira de ${item.category.name.toLowerCase()}.`);
  }
  if (item.originalPrice && item.discount >= 20) reasons.push(`Estava com ${item.discount}% de desconto no dia da consulta (de ${brl(item.originalPrice)} por ${brl(item.price)}).`);
  return reasons.slice(0, 3);
}

/** Leva junto: primeiro a mesma prateleira, depois o que tem preço parecido. */
function relatedItems(item: SiteItem, items: SiteItem[], limit = 6): SiteItem[] {
  const others = items.filter((other) => other.id !== item.id);
  const same = others.filter((other) => other.category.slug === item.category.slug).sort(byPopularity).slice(0, limit);
  const near = others
    .filter((other) => !same.includes(other))
    .sort((a, b) => Math.abs(a.price - item.price) - Math.abs(b.price - item.price) || byPopularity(a, b))
    .slice(0, limit - same.length);
  return [...same, ...near];
}

function productPage(item: SiteItem, items: SiteItem[], baseUrl: string): string {
  const more = relatedItems(item, items);
  const reasons = whyHere(item, items);

  const body = `
  <article class="product">
    <figure class="product__media">
      <span class="product__photo">${img(item, { alt: item.title, eager: true })}</span>
    </figure>
    <div class="product__info">
      <nav class="crumbs" aria-label="Você está em">
        <a href="${SITE_PATH}/">Início</a> / <a href="${SITE_PATH}/c/${item.category.slug}/">${esc(item.category.name)}</a>
      </nav>
      <h1 class="product__title">${esc(item.title)}</h1>
      <p class="product__meta">${metaLine(item)}</p>
      ${board(item, 'big')}
      ${ctaButton(item, 'btn--blue btn--xl')}
      <p class="product__note">Preço visto em ${item.checkedAt}. Pode ter mudado na Shopee.</p>
      <dl class="facts">
        ${item.shop ? `<div><dt>Loja</dt><dd>${esc(item.shop)}</dd></div>` : ''}
        <div><dt>Prateleira</dt><dd><a href="${SITE_PATH}/c/${item.category.slug}/">${esc(item.category.name)}</a></dd></div>
        ${item.fullTitle !== item.title ? `<div class="facts__wide"><dt>Nome na Shopee</dt><dd>${esc(item.fullTitle)}</dd></div>` : ''}
      </dl>
      <p class="product__desc">${esc(item.description)}</p>
      ${reasons.length ? `<section class="why" aria-labelledby="por-que-titulo"><h2 id="por-que-titulo">Por que entrou na <span class="hand">banca</span></h2><ul>${reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></section>` : ''}
    </div>
  </article>

  <div class="buybar" data-buybar>
    <p class="buybar__price"><small>R$</small> ${brlNumber.format(item.price)}</p>
    ${ctaButton(item, 'btn--blue')}
  </div>

  ${more.length ? `<section class="catalog catalog--more" aria-labelledby="junto-titulo">
    <div class="catalog__head"><h2 class="catalog__title" id="junto-titulo">Leva <span class="hand">junto</span></h2></div>
    <div class="grid">
      ${more.map((other) => cell(other)).join('\n      ')}
    </div>
  </section>` : ''}
`;

  return layout(
    {
      title: productPageTitle(seoName(item), item.price),
      description: productMetaDescription(item),
      canonical: `${baseUrl}${item.path}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          breadcrumbLd(baseUrl, [
            [item.category.name, `${SITE_PATH}/c/${item.category.slug}/`],
            [item.title, item.path],
          ]),
          {
        '@type': 'Product',
        name: item.fullTitle,
        description: item.description,
        image: [item.image.startsWith('http') ? item.image : `${baseUrl}${item.image}`],
        sku: String(item.id),
        ...(item.shop ? { brand: { '@type': 'Brand', name: item.shop } } : {}),
        offers: {
          '@type': 'Offer',
          price: item.price.toFixed(2),
          priceCurrency: 'BRL',
          availability: 'https://schema.org/InStock',
          url: `${baseUrl}${item.path}`,
        },
          },
        ],
      },
      // O pin 2:3 rende melhor no Pinterest e no WhatsApp que a foto quadrada.
      image: item.shareImage ?? item.pinImage ?? item.fallback,
      type: 'product',
    },
    body,
    'page-product',
  );
}

// ---------------------------------------------------------------------------
// Ofertas da Shopee por categoria
// ---------------------------------------------------------------------------

function offerButton(offer: ShopeeOffer): string {
  return `<a class="btn" href="${esc(offer.link)}" rel="sponsored nofollow noopener" target="_blank">Ver ${esc(offer.name.toLowerCase())} na Shopee ${icon('arrow')}</a>`;
}

function offerShelf(active: string | null = null): string {
  const links = SHOPEE_OFFERS.map(
    (offer) => `<a href="${SITE_PATH}/ofertas/${offer.slug}/"${offer.slug === active ? ' aria-current="page"' : ''}><b>${esc(offer.name)}</b></a>`,
  ).join('');
  return `<nav class="shelves" aria-label="Ofertas por categoria"><p class="shelves__label"><a href="${SITE_PATH}/ofertas/">Ofertas</a></p><div class="shelves__list">${links}</div></nav>`;
}

function offerItems(items: SiteItem[], offer: ShopeeOffer): SiteItem[] {
  const found = items.filter(offer.includes).sort(byPopularity).slice(0, OFFER_ITEMS_LIMIT);
  return found.length >= OFFER_ITEMS_MIN ? found : [];
}

function offerPage(items: SiteItem[], offer: ShopeeOffer, baseUrl: string): string {
  const shown = offerItems(items, offer);
  const url = `${SITE_PATH}/ofertas/${offer.slug}/`;
  const body = `
  <section class="spread spread--cat" aria-labelledby="capa-titulo">
    <div class="spread__cover">
      <nav class="crumbs" aria-label="Você está em"><a href="${SITE_PATH}/">Início</a> / <a href="${SITE_PATH}/ofertas/">Ofertas</a> / <span aria-current="page">${esc(offer.name)}</span></nav>
      <h1 id="capa-titulo">${esc(offer.heading)}</h1>
      <p>${esc(offer.description)}</p>
    </div>
  </section>
  <article class="prose prose--guide">
    ${offer.intro.map((p) => `<p>${esc(p)}</p>`).join('\n    ')}
    <p>${offerButton(offer)}</p>
    <h2>O que conferir antes de comprar</h2>
    <ul>${offer.tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}</ul>
    <p>Preço, frete e promoções mudam a toda hora na Shopee, por isso esta página não mostra valores. Confira tudo na loja antes de fechar a compra.</p>
  </article>
  ${
    shown.length
      ? `<section class="catalog catalog--more" aria-labelledby="achados-titulo">
    <div class="catalog__head"><h2 class="catalog__title" id="achados-titulo">Achados da vitrine</h2></div>
    <div class="grid">
      ${shown.map((item) => cell(item)).join('\n      ')}
    </div>
  </section>`
      : ''
  }
  ${offerShelf(offer.slug)}
  ${editionEnd(true)}
`;
  return layout(
    {
      title: `${offer.metaTitle} · ${BRAND}`,
      description: offer.description,
      canonical: `${baseUrl}${url}`,
      image: shown[0]?.shareImage ?? shown[0]?.pinImage ?? null,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [breadcrumbLd(baseUrl, [['Ofertas', `${SITE_PATH}/ofertas/`], [offer.name, url]]), ...(shown.length ? [itemListLd(baseUrl, shown)] : [])],
      },
    },
    body,
    'page-category',
  );
}

function offersIndexPage(baseUrl: string): string {
  const body = `
  <section class="spread spread--cat" aria-labelledby="capa-titulo">
    <div class="spread__cover">
      <nav class="crumbs" aria-label="Você está em"><a href="${SITE_PATH}/">Início</a> / <span aria-current="page">Ofertas</span></nav>
      <h1 id="capa-titulo">Ofertas da Shopee por categoria</h1>
      <p>Atalhos para os departamentos da Shopee, com o que vale conferir antes de comprar em cada um.</p>
    </div>
  </section>
  <section class="prose prose--guide">
    <ul class="guides">${SHOPEE_OFFERS.map(
      (offer) => `<li><a href="${SITE_PATH}/ofertas/${offer.slug}/"><b>${esc(offer.heading)}</b></a><br>${esc(offer.description)}</li>`,
    ).join('')}</ul>
  </section>
  ${editionEnd(true)}
`;
  return layout(
    {
      title: `Ofertas da Shopee por categoria · ${BRAND}`,
      description: 'Ofertas da Shopee em beleza, saúde, eletroportáteis, mãe e bebê, pets, moda, celulares e áudio, com dicas para comprar melhor.',
      canonical: `${baseUrl}${SITE_PATH}/ofertas/`,
      jsonLd: { '@context': 'https://schema.org', '@graph': [breadcrumbLd(baseUrl, [['Ofertas', `${SITE_PATH}/ofertas/`]])] },
    },
    body,
    'page-prose',
  );
}

function consentBanner(): string {
  return `<div class="consent" data-consent hidden role="region" aria-label="Aviso de cookies">
    <p>Usamos o Google Analytics para saber quais achados interessam mais. Ele grava cookies e só liga se você aceitar. <a href="${SITE_PATH}/privacidade/">Saiba mais</a></p>
    <div class="consent__actions">
      <button type="button" class="consent__btn" data-consent-no>Recusar</button>
      <button type="button" class="consent__btn consent__btn--yes" data-consent-yes>Aceitar</button>
    </div>
  </div>`;
}

function privacyPage(baseUrl: string): string {
  const updated = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
  const body = `
  <section class="prose">
    <h1>Privacidade</h1>
    <p class="prose__date">Atualizada em ${updated}.</p>
    <h2>O que coletamos</h2>
    ${GA_ID
      ? `<p>A ${BRAND} não pede cadastro. Se você aceitar no aviso, o Google Analytics grava cookies (<code>_ga</code>) e registra páginas visitadas, cliques, tipo de aparelho e região aproximada, com o IP anonimizado. Usamos esses números só para entender quais achados interessam mais. Se você recusar, nada disso carrega.</p>
    <p>Para mudar sua escolha: <button type="button" class="consent__link" data-consent-reset>rever o aviso de cookies</button>. Como o Google trata esses dados: <a href="https://policies.google.com/privacy" rel="noopener" target="_blank">política de privacidade do Google</a>.</p>`
      : `<p>Nada. A ${BRAND} não pede cadastro, não usa cookies próprios e não tem ferramenta de rastreamento ou análise de visitas.</p>`}
    <h2>Links de afiliado</h2>
    <p>Os botões "Ver na Shopee" levam para a Shopee com um código de afiliado. Ao chegar lá, valem a política de privacidade e os cookies da Shopee.</p>
    <h2>Imagens</h2>
    <p>As fotos dos produtos são servidas por este site. Se uma delas falhar, a página carrega a original dos servidores da Shopee.</p>
    <h2>Contato</h2>
    <p>Dúvidas pelo Pinterest: <a href="${PINTEREST_URL}" rel="noopener" target="_blank">pinterest.com/achadosdobr</a>.</p>
  </section>
`;
  return layout(
    {
      title: `Privacidade · ${BRAND}`,
      description: GA_ID ? `Como a ${BRAND} trata seus dados: sem cadastro, e Google Analytics só com o seu aceite.` : `Como a ${BRAND} trata seus dados: sem cadastro, sem cookies próprios e sem rastreamento.`,
      canonical: `${baseUrl}${SITE_PATH}/privacidade/`,
    },
    body,
    'page-prose',
  );
}

function sitemap(items: SiteItem[], categories: Category[], collections: Collection[], baseUrl: string, guides: Guide[] = []): string {
  // Listas mudam quando qualquer produto delas muda: vale a data mais recente.
  const newest = (list: SiteItem[]) => list.reduce((max, item) => (item.lastmod > max ? item.lastmod : max), '');
  const urls: Array<[string, string]> = [
    ['/', newest(items)],
    ...categories.map((category): [string, string] => [
      `${SITE_PATH}/c/${category.slug}/`,
      newest(items.filter((item) => item.category.slug === category.slug)),
    ]),
    ...collections.map((collection): [string, string] => [
      `${SITE_PATH}/c/${collection.slug}/`,
      newest(items.filter(collection.includes)),
    ]),
    ...(guides.length ? [[`${SITE_PATH}/g/`, newest(items)] as [string, string]] : []),
    ...guides.map((guide): [string, string] => [`${SITE_PATH}/g/${guide.slug}/`, newest(guideItems(items, guide))]),
    [`${SITE_PATH}/ofertas/`, ''],
    ...SHOPEE_OFFERS.map((offer): [string, string] => [`${SITE_PATH}/ofertas/${offer.slug}/`, '']),
    ...items.map((item): [string, string] => [item.path, item.lastmod]),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([url, lastmod]) => `  <url><loc>${esc(baseUrl + url)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
}

// ---------------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------------

function writePage(relative: string, html: string): void {
  const file = path.join(SITE_DIR, relative, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

/** Foto de produto que saiu da vitrine não fica ocupando espaço no repositório. */
function pruneImages(items: SiteItem[]): void {
  if (!fs.existsSync(IMG_DIR)) return;
  const keep = new Set(items.map((item) => `${item.id}.webp`));
  for (const file of fs.readdirSync(IMG_DIR)) {
    if (!keep.has(file)) fs.rmSync(path.join(IMG_DIR, file));
  }
  if (!fs.existsSync(OG_DIR)) return;
  const keepOg = new Set(['home.jpg', ...items.map((item) => `${item.id}.jpg`)]);
  for (const file of fs.readdirSync(OG_DIR)) {
    if (!keepOg.has(file)) fs.rmSync(path.join(OG_DIR, file));
  }
}

export interface SiteBuildResult {
  products: number;
  categories: number;
  dir: string;
}

export async function buildSite(): Promise<SiteBuildResult> {
  const baseUrl = (process.env.SITE_BASE_URL || DEFAULT_BASE).replace(/\/+$/, '');
  const items = await loadItems(baseUrl);

  if (items.length === 0) {
    logger.warn('Nenhuma oferta liberada no feed ainda: a vitrine não foi gerada.');
    return { products: 0, categories: 0, dir: SITE_DIR };
  }

  // Páginas geradas saem e entram de novo: produto que deixou de existir não
  // pode continuar no ar com preço velho.
  for (const generated of ['p', 'c', 'g', 'ofertas', 'privacidade']) {
    fs.rmSync(path.join(SITE_DIR, generated), { recursive: true, force: true });
  }
  pruneImages(items);

  const categories = CATEGORIES.filter((category) => items.some((item) => item.category.slug === category.slug));

  await makeHomeShareImage(items);
  writePage('.', homePage(items, baseUrl));
  for (const category of categories) writePage(`c/${category.slug}`, categoryPage(items, category, baseUrl));
  const collections = liveCollections(items);
  for (const collection of collections) writePage(`c/${collection.slug}`, collectionPage(items, collection, baseUrl));
  for (const item of items) writePage(item.path.slice(SITE_PATH.length + 1), productPage(item, items, baseUrl));
  writePage('privacidade', privacyPage(baseUrl));
  writePage('ofertas', offersIndexPage(baseUrl));
  for (const offer of SHOPEE_OFFERS) writePage(`ofertas/${offer.slug}`, offerPage(items, offer, baseUrl));
  const guides = liveGuides(items);
  for (const guide of guides) writePage(`g/${guide.slug}`, guidePage(items, guide, baseUrl));
  if (guides.length > 0) writePage('g', guidesIndexPage(items, guides, baseUrl));
  fs.writeFileSync(path.join(SITE_DIR, 'sitemap.xml'), sitemap(items, categories, collections, baseUrl, guides));
  fs.writeFileSync(path.join(SITE_DIR, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`);

  const treated = items.filter((item) => item.image.startsWith(SITE_PATH)).length;
  logger.success(
    `Vitrine gerada: ${items.length} produtos (${treated} fotos tratadas) em ${categories.length} categorias e ${collections.length} coleções → ${SITE_PATH}/`,
  );
  return { products: items.length, categories: categories.length, dir: SITE_DIR };
}
