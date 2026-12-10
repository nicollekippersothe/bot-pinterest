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

export async function graphql<T>(query: string): Promise<T> {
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

/** Pega o melhor de cada palavra de busca, depois o segundo melhor de cada uma, e assim por diante. */
export function interleaveByTerm(sorted: MinedOffer[]): MinedOffer[] {
  const queues = new Map<string, MinedOffer[]>();
  for (const offer of sorted) {
    const term = offer.searchTerm ?? '';
    const queue = queues.get(term) ?? [];
    queue.push(offer);
    queues.set(term, queue);
  }
  const out: MinedOffer[] = [];
  const lists = [...queues.values()];
  for (let round = 0; out.length < sorted.length; round++) {
    for (const list of lists) if (list[round]) out.push(list[round]);
  }
  return out;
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
              if (offer && !byKey.has(offer.productKey)) byKey.set(offer.productKey, { ...offer, searchTerm: keyword });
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

    // Revezamento entre palavras de busca: ordenar só pela comissão deixaria um tema
    // (o que paga mais) tomar o lote inteiro, e as coleções de Natal ou beleza ficariam vazias.
    const shortlist = interleaveByTerm(fresh.sort((a, b) => payout(b) - payout(a))).slice(0, limit * 3);
    const needsImage = shortlist.some((offer) => !offer.imageUrl);
    const enriched = needsImage ? await enrichFromProductPages(await enrichFromDatafeed(shortlist)) : shortlist;

    const withImage = enriched.filter((offer) => offer.imageUrl);
    if (withImage.length < enriched.length) {
      logger.warn(`${enriched.length - withImage.length} produto(s) sem imagem foram pulados.`);
    }
    return withImage.slice(0, limit);
  },
};
