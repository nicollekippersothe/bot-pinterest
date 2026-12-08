import fs from 'node:fs';
import path from 'node:path';
import { config, PUBLIC_DIR } from '../config/index.js';
import { getDb } from '../database/db.js';
import type { OfferRow } from '../database/offers.js';
import { OFFER_STATUS } from '../database/schema.js';
import { treatProductPhoto } from '../processor/photo.js';
import { logger } from '../utils/logger.js';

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
const BRAND = 'Achados BR';
const PINTEREST_URL = 'https://www.pinterest.com/achadosdobr/';
const DEFAULT_BASE = 'https://bot-pinterest.vercel.app';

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
    blurb: 'Lençóis, tira-manchas e panos que duram.',
    match: /len[cç]ol|percarbonato|tira manchas|alvejante|panos? de limpeza|areia/i,
  },
  {
    slug: 'beleza',
    name: 'Beleza e cuidado',
    blurb: 'Cabelo, pele e higiene com nota alta.',
    match: /depilat|queratina|m[aá]scara|shampoo|condicionador|escova de dentes|acne|hidrocol|creatina/i,
  },
  {
    slug: 'decoracao',
    name: 'Decoração',
    blurb: 'Quadros, plantas e detalhes para a casa.',
    match: /quadro|arranjo|vaso|decorat|fita dupla/i,
  },
  {
    slug: 'outros',
    name: 'Outros',
    blurb: 'O que não cabe nas outras prateleiras.',
    match: /.*/,
  },
];

