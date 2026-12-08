---
name: Banca de Achadinhos
description: Catálogo de revendedora montado em banca de feira, com os achados baratos da Shopee escolhidos a cada dia.
colors:
  paper: "#FFFFFF"
  ink: "#121212"
  ink-2: "#3D3D3D"
  blue: "#2547D0"
  blue-deep: "#1B37A8"
  pink: "#FF8AA8"
  lime: "#C8F05A"
  apricot: "#FFD08A"
  sky: "#9FD8FF"
  yellow: "#FFD23F"
  kraft: "#C9A06B"
  tack: "#7A2E1F"
typography:
  display:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "clamp(2.6rem, 6.2vw, 6rem)"
    fontWeight: 700
    lineHeight: 0.92
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "clamp(1.9rem, 3.4vw, 3.2rem)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.005em"
  body:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "clamp(16px, 0.25vw + 15px, 18px)"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
    fontFeature: "\"tnum\" 1"
  price:
    fontFamily: "Gochi Hand, Comic Neue, cursive"
    fontSize: "2.9rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0em"
rounded:
  board: "3px"
  photo: "12px"
  cell-photo: "14px"
  frame: "28px"
  pill: "999px"
spacing:
  gutter: "clamp(16px, 4vw, 56px)"
  section: "clamp(28px, 4vw, 64px)"
  cell: "18px"
  cell-mobile: "10px"
  frame: "18px"
components:
  button-primary:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "52px"
  button-primary-hover:
    backgroundColor: "{colors.blue-deep}"
  button-primary-xl:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    height: "62px"
    width: "100%"
  button-line:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "52px"
  button-line-hover:
    backgroundColor: "{colors.yellow}"
  button-text:
    textColor: "{colors.ink}"
    height: "44px"
  price-board:
    backgroundColor: "{colors.kraft}"
    textColor: "{colors.ink}"
    typography: "{typography.price}"
    rounded: "{rounded.board}"
    padding: "8px 14px 10px"
  index-tab:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    padding: "0 18px"
    height: "48px"
  index-tab-hover:
    backgroundColor: "{colors.yellow}"
  index-tab-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
  search-input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 14px 0 42px"
    height: "46px"
  product-cell:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    padding: "{spacing.cell}"
---

# Design System: Banca de Achadinhos

## Overview

**Creative North Star: "A Banca do Catálogo"**

A vitrine é um catálogo de revendedora montado em banca de feira. Do catálogo impresso vêm a estrutura: página branca, filetes pretos, código de cada produto, campos de cor chapada que ocupam meia tela e uma grade de células como a de uma revista de vendas. Da feira vêm os objetos soltos por cima dessa página: o toldo listrado no topo, a plaquinha de papelão com o preço escrito à mão e a tachinha que a prende. O impresso organiza, a feira dá voz ao preço.

O sistema existe para que quem chega de um pin, no celular, entenda em uma tela que aquilo é uma seleção diária de coisas baratas, veja o preço e siga para a Shopee. Por isso o preço é o objeto mais forte de cada célula e a única coisa escrita à mão de forma recorrente. Todo o resto é tipografia grotesca de catálogo, sem enfeite.

Este mundo substitui o anterior (papel creme, serifa e terracota) e recusa também o oposto óbvio: o laranja de marketplace coberto de selos, contadores e faixas de desconto.

**Key Characteristics:**
- Página branca dividida por filetes pretos de 1,5px.
- Campos de cor chapada em blocos grandes, nunca em detalhe.
- Preço manuscrito em Gochi Hand sobre plaquinha kraft inclinada e presa por tachinha.
- Familjen Grotesk para tudo o que é impresso.
- Um único movimento de entrada: a plaquinha do destaque cai e balança até parar.

## Colors

Quatro tintas de catálogo sobre papel branco (azul, rosa, amarelo e as cores de célula), mais dois materiais de feira (kraft e vinho da tachinha).

