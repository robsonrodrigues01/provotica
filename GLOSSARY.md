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

**Operador interno**:
Pessoa da equipe Provótica que acessa a área interna para acompanhar contas de lojistas e empresas e operar a fila de Jobs 3D.
_Avoid_: Admin (genérico), suporte, staff

**Membro da Empresa**:
Pessoa vinculada a uma Empresa que acessa o Console da Empresa com um papel definido para gerenciar chaves, domínios, biblioteca e faturamento.
_Avoid_: Usuário da empresa, colaborador, operador

**Job 3D**:
Pedido de geração de modelo 3D de uma armação, originado pelo cadastro guiado de uma Loja ou pela API de uma Empresa, acompanhado até ficar pronto ou falhar.
_Avoid_: Tarefa, processamento, render

**Embed**:
Provador virtual incorporável que uma Empresa instala no próprio site ou e-commerce, autorizado por chave e domínio, sem usar a vitrine da Provótica.
_Avoid_: Widget (genérico), iframe, plugin

**Modo Em Você**:
Visualização no catálogo público de uma Loja em que o cliente final usa a própria foto para ver várias armações aplicadas no rosto direto na grade de produtos.
_Avoid_: Provador de grade, filtro de rosto, try-on em massa