function categorize(offer: OfferRow): Category {
  const haystack = `${offer.category ?? ''} ${offer.title}`;
  return CATEGORIES.find((category) => category.match.test(haystack)) ?? CATEGORIES[CATEGORIES.length - 1];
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

/** Preço com o "R$" menor, como na etiqueta de feira. */
function priceHtml(value: number): string {
  const [int, cents] = brlNumber.format(value).split(',');
  return `<span class="cur">R$</span>${int}<span class="cents">,${cents}</span>`;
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
// Ícones: desenhados em SVG, traço único de 1.6, nada de caractere unicode.
// ---------------------------------------------------------------------------

const ICONS = {
  arrow: '<path d="M7 17 17 7M8 7h9v9"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor" stroke="none"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  pin: '<path d="M12 21v-6m0 0c3.3 0 6-2.4 6-5.5S15.3 3.5 12 3.5 6 6 6 9.5 8.7 15 12 15Z"/>',
} as const;

function icon(name: keyof typeof ICONS, cls = 'ico'): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
}

// ---------------------------------------------------------------------------
// Modelo da vitrine
// ---------------------------------------------------------------------------

interface SiteItem {
  id: number;
  title: string;
  description: string;
  category: Category;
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
  link: string;
  path: string;
  /** Data em que o preço foi consultado. */
  checkedAt: string;
  /** Ordem de entrada na vitrine (maior = mais novo). */
  addedAt: number;
}

async function toSiteItem(offer: OfferRow, baseUrl: string): Promise<SiteItem | null> {
  const pinFile = offer.pin_image_path ? path.basename(offer.pin_image_path) : null;
  const pinOnDisk = pinFile && fs.existsSync(path.join(PUBLIC_DIR, 'pins', pinFile));
  const pinImage = pinOnDisk ? `${baseUrl}/pins/${pinFile}` : null;
  const remote = offer.image_url ?? pinImage;
  if (!remote) return null;

  const treated = offer.image_url
    ? await treatProductPhoto(offer.image_url, path.join(IMG_DIR, `${offer.id}.webp`))
    : false;

  const title = cleanTitle(offer.title);
  const description = offer.pin_description?.trim() || `${title} por ${brl(offer.price)} na Shopee.`;

  return {
    id: offer.id,
    title,
    description,
    category: categorize(offer),
    price: offer.price,
    originalPrice: offer.original_price && offer.original_price > offer.price ? offer.original_price : null,
    discount: offer.discount,
    rating: offer.rating,
    sold: offer.sold,
    shop: offer.shop_name,
    image: treated ? `${SITE_PATH}/img/${offer.id}.webp` : remote,
    fallback: treated ? remote : pinImage,
    pinImage,
    link: offer.affiliate_url,
    path: `${SITE_PATH}/p/${offer.id}-${slugify(title)}/`,
    checkedAt: dateBR(offer.created_at),
    addedAt: Date.parse(offer.feed_at ?? offer.created_at) || offer.id,
  };
}

/** Só entra na vitrine o que já foi liberado no feed: mesmo critério do Pinterest. */
async function loadItems(baseUrl: string): Promise<SiteItem[]> {
  const rows = getDb()
    .prepare(
      `SELECT * FROM offers
       WHERE status IN (?, ?) AND feed_at IS NOT NULL
       ORDER BY feed_at DESC`,
    )
    .all(OFFER_STATUS.PROCESSED, OFFER_STATUS.POSTED) as OfferRow[];

  const items: SiteItem[] = [];
  for (const row of rows) {
    const item = await toSiteItem(row, baseUrl);
    if (item) items.push(item);
  }
  return items;
}

/** "Em alta": mais vendidos primeiro, nota como desempate. É a ordem padrão da vitrine. */
function byPopularity(a: SiteItem, b: SiteItem): number {
  return (b.sold ?? 0) - (a.sold ?? 0) || (b.rating ?? 0) - (a.rating ?? 0);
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
}

function layout(meta: PageMeta, body: string, bodyClass = ''): string {
  const image = meta.image
    ? `<meta property="og:image" content="${esc(meta.image)}">
  <meta name="twitter:card" content="summary_large_image">`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(meta.title)}</title>
  <meta name="description" content="${esc(meta.description)}">
  <link rel="canonical" href="${esc(meta.canonical)}">
  <meta name="theme-color" content="#F2EDE4">
  <meta property="og:site_name" content="${BRAND}">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:type" content="${meta.type ?? 'website'}">
  <meta property="og:title" content="${esc(meta.title)}">
  <meta property="og:description" content="${esc(meta.description)}">
  <meta property="og:url" content="${esc(meta.canonical)}">
  ${image}
  <link rel="preload" href="${SITE_PATH}/assets/fonts/instrument-serif-400.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${SITE_PATH}/assets/fonts/instrument-sans-var.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${SITE_PATH}/assets/site.css">
  <script>document.documentElement.classList.add('js')</script>
  <script src="${SITE_PATH}/assets/site.js" defer></script>
</head>
<body class="${bodyClass}">
  <a class="skip" href="#conteudo">Pular para os produtos</a>
  <p class="disclosure">Links de afiliado: se você comprar, a gente ganha uma comissão. O preço é o mesmo pra você.</p>
  ${header()}
  <main id="conteudo">
${body}
  </main>
  ${footer()}
</body>
</html>
`;
}

function header(): string {
  return `<header class="site-header shell">
    <a class="wordmark" href="${SITE_PATH}/" aria-label="${BRAND}, página inicial">Achados <span>BR</span></a>
    <nav class="site-nav" aria-label="Principal">
      <a href="${SITE_PATH}/#catalogo">Achados</a>
      <a href="${PINTEREST_URL}" rel="noopener" target="_blank">Pinterest</a>
    </nav>
  </header>`;
}

function footer(): string {
  const year = new Date().getFullYear();
  return `<footer class="site-footer">
    <div class="shell footer-grid">
      <p class="footer-mark" aria-hidden="true">Achados</p>
      <nav class="footer-links" aria-label="Rodapé">
        <a href="${PINTEREST_URL}" rel="noopener" target="_blank">Pinterest</a>
        <a href="${SITE_PATH}/#como-funciona">Como a gente ganha</a>
        <a href="${SITE_PATH}/privacidade/">Privacidade</a>
      </nav>
      <p class="footer-note">© ${year} ${BRAND}. Preços e estoque podem mudar na Shopee.</p>
    </div>
  </footer>`;
}

function meta(item: SiteItem): string {
  const parts: string[] = [];
  if (item.rating) {
    parts.push(`<span class="rating">${icon('star', 'ico ico--star')}${oneDecimal.format(item.rating)}<span class="sr"> de 5</span></span>`);
  }
  const sold = soldLabel(item.sold);
  if (sold) parts.push(`<span>${sold}</span>`);
  return parts.length ? `<p class="meta">${parts.join('')}</p>` : '';
}

/**
 * Etiqueta de preço: o movimento-assinatura da vitrine. Papel com furo e
 * barbante, como as etiquetas de bazar onde se garimpa achado. Aparece só no
 * preço, em todo card e na página do produto, e em nenhum outro lugar.
 */
function tag(item: SiteItem, size: 'card' | 'big' = 'card'): string {
  const old = item.originalPrice ? `<s class="tag__old">${brl(item.originalPrice)}</s>` : '';
  return `<p class="tag tag--${size}">${old}<span class="tag__price">${priceHtml(item.price)}</span></p>`;
}

function ctaButton(item: SiteItem, extraClass: string): string {
  // rel="sponsored": é o que o Google pede para link de afiliado.
  return `<a class="btn ${extraClass}" href="${esc(item.link)}" rel="sponsored nofollow noopener" target="_blank">Ver na Shopee ${icon('arrow')}</a>`;
}

function img(item: SiteItem, opts: { alt: string; eager?: boolean; size?: number }): string {
  const size = opts.size ?? 720;
  return `<img src="${esc(item.image)}" alt="${esc(opts.alt)}" width="${size}" height="${size}" loading="${opts.eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer"${item.fallback ? ` data-fallback="${esc(item.fallback)}"` : ''}>`;
}

function card(item: SiteItem, eager = false): string {
  return `<article class="card" data-cat="${item.category.slug}" data-price="${item.price}" data-sold="${item.sold ?? 0}" data-added="${item.addedAt}" data-q="${esc(searchKey(`${item.title} ${item.category.name}`))}">
      <a class="card__media" href="${item.path}" tabindex="-1" aria-hidden="true">
        ${img(item, { alt: '', eager })}
        ${tag(item)}
      </a>
      <div class="card__body">
        <h3 class="card__title"><a href="${item.path}">${esc(item.title)}</a></h3>
        ${meta(item)}
        <p class="sr">Preço: ${brl(item.price)}</p>
        ${ctaButton(item, 'btn--soft')}
      </div>
    </article>`;
}

function chips(items: SiteItem[], active: string | null): string {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.category.slug, (counts.get(item.category.slug) ?? 0) + 1);

  const all = `<a class="chip${active ? '' : ' is-active'}" href="${SITE_PATH}/#catalogo"${active ? '' : ' aria-current="page"'}>Todos <span>${items.length}</span></a>`;
  const rest = CATEGORIES.filter((category) => counts.has(category.slug))
    .map((category) => {
      const on = category.slug === active;
      return `<a class="chip${on ? ' is-active' : ''}" href="${SITE_PATH}/c/${category.slug}/#catalogo"${on ? ' aria-current="page"' : ''}>${esc(category.name)} <span>${counts.get(category.slug)}</span></a>`;
    })
    .join('');
  return `<nav class="chips" aria-label="Categorias">${all}${rest}</nav>`;
}

function catalog(allItems: SiteItem[], shown: SiteItem[], active: string | null): string {
  const sorted = [...shown].sort(byPopularity);
  return `<section class="catalog" id="catalogo" aria-label="Produtos">
    <div class="toolbar shell">
      ${chips(allItems, active)}
      <div class="toolbar__tools">
        <label class="search">
          ${icon('search')}
          <span class="sr">Buscar nos achados</span>
          <input type="search" data-search placeholder="Buscar achado" autocomplete="off" enterkeyhint="search">
        </label>
        <label class="sort">
          <span class="sr">Ordenar por</span>
          <select data-sort>
            <option value="popular">Em alta</option>
            <option value="new">Novidades</option>
            <option value="price">Menor preço</option>
          </select>
        </label>
      </div>
    </div>
    <p class="shell results" data-results aria-live="polite">${shown.length} ${shown.length === 1 ? 'achado' : 'achados'}</p>
    <div class="shell">
      <div class="grid" data-grid>
        ${sorted.map((item, i) => card(item, i < 4)).join('\n        ')}
      </div>
      <div class="empty" data-empty hidden>
        <p class="empty__title">Nada com esse nome por aqui.</p>
        <p>Tente outra palavra ou veja todos os achados.</p>
        <button class="btn btn--line" type="button" data-clear>${icon('close')} Limpar busca</button>
      </div>
      <div class="catalog-end">
        <p class="catalog-end__title">Você viu ${active ? 'tudo desta prateleira' : 'todos os achados de hoje'}.</p>
        <p>Entra produto novo todo dia de manhã. No Pinterest você vê primeiro.</p>
        <a class="btn btn--line" href="${PINTEREST_URL}" rel="noopener" target="_blank">${icon('pin')} Seguir no Pinterest</a>
      </div>
    </div>
  </section>`;
}

function rail(items: SiteItem[], heading: string, id: string): string {
  if (items.length < 3) return '';
  return `<section class="section section--rail" aria-labelledby="${id}">
    <h2 class="t-h2 shell" id="${id}">${heading}</h2>
    <div class="rail" data-rail tabindex="0" aria-label="${esc(heading.replace(/<[^>]+>/g, ' '))}">
      ${items.map((item) => card(item)).join('\n      ')}
    </div>
  </section>`;
}

function howItWorks(): string {
  return `<section class="section how" id="como-funciona" aria-labelledby="como-titulo">
    <div class="shell how__grid">
      <h2 class="t-h2" id="como-titulo">Como a<br>gente ganha</h2>
      <div class="how__text">
        <p class="t-lead">Os links daqui são de afiliado. Quando você compra na Shopee depois de clicar, a loja paga uma comissão pra gente. Você paga o mesmo preço.</p>
        <p>O preço de cada produto é consultado no dia em que ele entra no site. Promoção acaba e estoque muda, então confira o valor final na Shopee antes de fechar a compra.</p>
        <p>Entram aqui produtos com avaliação alta e preço baixo, na maior parte para casa e cozinha. A compra, a entrega e a garantia são todas com a Shopee e com a loja vendedora.</p>
      </div>
    </div>
  </section>`;
}

// ---------------------------------------------------------------------------
// Páginas
// ---------------------------------------------------------------------------

function homePage(items: SiteItem[], baseUrl: string): string {
  const cheapest = Math.min(...items.map((item) => item.price));
  const top = [...items].sort(byPopularity)[0];

  // A home é a vitrine. Nada de hero de vitrine com painel de números: o título
  // diz o que é e a grade começa logo abaixo, dentro da primeira tela.
  const body = `
  <section class="hero shell" aria-labelledby="hero-titulo">
    <h1 class="hero__title" id="hero-titulo">
      <span class="line"><span>Achadinhos que</span></span>
      <span class="line"><span>valem <em>o clique.</em></span></span>
    </h1>
    <p class="hero__lead">Casa, cozinha e organização na Shopee, com nota alta e a partir de ${brl(cheapest)}. A gente separa, você compra direto na loja.</p>
  </section>

  ${catalog(items, items, null)}

  ${howItWorks()}
`;

  return layout(
    {
      title: `${BRAND} · Achadinhos da Shopee com nota alta e preço baixo`,
      description: `${items.length} achados de casa, cozinha e organização na Shopee, a partir de ${brl(cheapest)}. Preços conferidos e links diretos para a loja.`,
      canonical: `${baseUrl}${SITE_PATH}/`,
      image: top?.pinImage ?? top?.fallback ?? null,
    },
    body,
    'page-home',
  );
}

function categoryPage(items: SiteItem[], category: Category, baseUrl: string): string {
  const shown = items.filter((item) => item.category.slug === category.slug);
  const body = `
  <section class="hero hero--cat shell">
    <nav class="crumbs" aria-label="Você está em"><a href="${SITE_PATH}/">Início</a><span aria-hidden="true">/</span><span aria-current="page">${esc(category.name)}</span></nav>
    <h1 class="hero__title">${esc(category.name)}</h1>
    <p class="hero__lead">${esc(category.blurb)}</p>
  </section>
  ${catalog(items, shown, category.slug)}
`;
  return layout(
    {
      title: `${category.name} · ${BRAND}`,
      description: `${category.blurb} ${shown.length} achados da Shopee a partir de ${brl(Math.min(...shown.map((i) => i.price)))}.`,
      canonical: `${baseUrl}${SITE_PATH}/c/${category.slug}/`,
      image: shown[0]?.pinImage ?? shown[0]?.fallback ?? null,
    },
    body,
    'page-category',
  );
}

function productPage(item: SiteItem, items: SiteItem[], baseUrl: string): string {
  const related = items
    .filter((other) => other.id !== item.id && other.category.slug === item.category.slug)
    .sort(byPopularity)
    .slice(0, 10);
  const fill = related.length < 4
    ? items.filter((other) => other.id !== item.id && !related.includes(other)).sort(byPopularity).slice(0, 8 - related.length)
    : [];

  const body = `
  <article class="product shell">
    <nav class="crumbs" aria-label="Você está em">
      <a href="${SITE_PATH}/">Início</a><span aria-hidden="true">/</span><a href="${SITE_PATH}/c/${item.category.slug}/">${esc(item.category.name)}</a>
    </nav>
    <div class="product__grid">
      <figure class="product__media">
        ${img(item, { alt: item.title, eager: true })}
      </figure>
      <div class="product__info">
        <h1 class="product__title">${esc(item.title)}</h1>
        ${meta(item)}
        ${tag(item, 'big')}
        ${ctaButton(item, 'btn--cta btn--xl')}
        <p class="product__note">Preço visto em ${item.checkedAt}. Pode ter mudado na Shopee.</p>
        <div class="product__desc">
          <p>${esc(item.description)}</p>
          ${item.shop ? `<p class="product__shop">Vendido por ${esc(item.shop)}</p>` : ''}
        </div>
      </div>
    </div>
  </article>

  <div class="buybar" data-buybar>
    <p class="buybar__price">${priceHtml(item.price)}</p>
    ${ctaButton(item, 'btn--cta')}
  </div>

  ${rail([...related, ...fill], related.length >= 4 ? `Mais de<br>${esc(item.category.name.toLowerCase())}` : 'Você também<br>vai gostar', 'relacionados-titulo')}
`;

  return layout(
    {
      title: `${item.title} por ${brl(item.price)} · ${BRAND}`,
      description: item.description.slice(0, 160),
      canonical: `${baseUrl}${item.path}`,
      // O pin 2:3 rende melhor no Pinterest e no WhatsApp que a foto quadrada.
      image: item.pinImage ?? item.fallback,
      type: 'product',
    },
    body,
    'page-product',
  );
}

function privacyPage(baseUrl: string): string {
  const updated = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
  const body = `
  <section class="prose shell">
    <h1 class="t-h1">Privacidade</h1>
    <p class="prose__date">Atualizada em ${updated}.</p>
    <h2>O que coletamos</h2>
    <p>Nada. O ${BRAND} não pede cadastro, não usa cookies próprios e não tem ferramenta de rastreamento ou análise de visitas.</p>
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
      description: `Como o ${BRAND} trata seus dados: sem cadastro, sem cookies próprios e sem rastreamento.`,
      canonical: `${baseUrl}${SITE_PATH}/privacidade/`,
    },
    body,
    'page-prose',
  );
}