### Primary
- **Azul Cobalto** (#2547D0): campo da capa e das páginas de categoria, botão de compra preenchido, palavra manuscrita dos títulos sobre fundo claro, anel de foco, `accent-color` e `theme-color`. É a cor que manda a visitante para a Shopee.
- **Cobalto Fundo** (#1B37A8): só o hover do botão azul.

### Secondary
- **Rosa Chiclete** (#FF8AA8): campo do destaque na página dupla da home e fundo da quarta célula de cada linha.
- **Amarelo Toldo** (#FFD23F): listras do toldo, palavra manuscrita da capa azul, seleção de texto, hover do índice e do botão de contorno.

### Tertiary
- **Limão** (#C8F05A), **Damasco** (#FFD08A) e **Céu** (#9FD8FF): fundos das fotos nas células, em rodízio com o rosa (limão, damasco, céu, rosa). O limão também pinta o bloco "Fim da edição" e o damasco o fundo da foto na página de produto.
- **Kraft** (#C9A06B): só a plaquinha de preço. O preço original riscado usa um marrom local (#4A3518, contraste 4,8:1 sobre o kraft).
- **Vinho Tachinha** (#7A2E1F): só a tachinha.

### Neutral
- **Papel** (#FFFFFF): fundo de todas as páginas, moldura das fotos, índice e barra de compra.
- **Tinta** (#121212): texto, filetes, aba ativa do índice, bloco de chamada para o Pinterest e link de pular conteúdo.
- **Tinta 2** (#3D3D3D): texto secundário (meta das células, faixa de divulgação, notas de preço, descrição). Placeholder da busca usa #5C5C5C e o contador sobre a aba escura usa #D6D6D6, ambos acima de 4,5:1.

### Named Rules

**A Regra da Tinta Chapada.** Cor entra como campo inteiro e chapado: meia tela, fundo de célula, bloco de fechamento ou listra do toldo. Nunca como degradê suave, borda colorida, sombra colorida ou texto miúdo colorido.

**A Regra do Amarelo Escasso.** O amarelo é a quarta tinta e aparece só no toldo, na palavra manuscrita da capa, na seleção de texto e nos hovers (índice e botão de contorno). Ele nunca vira fundo de seção nem de célula.

**A Regra do Kraft Exclusivo.** O kraft e o vinho existem só na plaquinha e na tachinha. Se um elemento é kraft, ele é preço.

## Typography

**Fonte impressa:** Familjen Grotesk (variável, 400 a 700, servida pelo próprio site em latin e latin-ext), com `system-ui, sans-serif` como reserva. Grotesca de catálogo, apertada nos títulos e neutra no texto.
**Fonte manuscrita:** Gochi Hand 400, com `"Comic Neue", cursive` como reserva. É a letra de quem escreve o preço com pincel atômico na plaquinha.

### Hierarchy
- **Display** (700, clamp(2.6rem, 6.2vw, 6rem), entrelinha 0.92, -0.04em, máximo 12ch, `text-wrap: balance`): título da capa azul. No celular cai para clamp(2rem, 9.4vw, 2.8rem).
- **Headline** (700, clamp(1.9rem, 3.4vw, 3.2rem), entrelinha 1, -0.035em): título do produto, do catálogo, do estado vazio, do fechamento e do "Como a gente ganha". Os títulos de seção variam entre 1.9rem e 3.8rem conforme o peso do bloco.
- **Title** (600, 1rem, entrelinha 1.3, -0.005em): nome do produto na célula; 0.9rem no celular.
- **Body** (400, clamp(16px, 0.25vw + 15px, 18px), entrelinha 1.45, medida de 38ch a 70ch): parágrafos, descrição do produto, página de privacidade.
- **Label** (400 ou 600, 0.72rem a 0.92rem, algarismos tabulares): meta das células ("cód. 34 · 7,1 mil vendidos"), data da edição, contagem do catálogo, rótulos da ficha, abas do índice, faixa de divulgação.
- **Price** (Gochi Hand 400, entrelinha 1): 2.9rem na célula (2.15rem no celular), clamp(3.4rem, 5.4vw, 5rem) no destaque, clamp(4.2rem, 7vw, 6.4rem) na página de produto, 2rem na barra de compra. O "R$" vai em `small` a 0.48em, nunca abaixo de 14px.

### Named Rules

**A Regra da Mão Única.** Gochi Hand escreve o preço e no máximo uma palavra por título (classe `.hand`, sempre em azul, ou em amarelo sobre a capa azul). Nunca parágrafo, botão, navegação, rótulo ou título inteiro.

**A Regra do Número Tabular.** Todo número que se compara (vendidos, código, data, contagem) usa `font-variant-numeric: tabular-nums`. O preço manuscrito é a exceção, porque é escrito à mão.

## Layout

Página de largura total, sem contêiner centralizado: o respiro lateral é o gutter (clamp(16px, 4vw, 56px)) e os blocos encostam nas bordas como páginas de catálogo.

- **Página dupla** (home): grade 1.1fr / 1fr, altura mínima min(68vh, 640px). Capa azul à esquerda com o título encostado embaixo; campo rosa à direita com o produto mais barato em moldura inclinada e a plaquinha. Categoria usa a capa sozinha em coluna única.
- **Índice**: faixa de abas de categoria presa no topo ao rolar (`position: sticky`), rolagem horizontal sem barra.
- **Grade do catálogo**: 4 colunas, 3 abaixo de 1080px e 2 abaixo de 760px. Células sem espaço entre si, separadas por filetes (direita e baixo), com o último filete de cada linha removido.
- **Página de produto**: duas metades (foto em campo damasco, informação à direita), empilhadas no celular, com barra de compra fixa no rodapé quando o botão principal sai da tela.
- **Fechamento**: dois blocos lado a lado (limão e tinta), depois o "Como a gente ganha" em 1fr / 1.4fr.
- **Ritmo**: seções com clamp(28px, 4vw, 64px) de respiro; células com 18px (10px no celular); moldura de foto com 18px a 22px.
- **Pontos de quebra**: 1080px (grade de 3) e 760px (celular: coluna única, destaque some porque o mesmo produto está na grade logo abaixo, toldo mais baixo, data da edição oculta).

## Elevation & Depth

A página é plana: filetes e campos de cor fazem toda a separação. Profundidade existe só em objetos físicos soltos sobre a página.

**Shadow Vocabulary:**
- **Plaquinha** (`0 1px 1px rgb(70 45 10 / 0.35), 0 10px 14px -10px rgb(70 45 10 / 0.6)`): papelão pendurado, sombra marrom curta.
- **Tachinha** (`0 2px 3px rgb(0 0 0 / 0.35)`): cabeça da tachinha.
- **Moldura de foto** (`0 30px 50px -30px rgb(0 0 0 / 0.5)`): moldura branca inclinada no destaque e na página de produto.

### Named Rules

**A Regra do Papel Pregado.** Só ganha sombra o que está pregado ou apoiado sobre a página: plaquinha, tachinha e moldura de foto. Célula, botão, índice, busca e bloco de cor nunca têm sombra.

## Shapes

Duas famílias de forma convivem. O catálogo é reto: filetes de 1,5px em tinta, células e blocos sem cantos arredondados. Os objetos e os controles são macios: botões, busca e ordenação em pílula (999px), moldura de foto com cantos de 28px (22px no celular), foto interna com 12px a 14px, plaquinha quase reta (3px) e tachinha redonda.

Inclinação é parte da forma: plaquinha a -1.8deg (células pares a 1.6deg), moldura do destaque a 3deg, moldura do produto a -2deg, palavra manuscrita da capa a -2deg.

O toldo é uma faixa de listras azul e amarelo de 32px com a borda inferior recortada em ondas por máscara radial (26px de altura, 16px no celular).

### Named Rules

**A Regra do Filete.** Toda divisão estrutural é um filete preto de 1,5px (`--rule`). Nada de caixa com sombra, nada de cinza claro como separador.

## Components

### Botões
Pílula sólida e direta, com seta em SVG que anda 3px no hover.
- **Azul** (`.btn--blue`): fundo cobalto, texto papel, 700 a 1.05rem, 52px de altura, padding 0 24px; hover em cobalto fundo. Usado no "Ver na Shopee" da página de produto e da barra de compra e no "Seguir no Pinterest".
- **Azul XL** (`.btn--xl`): 62px, 1.2rem, largura total. Botão principal da página de produto.
- **Contorno** (`.btn--line`): fundo transparente, contorno interno de 1,5px em tinta; hover amarelo.
- **Texto** (`.btn--text`): sem fundo, 0.92rem, 44px de alvo, sublinha no hover. É o "Ver na Shopee" de cada célula.
- Foco: contorno global de 3px em cobalto com 3px de afastamento.

### Plaquinha de preço (componente de assinatura)
Retângulo kraft com cantos de 3px, inclinado, com tachinha vinho de 12px centrada no topo e sombra de papelão. Preço em Gochi Hand; preço original riscado em 600 a 0.78rem; meta opcional em label tabular. Na célula, sobe 38px por cima da faixa inferior da foto (30px no celular); no hover da célula, endireita e sobe 4px. Variantes: célula, destaque (`.spread__feature .board`) e grande (`.board--big`, página de produto).

### Célula de produto
Bloco reto entre filetes: foto quadrada em `object-fit: contain` sobre papel com cantos de 14px, dentro de um campo de cor em rodízio (limão, damasco, céu, rosa) com 44px livres embaixo para a plaquinha; depois meta (cód., vendidos), título em 600 e botão de texto. A foto e o título levam à página do produto; o botão leva direto à Shopee.

### Índice de categorias
Abas retas separadas por filete, 48px de altura (44px no celular), 600 a 0.92rem, contagem em label tabular. Hover amarelo; aba atual invertida (tinta com texto papel).

### Busca e ordenação
Pílulas com filete de 1,5px, 46px de altura (44px no celular). Busca com ícone de lupa em SVG à esquerda; ordenação com seta SVG desenhada no fundo e `appearance: none`.

### Topo
Toldo, depois cabeçalho com a marca (Achados + "BR" em tarja cobalto), data da edição e link do Pinterest; logo abaixo a faixa de divulgação de afiliado em 0.78rem, sempre presente.

### Barra de compra (celular)
Faixa fixa no rodapé, fundo papel e filete superior, preço manuscrito a 2rem e botão azul. Entra deslizando quando o botão principal sai da tela.

## Do's and Don'ts

### Do:
- **Do** separar tudo com o filete de 1,5px em #121212 e deixar o branco #FFFFFF como página.
- **Do** colocar cor em campos chapados grandes: capa em #2547D0, destaque em #FF8AA8, fotos das células em rodízio limão, damasco, céu e rosa.
- **Do** escrever o preço em Gochi Hand sobre a plaquinha kraft #C9A06B, inclinada e com tachinha #7A2E1F.
- **Do** usar Familjen Grotesk para todo texto impresso, com títulos apertados (-0.035em a -0.04em).
- **Do** manter alvos de toque de pelo menos 44px e contraste de texto acima de 4,5:1.
- **Do** manter a faixa de divulgação de afiliado em toda página e `rel="sponsored"` em todo link de compra.
- **Do** desligar transições e a animação da plaquinha com `prefers-reduced-motion: reduce`.

### Don't:
- **Don't** voltar ao mundo anterior: fundo creme, serifa de revista ou terracota.
- **Don't** usar o laranja de marketplace, selos de desconto, contadores de urgência ou faixas de "oferta".
- **Don't** usar Gochi Hand em mais de uma palavra por título, nem em botão, navegação ou parágrafo.
- **Don't** pôr sombra em célula, botão, índice ou bloco de cor; sombra é só de plaquinha, tachinha e moldura.
- **Don't** usar o amarelo #FFD23F como fundo de seção ou de célula.
- **Don't** adicionar um segundo movimento de entrada além da queda da plaquinha do destaque.
- **Don't** mostrar depoimento, avaliação própria, "testado" ou "aprovado"; a prova é preço, data, vendidos e loja.
