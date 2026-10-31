# Provótica

Plataforma que dá a óticas um catálogo próprio com prova virtual de óculos no celular, e que oferece o 3D e a prova virtual para empresas por API e embed.

## Language

**Lojista**:
A ótica que assina a Provótica: a pessoa ou empresa dona de uma ou mais lojas e quem usa o painel.
_Avoid_: Cliente, ótica (como assinante), usuário, dono

**Loja**:
A unidade que o lojista paga e opera, com catálogo e endereço próprios, armações próprias e saldo de créditos próprio.
_Avoid_: Ótica (como unidade), filial, catálogo

**Cliente final**:
A pessoa que abre o catálogo de uma loja e prova a armação no celular.
_Avoid_: Cliente, consumidor, visitante, usuário

**Empresa**:
Uma rede de óticas ou um e-commerce que usa a API de 3D e o embed do provador no site próprio, sem usar a vitrine.
_Avoid_: Cliente, parceiro, integrador, rede

**Armação**:
O óculos cadastrado numa loja, com as 5 fotos, a ficha (marca, modelo, material e medidas) e o 3D gerado.
_Avoid_: Produto, modelo, óculos (no cadastro), SKU

**Crédito**:
A unidade que paga a geração do 3D de uma armação, uma única vez. Pertence a uma loja e vence.
_Avoid_: Ponto, token, saldo (o saldo é a soma dos créditos)
