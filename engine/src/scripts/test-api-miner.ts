/**
 * Teste da fonte "api" sem rede e sem credenciais: troca o fetch por uma resposta simulada.
 * Uso: npm run engine:test:api
 */
import assert from 'node:assert/strict';

process.env.AFFILIATE_APP_ID = 'teste';
process.env.AFFILIATE_SECRET = 'segredo';
process.env.DATABASE_PATH = ':memory:';

const { mapNode, passesFilters, withRetry, failedFilters, isOffNiche } = await import('../miner/affiliate-api.js');

// 1) Mapeamento: taxa em fração vira percentual; link rastreado é obrigatório.
const bom = mapNode({
  itemId: 111, shopId: 222, productName: ' Tábua de Corte ', price: '24.79', sales: 5000,
  ratingStar: '4.8', commissionRate: '0.13', offerLink: 'https://s.shopee.com.br/abc',
});
assert.ok(bom, 'oferta válida deve mapear');
assert.equal(bom.productKey, 'shopee:222.111');
assert.equal(bom.title, 'Tábua de Corte');
assert.equal(bom.commissionRate, 13);
assert.equal(bom.affiliateUrl, 'https://s.shopee.com.br/abc');
assert.equal(bom.originalUrl, 'https://shopee.com.br/product/222/111');
assert.ok(Math.abs((bom.commissionValue ?? 0) - 3.2227) < 0.001);

assert.equal(mapNode({ itemId: 1, shopId: 2, productName: 'x', price: 10, offerLink: '' }), null, 'sem link rastreado');
assert.equal(mapNode({ itemId: 1, shopId: 2, productName: 'x', price: 0, offerLink: 'https://s.shopee.com.br/z' }), null, 'preço zero');

// 2) Filtros: comissão >= 5%, vendas >= 100, nota >= 4,5.
assert.equal(passesFilters(bom), true);
assert.equal(passesFilters({ ...bom, commissionRate: 3 }), false, 'comissão baixa');
assert.equal(passesFilters({ ...bom, sold: 10 }), false, 'poucas vendas');
assert.equal(passesFilters({ ...bom, rating: 3.9 }), false, 'nota baixa');

// 2b) Teto de preço e termos fora do nicho.
assert.equal(passesFilters({ ...bom, price: 149.9 }), true, 'abaixo do teto de R$ 150');
assert.equal(passesFilters({ ...bom, price: 357.79 }), false, 'móvel caro');
assert.ok(failedFilters({ ...bom, price: 357.79 }).includes('preço'));
assert.equal(isOffNiche('Kit Estética Automotiva Vonixx Pneu Pretinho'), true);
assert.equal(isOffNiche('Carro de som portátil'), true);
assert.equal(isOffNiche('Carrinho Organizador de Aço Multiuso 3 Prateleiras'), false, 'carrinho não é carro');
assert.equal(isOffNiche('Batedor Misturador com Motor Potente'), false, 'motor não é moto');
assert.equal(isOffNiche('Organizador de Armário para Cozinha'), false);
assert.equal(passesFilters({ ...bom, title: 'Kit Limpeza Automotiva' }), false);

// 3) Diagnóstico dos filtros e repetição de erro transitório da API.
assert.deepEqual(failedFilters({ ...bom, commissionRate: 2, sold: 5 }), ['comissão', 'vendas']);
assert.deepEqual(failedFilters(bom), []);

let tentativas = 0;
const depois = await withRetry(async () => {
  tentativas += 1;
  if (tentativas < 3) throw new Error('error [10000]: System Error');
  return 'ok';
}, 3, 0);
assert.equal(depois, 'ok');
assert.equal(tentativas, 3, 'deveria repetir duas vezes e ter sucesso na terceira');

let chamadas = 0;
await assert.rejects(() => withRetry(async () => { chamadas += 1; throw new Error('invalid signature'); }, 3, 0), /invalid signature/);
assert.equal(chamadas, 1, 'erro que não é transitório não pode ser repetido');

// 4) Variedade: não deixa o mesmo tipo de produto dominar, mas completa se faltar opção.
const { pickDiverse, titleTokens } = await import('../miner/affiliate-api.js');
assert.deepEqual(titleTokens('Kit 10 Potes Herméticos de Vidro'), ['pote', 'hermetico', 'vidro']);

const mk = (n: number, title: string) => ({ ...bom, productKey: `shopee:1.${n}`, title });
const lista = [
  mk(1, 'Pote Hermético de Vidro 800ml'),
  mk(2, 'Pote Hermético Redondo 500ml'),
  mk(3, 'Pote Hermético Quadrado Tampa Bambu'),
  mk(4, 'Pote Hermético Marmita Fitness'),
  mk(5, 'Tábua de Corte de Bambu'),
  mk(6, 'Escorredor de Louça Dobrável'),
  mk(7, 'Manta Casal Microfibra Macia'),
];
const variada = pickDiverse(lista, 4);
assert.equal(variada.filter((o) => o.title.startsWith('Pote')).length, 2, 'no máximo 2 potes');
assert.equal(variada.length, 4);
assert.ok(variada.some((o) => o.title.startsWith('Tábua')) && variada.some((o) => o.title.startsWith('Escorredor')));

const soPotes = pickDiverse(lista.slice(0, 4), 4);
assert.equal(soPotes.length, 4, 'sem alternativa, completa com o que sobrou');

console.log('OK: mapeamento, filtros, diagnóstico, variedade e repetição da fonte "api"');
