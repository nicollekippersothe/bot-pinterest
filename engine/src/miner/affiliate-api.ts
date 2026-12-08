import { createHash } from 'node:crypto';
import { config } from '../config/index.js';
import { filterNewOffers } from '../database/offers.js';
import { logger } from '../utils/logger.js';
import { enrichFromDatafeed } from './datafeed.js';
import { enrichFromProductPages } from './product-page.js';
import type { MinedOffer, Miner, MinerOptions } from './types.js';

/**
 * Minerador pela API de Afiliados da Shopee (GraphQL).
 *
 * Substitui o CSV gerado à mão no painel: a API devolve produtos com comissão,
 * vendas e nota, e o `offerLink` já é o link rastreado da SUA conta. Assim o
 * estoque não acaba mais quando o lote do painel termina.
 *
 * Credenciais: AFFILIATE_APP_ID e AFFILIATE_SECRET (affiliate.shopee.com.br,
 * seção de API aberta). Nunca versione.
 */

const ENDPOINT = 'https://open-api.affiliate.shopee.com.br/graphql';
const BASE_FIELDS = 'itemId shopId productName price sales ratingStar commissionRate offerLink productLink';

export interface ApiNode {
  itemId: string | number;
  shopId: string | number;
  productName: string;
  price: string | number;
  sales?: string | number | null;
  ratingStar?: string | number | null;
  commissionRate?: string | number | null;
  offerLink?: string | null;
  productLink?: string | null;
  imageUrl?: string | null;
}

/** Quando o campo de imagem não existe na API, desliga e segue sem ele (o datafeed completa). */
let imageFieldAvailable = true;

async function graphql<T>(query: string): Promise<T> {
  const { appId, secret } = config.affiliateApi;
  const timestamp = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({ query });
  const signature = createHash('sha256').update(`${appId}${timestamp}${payload}${secret}`).digest('hex');

  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
    },
    body: payload,
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await response.json().catch(() => ({}))) as { data?: T; errors?: { message: string }[] };
  if (!response.ok || json.errors?.length) {
    throw new Error(`API de afiliados: ${JSON.stringify(json.errors ?? response.status)}`);
  }
  return json.data as T;
}

/** Repete chamadas que falham por erro transitório da API ("System Error" aparece em páginas aleatórias). */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 3, delayMs = 1500): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const transient = /System Error|10000|timeout|aborted|fetch failed/i.test((error as Error).message);
      if (!transient || attempt === attempts) break;
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
  throw lastError;
}

async function fetchNodes(keyword: string, page: number, sort: number): Promise<ApiNode[]> {
  const build = (withImage: boolean) =>
    `{ productOfferV2(keyword: ${JSON.stringify(keyword)}, sortType: ${sort}, page: ${page}, limit: 40) { nodes { ${BASE_FIELDS}${withImage ? ' imageUrl' : ''} } } }`;

  try {
    const data = await withRetry(() => graphql<{ productOfferV2: { nodes: ApiNode[] } }>(build(imageFieldAvailable)));
    return data.productOfferV2.nodes ?? [];
  } catch (error) {
    if (imageFieldAvailable && /imageUrl/i.test((error as Error).message)) {
      logger.warn('A API não expõe imageUrl; seguindo sem ele (o datafeed completa a imagem).');
      imageFieldAvailable = false;
      const data = await withRetry(() => graphql<{ productOfferV2: { nodes: ApiNode[] } }>(build(false)));
      return data.productOfferV2.nodes ?? [];
    }
    throw error;
  }
}

