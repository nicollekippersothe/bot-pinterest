/**
 * Guias: páginas que respondem a uma busca específica ("amigo secreto
 * até 50 reais") com um texto curto de orientação e os produtos do catálogo que
 * se encaixam. Os produtos saem de regras, então o guia se atualiza sozinho.
 *
 * Os textos não falam de nenhum produto em particular: o que vale para o produto
 * está na página dele, tirado do anúncio.
 */
import { KEYWORDS } from '../config/index.js';

export interface GuideItem {
  /** Nome completo do anúncio: o título curto perde palavras que as regras usam. */
  fullTitle: string;
  price: number;
  searchTerm: string | null;
  category: { slug: string };
}

export interface Guide {
  slug: string;
  /** H1 e nome no índice. */
  name: string;
  /** Título da aba e do Google. */
  metaTitle: string;
  description: string;
  /** Parágrafos de orientação, acima dos produtos. */
  intro: string[];
  /** Dicas curtas, em lista. */
  tips: string[];
  heading: string;
  includes: (item: GuideItem) => boolean;
}

/** Guia com menos produtos que isso não é publicado. */
export const MIN_GUIDE_ITEMS = 4;
export const GUIDE_LIMIT = 12;

const term = (item: GuideItem, list: string[]) => list.includes(item.searchTerm ?? '');
const NOT_FOR_ADULT_GIFT = /boneca|brinquedo|infantil|pel[uú]cia|jipe|beb[eê]|crian[cç]|masculino/i;
const HOUSEHOLD = /profissional|navalha|paqu[ií]metro|brocas|oxidante|fixador|removedor|tintura|limpeza|arear|esp[aá]tula|mantimento|lavanderia|dispenser|mdf|desentupidor|escorredor|esponja|pano de prato|panos de prato|tira manchas|percarbonato|forma p[aã]o de mel|forminha/i;

/** Móvel grande não entra nos guias de cozinha e banheiro pequenos. */
const FURNITURE = /arm[aá]rio|balc[aã]o|paneleiro|aparador|buffet|c[oô]moda|livreiro|guarda.?roupa|roupeiro|sapateira|penteadeira|gabinete|lavat[oó]rio/i;

/** Dá para embrulhar e entregar: presente, beleza ou enfeite, sem item de faxina. */
function giftable(item: GuideItem): boolean {
  if (HOUSEHOLD.test(item.fullTitle)) return false;
  if (item.category.slug === 'limpeza') return false;
  return (
    term(item, KEYWORDS.presente) ||
    term(item, KEYWORDS.beleza) ||
    term(item, ['enfeite de natal', 'decoração de natal', 'mesa posta natal']) ||
    /presente|caneca|colar|perfume/i.test(item.fullTitle)
  );
}