function sitemap(items: SiteItem[], categories: Category[], baseUrl: string): string {
  const urls = [
    `${SITE_PATH}/`,
    ...categories.map((category) => `${SITE_PATH}/c/${category.slug}/`),
    ...items.map((item) => item.path),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${esc(baseUrl + url)}</loc></url>`).join('\n')}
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
}

export interface SiteBuildResult {
  products: number;
  categories: number;
  dir: string;
}

export async function buildSite(): Promise<SiteBuildResult> {
  const baseUrl = (config.publicBaseUrl || DEFAULT_BASE).replace(/\/+$/, '');
  const items = await loadItems(baseUrl);

  if (items.length === 0) {
    logger.warn('Nenhuma oferta liberada no feed ainda: a vitrine não foi gerada.');
    return { products: 0, categories: 0, dir: SITE_DIR };
  }

  // Páginas geradas saem e entram de novo: produto que deixou de existir não
  // pode continuar no ar com preço velho.
  for (const generated of ['p', 'c', 'privacidade']) {
    fs.rmSync(path.join(SITE_DIR, generated), { recursive: true, force: true });
  }
  pruneImages(items);

  const categories = CATEGORIES.filter((category) => items.some((item) => item.category.slug === category.slug));

  writePage('.', homePage(items, baseUrl));
  for (const category of categories) writePage(`c/${category.slug}`, categoryPage(items, category, baseUrl));
  for (const item of items) writePage(item.path.slice(SITE_PATH.length + 1), productPage(item, items, baseUrl));
  writePage('privacidade', privacyPage(baseUrl));
  fs.writeFileSync(path.join(SITE_DIR, 'sitemap.xml'), sitemap(items, categories, baseUrl));

  const treated = items.filter((item) => item.image.startsWith(SITE_PATH)).length;
  logger.success(
    `Vitrine gerada: ${items.length} produtos (${treated} fotos tratadas) em ${categories.length} categorias → ${SITE_PATH}/`,
  );
  return { products: items.length, categories: categories.length, dir: SITE_DIR };
}
