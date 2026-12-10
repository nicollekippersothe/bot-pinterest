/**
 * Ofertas da Shopee por categoria: uma página por departamento da Shopee, com
 * texto de orientação para busca orgânica, o link de afiliado da categoria
 * (painel de afiliados > ofertas da Shopee, tipo "Category") e os achados da
 * vitrine que combinam com o tema.
 *
 * Os links não são cupom: levam para a página da categoria na Shopee. Os
 * textos não prometem desconto, prazo nem preço, porque nada disso vem do link.
 *
 * Para trocar ou acrescentar: gere o link no painel e mude `link` aqui.
 */
import type { GuideItem } from './guides.js';

export interface ShopeeOffer {
  slug: string;
  /** Nome curto, usado no índice e no botão. */
  name: string;
  /** H1. */
  heading: string;
  /** Título da aba e do Google. */
  metaTitle: string;
  description: string;
  intro: string[];
  tips: string[];
  /** Link de afiliado da categoria na Shopee. */
  link: string;
  /** Achados da vitrine que aparecem embaixo do texto. */
  includes: (item: GuideItem) => boolean;
}

/** Quantos achados da vitrine cada página mostra. */
export const OFFER_ITEMS_LIMIT = 8;
/** Com menos achados que isso, a página fica só com o texto e o link. */
export const OFFER_ITEMS_MIN = 3;

const title = (re: RegExp, not?: RegExp) => (item: GuideItem) => re.test(item.fullTitle) && !not?.test(item.fullTitle);

