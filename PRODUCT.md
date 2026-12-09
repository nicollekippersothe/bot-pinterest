# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Mulheres que chegam pelo Pinterest, quase sempre no celular, procurando achadinhos
úteis de casa e beleza a preço baixo. Elas abrem o pin, olham o produto e o preço
e decidem em poucos segundos se vão até a Shopee.

## Product Purpose

Vitrine pública dos achados da Shopee que a engine seleciona e publica no Pinterest
e no Telegram. Serve de destino dos pins, de link da bio e de hospedagem pública das
imagens. Dá certo quando a visitante encontra um produto que quer e clica no link de
compra, que é link de afiliado.

## Positioning

Seleção diária: todo dia entram produtos novos, escolhidos por preço baixo e volume
de vendas na Shopee. O preço e a data em que foi consultado aparecem sempre à vista.

## Operating Context

- O site é estático, gerado a partir do banco SQLite no workflow diário do GitHub
  Actions (`npm run engine:site`) e servido pela Vercel em `/achados/`.
- Os produtos atuais custam de R$ 2,19 a R$ 69,90. Quase nenhum tem desconto, e a
  maioria tem entre 40 mil e 300 mil vendidos.
- As fotos vêm da Shopee e muitas são banners com texto ou têm baixa resolução.

## Capabilities and Constraints

- Home, página por categoria (até seis, deduzidas do título), página por produto,
  privacidade e sitemap.
- A compra acontece na Shopee. O site não tem carrinho, conta nem checkout.
- Todo link de compra é de afiliado, leva `rel="sponsored"` e a divulgação aparece em
  toda página.
- Sem cookies e sem análise de visitas.
- Marca: Banca de Achadinhos (decidida em 08/12/2026). Endereço: www.bancadeachadinhos.com.br (registrado em 09/12/2026; a raiz sem www redireciona com 308). bancadeachadinhos.vercel.app continua servindo a vitrine.

## Evidence on Hand

- Dados reais por produto: título, preço, vendidos, loja, foto e descrição gerada a
  partir dos dados da oferta (`storage/affiliate.db`).
- Não existem depoimentos, avaliações próprias, clientes ou números de audiência.
  Nada disso pode ser inventado.

## Product Principles

- Preço e data da consulta sempre visíveis e verdadeiros.
- O caminho até a Shopee tem de ser óbvio, mas a divulgação de afiliado nunca some.
- Funciona primeiro no celular, para quem chega de um pin.
- Só mostrar o que os dados sustentam: "muita gente comprou" vale; "testado" ou
  "aprovado" não.

## Accessibility & Inclusion

Contraste de texto de pelo menos 4,5:1, alvos de toque de 44px e movimento reduzido
respeitado.