/** Converte um item da API no contrato único do pipeline. Devolve null se faltar o essencial. */
export function mapNode(node: ApiNode): MinedOffer | null {
  const itemId = String(node.itemId ?? '');
  const shopId = String(node.shopId ?? '');
  const price = Number(node.price);
  const title = (node.productName ?? '').trim();
  const offerLink = (node.offerLink ?? '').trim();

  // Sem link rastreado, publicar geraria clique sem comissão.
  if (!itemId || !shopId || !title || !offerLink || !(price > 0)) return null;

  // A API devolve a taxa como fração (0,13); o contrato usa percentual (13).
  const rawRate = Number(node.commissionRate);
  const commissionRate = Number.isFinite(rawRate) && rawRate > 0 ? (rawRate <= 1 ? rawRate * 100 : rawRate) : null;
  const sold = Number(node.sales);
  const rating = Number(node.ratingStar);

  return {
    productKey: `shopee:${shopId}.${itemId}`,
    platform: 'shopee',
    title,
    originalUrl: `https://shopee.com.br/product/${shopId}/${itemId}`,
    affiliateUrl: offerLink,
    imageUrl: node.imageUrl?.trim() || null,
    price,
    originalPrice: null,
    discount: 0,
    rating: Number.isFinite(rating) && rating > 0 ? rating : null,
    sold: Number.isFinite(sold) && sold > 0 ? sold : null,
    category: null,
    commissionRate,
    commissionValue: commissionRate ? (price * commissionRate) / 100 : null,
    shopName: null,
  };
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True se o título tem alguma palavra proibida (palavra inteira, para "carro" não pegar "carrinho"). */
export function isOffNiche(title: string, terms = config.affiliateApi.blockTerms): boolean {
  if (terms.length === 0) return false;
  const parts = terms.map((term) => (term.endsWith('*') ? `${escapeRegex(term.slice(0, -1))}\\w*` : escapeRegex(term)));
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join('|')})(?![\\p{L}\\p{N}])`, 'iu').test(title);
}

/** Quais critérios reprovam a oferta (vazio = passa). Usado só para diagnóstico no log. */
export function failedFilters(offer: MinedOffer): string[] {
  const { minCommission, minSales, minRating, maxPrice } = config.affiliateApi;
  const failed: string[] = [];
  if (maxPrice > 0 && offer.price > maxPrice) failed.push('preço');
  if (isOffNiche(offer.title)) failed.push('fora do nicho');
  if ((offer.commissionRate ?? 0) < minCommission) failed.push('comissão');
  if ((offer.sold ?? 0) < minSales) failed.push('vendas');
  if ((offer.rating ?? 0) < minRating) failed.push('nota');
  return failed;
}

/** Critério mínimo de qualidade: comissão, vendas e nota. */
export function passesFilters(offer: MinedOffer): boolean {
  return failedFilters(offer).length === 0;
}

function payout(offer: MinedOffer): number {
  return offer.commissionValue ?? 0;
}

const TITLE_STOPWORDS = new Set([
  'kit', 'conjunto', 'jogo', 'combo', 'com', 'para', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'a', 'o', 'um', 'uma',
  'novo', 'nova', 'premium', 'original', 'top', 'pronta', 'entrega',
]);

/** Palavras significativas do título, sem acento, em minúsculas e no singular simples ("potes" -> "pote"). */
export function titleTokens(title: string): string[] {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((word) => word.length > 2 && !TITLE_STOPWORDS.has(word))
    .map((word) => (word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word));
}

function jaccard(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let shared = 0;
  for (const word of setA) if (setB.has(word)) shared++;
  const union = setA.size + setB.size - shared;
  return union === 0 ? 0 : shared / union;
}

/**
 * Escolhe `limit` ofertas sem repetir o mesmo tipo de produto. Percorre na ordem recebida (já por comissão) e pula
 * a oferta quando o título é parecido demais com um já escolhido ou quando as duas primeiras palavras do título
 * (onde o título da Shopee costuma dizer o que é o produto) já apareceram `maxPerFamily` vezes.
 * Se a variedade não bastar, completa com o que sobrou, para a fila nunca ficar vazia.
 */
export function pickDiverse(sorted: MinedOffer[], limit: number, maxPerFamily = 2, maxSimilarity = 0.5): MinedOffer[] {
  const picked: MinedOffer[] = [];
  const pickedTokens: string[][] = [];
  const headCount = new Map<string, number>();
  const skipped: MinedOffer[] = [];

  for (const offer of sorted) {
    if (picked.length >= limit) break;
    const tokens = titleTokens(offer.title);
    const heads = tokens.slice(0, 2);
    const tooSimilar = pickedTokens.some((other) => jaccard(tokens, other) >= maxSimilarity);
    const familyFull = heads.some((head) => (headCount.get(head) ?? 0) >= maxPerFamily);
    if (tooSimilar || familyFull) {
      skipped.push(offer);
      continue;
    }
    picked.push(offer);
    pickedTokens.push(tokens);
    for (const head of heads) headCount.set(head, (headCount.get(head) ?? 0) + 1);
  }

  for (const offer of skipped) {
    if (picked.length >= limit) break;
    picked.push(offer);
  }
  return picked;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const apiMiner: Miner = {
  name: 'api',

  async mine(options: MinerOptions = {}): Promise<MinedOffer[]> {
    const { appId, secret, pages, sorts } = config.affiliateApi;
    if (!appId || !secret) {
      throw new Error('Fonte "api" exige AFFILIATE_APP_ID e AFFILIATE_SECRET.');
    }

    const limit = options.limit ?? 10;
    const keywords = options.keywords?.length ? options.keywords : config.miner.keywords;

    const byKey = new Map<string, MinedOffer>();
    let calls = 0;
    let failures = 0;
    let lastError = '';

    const sortList = sorts.length > 0 ? sorts : [2];
    for (const keyword of keywords) {
      for (const sort of sortList) {
        for (let page = 1; page <= pages; page++) {
          calls++;
          try {
            for (const node of await fetchNodes(keyword, page, sort)) {
              const offer = mapNode(node);
              if (offer && !byKey.has(offer.productKey)) byKey.set(offer.productKey, offer);
            }
          } catch (error) {
            failures++;
            lastError = (error as Error).message;
            logger.warn(`"${keyword}" ordem ${sort} página ${page}: ${lastError}`);
          }
          await sleep(300);
        }
      }
    }

    // Se TODAS as chamadas falharam, é problema de credencial ou de API: não pode passar em silêncio.
    if (calls > 0 && failures === calls) {
      throw new Error(`Todas as ${calls} chamadas à API de afiliados falharam. Último erro: ${lastError}`);
    }

    const candidates = [...byKey.values()];
    const good = candidates.filter(passesFilters);
    // Mostra por que os produtos caem: sem isso, "poucos passam" não diz qual filtro está apertado demais.
    const reasons: Record<string, number> = {};
    for (const offer of candidates) for (const reason of failedFilters(offer)) reasons[reason] = (reasons[reason] ?? 0) + 1;
    logger.info(`Reprovados por critério (um produto pode ter mais de um): ${JSON.stringify(reasons)}`);
    // Só o que ainda não está no banco: sem isso o topo do ranking é sempre o mesmo.
    const fresh = filterNewOffers(good);
    logger.info(
      `API de afiliados: ${candidates.length} produtos, ${good.length} passam nos filtros, ${fresh.length} inéditos`,
    );

    // Variedade antes do corte: sem isso, 12 potes quase iguais ocupam o topo do ranking por comissão.
    const ranked = fresh.sort((a, b) => payout(b) - payout(a));
    const shortlist = pickDiverse(ranked, limit * 2);
    const needsImage = shortlist.some((offer) => !offer.imageUrl);
    const enriched = needsImage ? await enrichFromProductPages(await enrichFromDatafeed(shortlist)) : shortlist;

    const withImage = enriched.filter((offer) => offer.imageUrl);
    if (withImage.length < enriched.length) {
      logger.warn(`${enriched.length - withImage.length} produto(s) sem imagem foram pulados.`);
    }
    return withImage.slice(0, limit);
  },
};