export const SHOPEE_OFFERS: ShopeeOffer[] = [
  {
    slug: 'beleza',
    name: 'Beleza',
    heading: 'Ofertas de beleza na Shopee',
    metaTitle: 'Ofertas de beleza na Shopee: maquiagem, skincare e cabelo',
    description: 'Maquiagem, skincare, cabelo e perfumaria na Shopee. Dicas para comprar beleza online sem cair em produto falsificado.',
    intro: [
      'A categoria de beleza da Shopee junta maquiagem, cuidados com a pele, cabelo, unhas e perfumaria, de lojas oficiais de marca até revendedoras pequenas.',
      'É onde costuma valer mais a pena comparar: o mesmo produto aparece em várias lojas, com preço e frete diferentes.',
    ],
    tips: [
      'Prefira lojas oficiais ou com selo de loja indicada para produto de marca. Perfume e base muito abaixo do preço de mercado pedem desconfiança.',
      'Confira validade e registro na Anvisa na descrição, principalmente em skincare e produto para cabelo.',
      'Leia as avaliações com foto: cor de base e batom muda muito da foto do anúncio para a pele.',
      'Para testar um produto novo, procure tamanho de viagem ou kit menor antes do tamanho grande.',
    ],
    link: 'https://s.shopee.com.br/AKcpMs9k1d',
    includes: (item) => item.category.slug === 'beleza',
  },
  {
    slug: 'saude',
    name: 'Saúde',
    heading: 'Ofertas de saúde e bem-estar na Shopee',
    metaTitle: 'Ofertas de saúde na Shopee: suplementos, higiene e bem-estar',
    description: 'Suplementos, higiene, cuidados pessoais e acessórios de bem-estar na Shopee, com o que conferir antes de comprar.',
    intro: [
      'A categoria de saúde da Shopee reúne suplementos, higiene pessoal, aparelhos de cuidado em casa e acessórios de bem-estar.',
      'Como é produto que vai no corpo, vale ainda mais atenção à loja e à procedência.',
    ],
    tips: [
      'Em suplemento, confira lote, validade e se a marca tem registro. Desconfie de promessa milagrosa no título.',
      'Aparelhos como termômetro e medidor de pressão devem ter certificação do Inmetro ou da Anvisa informada no anúncio.',
      'Remédio e qualquer coisa que dependa de receita não deve ser comprado em marketplace.',
      'Na dúvida sobre uso, pergunte a um profissional de saúde antes de comprar.',
    ],
    link: 'https://s.shopee.com.br/7VIdzfKWlq',
    includes: title(/creatina|escova de dentes (el[eé]trica|recarreg)|hidrocol|acne|massageador|term[oô]metro|vitamina/i),
  },
  {
    slug: 'casa-e-eletroportateis',
    name: 'Casa e eletroportáteis',
    heading: 'Ofertas de eletroportáteis na Shopee',
    metaTitle: 'Ofertas de eletroportáteis na Shopee: air fryer, liquidificador e mais',
    description: 'Air fryer, liquidificador, aspirador e outros eletroportáteis na Shopee. O que olhar em voltagem, garantia e loja.',
    intro: [
      'A categoria de eletroportáteis da Shopee tem air fryer, liquidificador, mixer, cafeteira, aspirador, ventilador e outros aparelhos para a casa.',
      'É uma compra que dura anos, então garantia e assistência pesam tanto quanto o preço.',
    ],
    tips: [
      'Confira a voltagem (110V, 220V ou bivolt) antes de fechar. É o erro mais comum e a troca dá trabalho.',
      'Veja se o anúncio informa garantia do fabricante e se a marca tem assistência técnica no Brasil.',
      'Selo do Inmetro é obrigatório para vários eletroportáteis vendidos no país.',
      'Compare a potência em watts entre modelos parecidos: ela explica boa parte da diferença de preço.',
    ],
    link: 'https://s.shopee.com.br/5qAQ0bQs9Y',
    includes: title(/liquidificador|mixer|air ?fryer|fritadeira|aspirador|ventilador|cafeteira|sanduicheira|secador|batedor/i),
  },
  {
    slug: 'mae-e-bebe',
    name: 'Mãe e bebê',
    heading: 'Ofertas de mãe e bebê na Shopee',
    metaTitle: 'Ofertas de mãe e bebê na Shopee: enxoval, higiene e passeio',
    description: 'Enxoval, higiene, alimentação e passeio para bebê na Shopee, com o que conferir em segurança e certificação.',
    intro: [
      'A categoria de mãe e bebê da Shopee tem enxoval, fraldas, higiene, mamadeiras, itens de alimentação e acessórios de passeio.',
      'Para bebê, segurança vem antes do preço: material, certificação e idade indicada fazem diferença.',
    ],
    tips: [
      'Brinquedo e item infantil precisam do selo do Inmetro. Procure a informação no anúncio ou nas fotos da embalagem.',
      'Mamadeira, chupeta e utensílio de alimentação devem ser livres de BPA.',
      'Respeite a faixa de idade indicada, principalmente em peças pequenas.',
      'Cadeirinha de carro só com certificação. Nesse caso, vale comprar em loja oficial da marca.',
    ],
    link: 'https://s.shopee.com.br/9zzyyGB0hb',
    includes: title(/beb[eê]|mamadeira|fralda|enxoval|chupeta|mordedor/i, /reborn|boneca|pel[uú]cia/i),
  },
  {
    slug: 'moda-infantil',
    name: 'Moda infantil',
    heading: 'Ofertas de moda infantil na Shopee',
    metaTitle: 'Ofertas de moda infantil na Shopee: roupas e calçados para crianças',
    description: 'Roupas, pijamas e calçados para bebês e crianças na Shopee. Como acertar o tamanho comprando online.',
    intro: [
      'A categoria de moda infantil da Shopee vai do body de recém-nascido ao tênis de criança maior, com conjuntos, pijamas e fantasias.',
      'Criança cresce rápido, então o que mais pesa é acertar o tamanho e a qualidade do tecido.',
    ],
    tips: [
      'Use a tabela de medidas da loja, não a idade. Tamanho infantil varia muito de uma marca para outra.',
      'Na dúvida entre dois tamanhos, escolha o maior.',
      'Prefira algodão para roupa que fica em contato com a pele o dia todo.',
      'Leia as avaliações para saber se a peça encolhe ou desbota na lavagem.',
    ],
    link: 'https://s.shopee.com.br/8VBBBVGikK',
    includes: title(/(roupa|vestido|pijama|conjunto|body|t[eê]nis|sand[aá]lia|macac[aã]o)\b.*\b(infantil|menina|menino|beb[eê])/i),
  },
  {
    slug: 'pets',
    name: 'Pets',
    heading: 'Ofertas para pets na Shopee',
    metaTitle: 'Ofertas para pets na Shopee: cachorro e gato',
    description: 'Caminha, comedouro, brinquedo, areia e acessórios para cachorro e gato na Shopee. Dicas para escolher.',
    intro: [
      'A categoria de pets da Shopee tem caminha, comedouro, bebedouro, brinquedo, coleira, areia sanitária e acessórios de higiene para cachorro e gato.',
      'Acessório costuma sair em conta no marketplace. Ração e remédio pedem mais cuidado com a loja.',
    ],
    tips: [
      'Meça o animal antes de comprar caminha, roupa ou coleira. As fotos enganam no tamanho.',
      'Brinquedo precisa ser maior que a boca do animal, para não haver risco de engolir.',
      'Ração e antipulgas: compre de loja oficial ou revendedor conhecido, e confira a validade.',
      'Fonte de água e comedouro de plástico devem ser de material atóxico.',
    ],
    link: 'https://s.shopee.com.br/AAJPAZANMc',
    includes: title(/cachorro|\bc[aã]es\b|para gatos?\b|areia sanit|coleira|comedouro|arranhador/i),
  },
  {
    slug: 'roupas-femininas',
    name: 'Roupas femininas',
    heading: 'Ofertas de roupas femininas na Shopee',
    metaTitle: 'Ofertas de roupas femininas na Shopee: vestidos, blusas e moda praia',
    description: 'Vestidos, blusas, calças, pijamas e moda praia na Shopee. Como acertar o tamanho e evitar decepção.',
    intro: [
      'A categoria de roupas femininas da Shopee é das maiores do site: vestidos, blusas, calças, conjuntos, moda praia, pijamas e lingerie.',
      'Roupa online decepciona menos quando você compara medidas, não o número da etiqueta.',
    ],
    tips: [
      'Meça busto, cintura e quadril com fita e compare com a tabela da loja. Muita peça vem em tamanho asiático, menor que o brasileiro.',
      'Procure avaliações com foto de quem comprou: mostram o caimento e a cor de verdade.',
      'Veja a composição do tecido na descrição. Poliéster puro esquenta mais no verão.',
      'Confira a política de troca da loja antes de comprar peça mais cara.',
    ],
    link: 'https://s.shopee.com.br/6AnGPDPbTi',
    includes: title(/vestido|blusa|cal[cç]a feminina|pijama|biqu[ií]ni|lingerie|saia/i),
  },
  {
    slug: 'calcados-femininos',
    name: 'Calçados femininos',
    heading: 'Ofertas de calçados femininos na Shopee',
    metaTitle: 'Ofertas de calçados femininos na Shopee: tênis, sandálias e rasteiras',
    description: 'Tênis, sandálias, rasteiras, botas e chinelos na Shopee. Dicas de numeração para comprar sapato online.',
    intro: [
      'A categoria de calçados femininos da Shopee tem tênis, sandália, rasteira, bota, sapatilha, chinelo e salto.',
      'Sapato é a compra online que mais depende de numeração, então vale um minuto de régua antes de fechar.',
    ],
    tips: [
      'Meça o pé em centímetros, do calcanhar ao dedo maior, e compare com a tabela da loja.',
      'Numeração asiática costuma vir menor. Leia nas avaliações se o modelo "veio pequeno".',
      'Para uso diário, procure palmilha acolchoada e solado de borracha na descrição.',
    ],
    link: 'https://s.shopee.com.br/9pgYlxBe2S',
    includes: title(/t[eê]nis feminino|sand[aá]lia|rasteira|sapatilha|chinelo|bota feminina/i),
  },
  {
    slug: 'bolsas-femininas',
    name: 'Bolsas femininas',
    heading: 'Ofertas de bolsas femininas na Shopee',
    metaTitle: 'Ofertas de bolsas femininas na Shopee: tiracolo, mochila e carteira',
    description: 'Bolsa tiracolo, tote, mochila, carteira e necessaire na Shopee. O que olhar em tamanho e material.',
    intro: [
      'A categoria de bolsas femininas da Shopee tem tiracolo, tote, mochila, clutch, carteira e necessaire.',
      'O que mais pesa na escolha é tamanho e material, e as duas coisas são fáceis de conferir no anúncio.',
    ],
    tips: [
      'Confira as medidas em centímetros e compare com uma bolsa que você já tem.',
      'Couro sintético descasca com o tempo. As avaliações antigas costumam contar quanto tempo durou.',
      'Veja se tem forro, bolsos internos e alça regulável, se isso for importante para você.',
    ],
    link: 'https://s.shopee.com.br/6L6gbWOy8j',
    includes: title(/bolsa|necessaire|carteira feminina|mochila/i),
  },
  {
    slug: 'acessorios-de-moda',
    name: 'Acessórios de moda',
    heading: 'Ofertas de acessórios de moda na Shopee',
    metaTitle: 'Ofertas de acessórios na Shopee: bijuterias, óculos e cabelo',
    description: 'Brincos, colares, anéis, óculos, presilhas e acessórios de cabelo na Shopee. Dicas para comprar bijuteria online.',
    intro: [
      'A categoria de acessórios de moda da Shopee tem bijuteria, semijoia, óculos de sol, cintos, lenços e acessórios de cabelo.',
      'É uma das categorias com mais item barato, boa para presente pequeno e lembrancinha.',
    ],
    tips: [
      'Quem tem alergia deve procurar peças antialérgicas, de aço inoxidável ou banhadas a ouro ou prata.',
      'Confira o tamanho da peça em milímetros: brinco e pingente costumam ser menores que na foto.',
      'Óculos de sol devem informar proteção UV400 no anúncio.',
    ],
    link: 'https://s.shopee.com.br/7KzDnMLA6p',
    includes: title(/\b(brincos?|colar|an[eé]is|anel|pulseiras?|presilhas?|piranhas?|tiara|scrunchie|grampos? de cabelo|[oó]culos)\b/i, /guardanapo|argola|peruca/i),
  },
  {
    slug: 'celulares-e-acessorios',
    name: 'Celulares e acessórios',
    heading: 'Ofertas de celulares e acessórios na Shopee',
    metaTitle: 'Ofertas de celulares e acessórios na Shopee: capinha, carregador e película',
    description: 'Capinhas, carregadores, cabos, películas e suportes de celular na Shopee. O que conferir em compatibilidade e certificação.',
    intro: [
      'A categoria de celulares e acessórios da Shopee vai do aparelho em si a capinha, película, carregador, cabo, fone e suporte.',
      'Acessório é onde o marketplace mais compensa. No aparelho, garantia e procedência valem mais que alguns reais de diferença.',
    ],
    tips: [
      'Confira se a capinha e a película são exatamente do seu modelo. Versões parecidas como "Pro" e "Plus" têm medidas diferentes.',
      'Carregador e cabo devem ter certificação da Anatel. Carregador sem certificação pode danificar a bateria.',
      'Para celular, prefira loja oficial da marca e confira se é versão nacional, com garantia no Brasil.',
    ],
    link: 'https://s.shopee.com.br/5LE9PgSmAV',
    includes: title(/celular|capinha|pel[ií]cula|carregador|cabo usb|suporte para celular/i),
  },
  {
    slug: 'audio',
    name: 'Áudio',
    heading: 'Ofertas de fones e caixas de som na Shopee',
    metaTitle: 'Ofertas de áudio na Shopee: fones de ouvido e caixas de som',
    description: 'Fones bluetooth, fones com fio e caixas de som na Shopee. Como escolher e evitar imitação.',
    intro: [
      'A categoria de áudio da Shopee tem fones de ouvido com e sem fio, caixas de som bluetooth, microfones e acessórios.',
      'É uma categoria com muita imitação de marca famosa, então a loja importa tanto quanto o modelo.',
    ],
    tips: [
      'Fone de marca famosa muito abaixo do preço de mercado quase sempre é réplica.',
      'Compare a duração da bateria informada com o que as avaliações contam.',
      'Para treino, procure resistência a suor e água (IPX4 ou mais) na descrição.',
      'Equipamento com bluetooth vendido no Brasil precisa de homologação da Anatel.',
    ],
    link: 'https://s.shopee.com.br/9KkIB2DY3P',
    includes: title(/fone|caixa de som|headset|microfone/i),
  },
];
