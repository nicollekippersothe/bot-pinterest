import { config } from '../config/index.js';
import { graphql, withRetry } from '../miner/affiliate-api.js';

/**
 * Teste: lista as campanhas (shopeeOfferV2) e ofertas de loja (shopOfferV2)
 * que a API de afiliados devolve para esta conta. Não grava nada.
 * Serve para decidir se a página de cupons pode ser automática.
 *
 * Uso: npm run engine:offers -- [palavra-chave]
 */

const DEFAULT_FIELDS: Record<string, string[]> = {
  shopeeOfferV2: ['offerName', 'offerType', 'commissionRate', 'imageUrl', 'offerLink', 'originalLink', 'periodStartTime', 'periodEndTime'],
  shopOfferV2: ['shopName', 'shopId', 'commissionRate', 'imageUrl', 'offerLink', 'originalLink', 'periodStartTime', 'periodEndTime'],
};

interface TypeRef { kind: string; name: string | null; ofType?: TypeRef | null }

function baseType(t: TypeRef | null | undefined): TypeRef | null {
  while (t && !t.name) t = t.ofType ?? null;
  return t ?? null;
}

/** Descobre os campos pela introspecção; se a API não permitir, usa a lista da documentação. */
async function fieldsFor(queryName: string): Promise<string[]> {
  try {
    const q = await graphql<{ __schema: { queryType: { fields: { name: string; type: TypeRef }[] } } }>(
      '{ __schema { queryType { fields { name type { kind name ofType { kind name ofType { kind name } } } } } } }',
    );
    const field = q.__schema.queryType.fields.find((f) => f.name === queryName);
    const connName = baseType(field?.type)?.name;
    if (!connName) return DEFAULT_FIELDS[queryName];
    const conn = await graphql<{ __type: { fields: { name: string; type: TypeRef }[] } }>(
      `{ __type(name: ${JSON.stringify(connName)}) { fields { name type { kind name ofType { kind name ofType { kind name } } } } } }`,
    );
    const nodeName = baseType(conn.__type.fields.find((f) => f.name === 'nodes')?.type)?.name;
    if (!nodeName) return DEFAULT_FIELDS[queryName];
    const node = await graphql<{ __type: { fields: { name: string; type: TypeRef }[] } }>(
      `{ __type(name: ${JSON.stringify(nodeName)}) { fields { name type { kind name ofType { kind name ofType { kind name } } } } } }`,
    );
    const scalars = node.__type.fields.filter((f) => ['SCALAR', 'ENUM'].includes(baseType(f.type)?.kind ?? '')).map((f) => f.name);
    console.log(`Campos de ${nodeName} (introspecção): ${node.__type.fields.map((f) => f.name).join(', ')}`);
    return scalars.length ? scalars : DEFAULT_FIELDS[queryName];
  } catch (error) {
    console.log(`Introspecção indisponível (${(error as Error).message}). Usando campos da documentação.`);
    return DEFAULT_FIELDS[queryName];
  }
}

function fmtTime(v: unknown): string {
  const n = Number(v);
  return Number.isFinite(n) && n > 1e9 ? new Date(n * 1000).toISOString().slice(0, 10) : String(v ?? '');
}

async function list(queryName: string, keyword?: string): Promise<void> {
  console.log(`\n=== ${queryName}${keyword ? ` (palavra: ${keyword})` : ''} ===`);
  const fields = await fieldsFor(queryName);
  const args = [keyword ? `keyword: ${JSON.stringify(keyword)}` : '', 'page: 1', 'limit: 50'].filter(Boolean).join(', ');
  try {
    const data = await withRetry(() =>
      graphql<Record<string, { nodes: Record<string, unknown>[] }>>(`{ ${queryName}(${args}) { nodes { ${fields.join(' ')} } } }`),
    );
    const nodes = data[queryName]?.nodes ?? [];
    console.log(`${nodes.length} resultado(s)`);
    for (const n of nodes) {
      const name = n.offerName ?? n.shopName ?? '(sem nome)';
      const period = n.periodStartTime || n.periodEndTime ? ` | ${fmtTime(n.periodStartTime)} até ${fmtTime(n.periodEndTime)}` : '';
      console.log(`- ${name}${period}`);
      for (const [k, v] of Object.entries(n)) {
        if (!['offerName', 'shopName', 'periodStartTime', 'periodEndTime'].includes(k)) console.log(`    ${k}: ${v}`);
      }
    }
  } catch (error) {
    console.log(`Falhou: ${(error as Error).message}`);
  }
}

async function main(): Promise<void> {
  if (!config.affiliateApi.appId || !config.affiliateApi.secret) {
    console.error('Faltam AFFILIATE_APP_ID e AFFILIATE_SECRET.');
    process.exit(1);
  }
  const keyword = process.argv[2]?.trim() || undefined;
  await list('shopeeOfferV2', keyword);
  await list('shopOfferV2', keyword);
}

main();