export const GUIDES: Guide[] = [
  {
    slug: 'amigo-secreto-ate-30',
    name: 'Amigo secreto até R$30',
    metaTitle: 'Presente de amigo secreto até R$30: ideias da Shopee',
    description: 'Ideias de presente de amigo secreto até R$30 na Shopee, com preço consultado e link direto. Opções de beleza, casa e lembranças.',
    intro: [
      'Amigo secreto com teto de R$30 é o mais comum em firma e em grupo grande de família. Nessa faixa o presente que agrada costuma ser útil e pequeno: algo de beleza, um acessório ou um item que a pessoa usa todo dia.',
      'Separamos abaixo os achados da vitrine que custam até R$30 e servem de presente. O preço é o da última consulta na Shopee e pode ter mudado, então confira antes de fechar o pedido.',
    ],
    tips: [
      'Sem saber o gosto da pessoa, prefira algo de uso diário a algo decorativo.',
      'Conte o prazo de entrega: compre com pelo menos uma semana de folga antes da troca.',
      'Kit com várias unidades rende para dividir entre mais de um sorteado.',
    ],
    heading: 'Até <span class="hand">R$30</span>',
    includes: (item) => item.price <= 30 && giftable(item),
  },
  {
    slug: 'amigo-secreto-ate-50',
    name: 'Amigo secreto até R$50',
    metaTitle: 'Presente de amigo secreto até R$50: ideias da Shopee',
    description: 'Ideias de presente de amigo secreto de R$30 a R$50 na Shopee: beleza, perfume, acessórios e casa, com preço consultado e link direto.',
    intro: [
      'Com R$50 dá para sair do básico: perfume, kit de beleza, acessório com caixinha ou algo bonito para a casa. É a faixa em que o presente parece escolhido com cuidado sem pesar no bolso.',
      'Aqui estão os achados da vitrine entre R$30 e R$50 que funcionam como presente. Os de até R$30 têm um guia próprio.',
    ],
    tips: [
      'Perfume e skincare agradam mais quando você sabe se a pessoa prefere fragrância doce ou leve, ou qual é o tipo de pele.',
      'Item com caixa de presente economiza embrulho.',
      'Confira o preço na Shopee na hora da compra: ele muda com frequência perto do Natal.',
    ],
    heading: 'De R$30 a <span class="hand">R$50</span>',
    includes: (item) => item.price > 30 && item.price <= 50 && giftable(item),
  },
  {
    slug: 'lembrancinha-de-natal',
    name: 'Lembrancinhas de Natal baratas',
    metaTitle: 'Lembrancinha de Natal barata: ideias até R$30 na Shopee',
    description: 'Lembrancinhas de Natal até R$30 para família, escola e equipe de trabalho. Enfeites, canecas e mimos da Shopee com link direto.',
    intro: [
      'Lembrancinha de Natal é para dar a muita gente: colegas de trabalho, professores, a turma da escola, a família toda na ceia. O que importa é o preço por unidade e chegar a tempo.',
      'Reunimos os achados de até R$30 que servem de lembrança de fim de ano, de enfeite a mimo de beleza.',
    ],
    tips: [
      'Para turma grande, procure kits com várias unidades: o preço por pessoa cai bastante.',
      'Enfeite de árvore vira lembrancinha com um laço e um cartão com o nome.',
      'Peça cedo: em dezembro a entrega costuma demorar mais.',
    ],
    heading: 'Até <span class="hand">R$30</span>',
    includes: (item) =>
      item.price <= 30 &&
      !HOUSEHOLD.test(item.fullTitle) &&
      (term(item, KEYWORDS.natal) || term(item, KEYWORDS.presente) || /chaveiro|caneca|enfeite|lembran|bola de natal|presilha|el[aá]stico/i.test(item.fullTitle)),
  },
  {
    slug: 'presente-para-mae-e-sogra',
    name: 'Presente para mãe e sogra',
    metaTitle: 'Presente para mãe e sogra: ideias da Shopee até R$200',
    description: 'Ideias de presente para mãe e sogra na Shopee: perfume, skincare, joias e cuidados, até R$200, com preço consultado e link direto.',
    intro: [
      'Presente para mãe e para sogra pede algo que a pessoa não compraria para si mesma: um perfume, um cuidado com a pele, uma joia delicada ou um mimo para o momento de descanso.',
      'Selecionamos os achados femininos da vitrine até R$200 que fazem sentido como presente para elas.',
    ],
    tips: [
      'Se não souber a fragrância preferida, kits com mais de um perfume pequeno são uma aposta segura.',
      'Joia banhada a prata agrada mais com a caixinha de presente junto.',
      'Para quem tem tudo, um item de bem-estar costuma funcionar melhor que mais um objeto de decoração.',
    ],
    heading: 'Para <span class="hand">elas</span>',
    includes: (item) =>
      item.price <= 200 &&
      !NOT_FOR_ADULT_GIFT.test(item.fullTitle) &&
      (term(item, ['presente para mãe', 'kit presente feminino', 'perfume feminino']) || /feminin|m[aã]e|colar|pulseira/i.test(item.fullTitle)),
  },
  {
    slug: 'presente-skincare',
    name: 'Presente para quem ama skincare',
    metaTitle: 'Presente de skincare e maquiagem: ideias da Shopee',
    description: 'Ideias de presente para quem ama skincare e maquiagem: séruns, cremes, kits e organizadores da Shopee, com preço consultado e link direto.',
    intro: [
      'Quem gosta de skincare costuma ter uma rotina definida, e o presente certo entra nela: um sérum, um creme, um kit completo ou um organizador para a bancada que já está cheia de potes.',
      'Estes são os achados de skincare, maquiagem e organização de cosméticos da vitrine, dos mais vendidos para os outros.',
    ],
    tips: [
      'Produto de tratamento (retinal, ácidos, peptídeos) depende do tipo de pele: na dúvida, um organizador ou um item de maquiagem é mais seguro.',
      'Kits de rotina completa são bons para quem está começando a cuidar da pele.',
      'Confira na página da Shopee se o produto é original e de loja oficial.',
    ],
    heading: 'Para a <span class="hand">rotina</span>',
    includes: (item) => term(item, ['skincare', 'maquiagem', 'organizador de maquiagem']),
  },
  {
    slug: 'mesa-posta-de-natal',
    name: 'Mesa posta de Natal gastando pouco',
    metaTitle: 'Mesa posta de Natal barata: toalha, sousplat e guardanapo',
    description: 'Monte a mesa posta de Natal gastando pouco: toalha, sousplat, jogo americano, guardanapo e enfeites da Shopee, com preço consultado e link direto.',
    intro: [
      'Mesa posta de Natal bonita não exige louça nova. Toalha, sousplat ou jogo americano, guardanapo com argola e um enfeite no centro já mudam a ceia.',
      'Juntamos aqui os achados da vitrine para montar a mesa: da toalha aos detalhes.',
    ],
    tips: [
      'Comece pela toalha: ela define a cor da mesa. Depois escolha o sousplat combinando.',
      'Meça a mesa antes de comprar a toalha e confira o número de lugares.',
      'Argola de guardanapo e porta-talher dão acabamento e custam pouco.',
    ],
    heading: 'Para a <span class="hand">ceia</span>',
    includes: (item) =>
      term(item, ['mesa posta natal']) || /mesa posta|jogo americano|sousplat|souplast|guardanapo|toalha de mesa|porta panetone/i.test(item.fullTitle),
  },
  {
    slug: 'organizacao-cozinha-pequena',
    name: 'Organização para cozinha pequena',
    metaTitle: 'Organização de cozinha pequena: achados da Shopee',
    description: 'Ideias para organizar cozinha pequena com achados da Shopee: potes, organizadores de geladeira, porta-temperos, ganchos e escorredores, com preço consultado e link direto.',
    intro: [
      'Em cozinha pequena o problema raramente é falta de coisa, é falta de lugar para ela. O que resolve é usar a parede, o fundo do armário e o espaço vertical da geladeira, e trocar embalagem solta por pote que empilha.',
      'Separamos os achados da vitrine que ajudam nisso: potes, organizadores de geladeira, porta-temperos, ganchos e escorredores. Móvel grande ficou de fora, porque nem sempre cabe.',
    ],
    tips: [
      'Meça a prateleira e a porta da geladeira antes de comprar organizador: alguns centímetros fazem o item não caber.',
      'Pote quadrado ou retangular aproveita melhor o armário que o redondo.',
      'Gancho e suporte de parede liberam a bancada; confira se a fixação é com adesivo ou parafuso.',
    ],
    heading: 'Cabe na <span class="hand">cozinha</span>',
    includes: (item) =>
      !FURNITURE.test(item.fullTitle) &&
      !/pincel/i.test(item.fullTitle) &&
      /cozinha|geladeira|tempero|pote|herm[eé]tic|escorredor|bucha|esponja|puxa.?saco|sacola|gancho/i.test(item.fullTitle) &&
      /organiz|pote|herm[eé]tic|porta|suporte|nicho|gancho|escorredor|divis[oó]ria|prateleira|puxa.?saco/i.test(item.fullTitle),
  },
  {
    slug: 'organizacao-banheiro-pequeno',
    name: 'Organização para banheiro pequeno',
    metaTitle: 'Organização de banheiro pequeno: achados da Shopee',
    description: 'Ideias para organizar banheiro pequeno com achados da Shopee: suporte de shampoo, porta papel higiênico, porta escova e prateleiras, com preço consultado e link direto.',
    intro: [
      'Banheiro pequeno enche rápido: shampoo na beira do box, escova na pia, papel higiênico sem lugar. Suporte de parede e prateleira estreita tiram tudo da bancada sem ocupar o chão.',
      'Aqui estão os achados da vitrine para organizar o banheiro, dos mais vendidos para os outros.',
    ],
    tips: [
      'Em banheiro alugado, prefira suporte com adesivo a furar o azulejo.',
      'Dentro do box, escolha material que não enferruja, como inox ou plástico.',
      'Meça o vão entre a pia e a parede antes de comprar prateleira ou gaveteiro.',
    ],
    heading: 'Cabe no <span class="hand">banheiro</span>',
    includes: (item) =>
      !FURNITURE.test(item.fullTitle) &&
      /banheiro|shampoo|papel higi[eê]nico|escova de dente|porta escova/i.test(item.fullTitle) &&
      /organiz|suporte|porta|prateleira|nicho|gaveteiro|cesto/i.test(item.fullTitle),
  },
];
