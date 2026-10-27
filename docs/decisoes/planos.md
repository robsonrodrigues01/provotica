# Planos e cobrança

Decidido em 27/10/2026, em entrevista com o Robson. Substitui o modelo da Fase 5 (planos Essencial, Profissional, Rede e Ilimitado, com limite de armações e créditos inclusos). O código ainda segue o modelo antigo; esta é a especificação a implementar.

## Ideia

O que custa para a Provótica é gerar o 3D de uma armação (cerca de US$0,50 por armação no motor, uma vez só). Guardar e mostrar o catálogo custa quase nada. Por isso a mensalidade cobre a vitrine, e o 3D é pago uma vez, por créditos.

## Plano Vitrine

- R$129,90 por loja por mês.
- Inclui: armações ilimitadas, layouts, botão de WhatsApp, indicadores e o provador ligado (ao vivo e por foto).
- O provador só aparece nas armações que têm 3D.
- Na prova por foto, o motor encaixa a armação no próprio aparelho. Nenhuma IA gera imagem e a foto não sai do celular.
- Não há mais limite de armações nem créditos inclusos no plano.

## Várias lojas

- Com 2 lojas ou mais, todas saem com 10% de desconto: R$116,91 cada.
- Uma cobrança só por mês para a ótica, com o total. Abrir ou fechar loja ajusta o valor no ciclo seguinte.

## Anual

- 12 meses pelo preço de 10, pago de uma vez por Pix ou cartão.
- Soma com o desconto de várias lojas (2 lojas: 2 × R$116,91 × 10 = R$2.338,20 por ano).
- Loja aberta no meio do ano paga proporcional até o fim do ano, para todas renovarem juntas.
- Cancelar no meio do ano não devolve nada: o acesso continua até o fim do período pago e não renova. Reembolso só nos 7 primeiros dias, como no mensal.

## Créditos de 3D

- Só a Provótica gera o 3D, pelo motor que está em um projeto separado e será integrado depois. O lojista não envia GLB.
- Gerar o 3D de uma armação gasta 1 crédito, uma vez só. O 3D fica com a armação enquanto a loja for assinante.
- Preços (tabela que já existe no código): 1 por R$9,90; 5 por R$47,03; 10 por R$89,10; 20 por R$168,30; 50 por R$396,00; 100 por R$742,50.
- Créditos e 3D são de cada loja. A mesma armação em duas lojas gasta dois créditos.
- Créditos comprados vencem 12 meses depois da compra.
- Falha técnica na geração devolve o crédito (regra que já existe).

## Boas-vindas

- Cada loja ganha 10 créditos na primeira mensalidade paga.
- Valem 90 dias.
- Usar só os créditos de boas-vindas não tira o direito ao reembolso de 7 dias. Usar crédito comprado tira.

## Cancelamento e volta

- Os 3D gerados ficam guardados por 12 meses depois do fim do acesso. Se a loja voltar nesse prazo, eles reaparecem sem pagar de novo. Depois disso são apagados.

## Fora deste documento

- Atraso, bloqueio do painel e saída do ar seguem a regra da Fase 5 (docs/historico/BRIEFING-F5.md).
- A política de reembolso precisa ser reescrita com a regra das boas-vindas acima.
- Riscos anotados: a receita recorrente vem só da mensalidade; redes podem reclamar de pagar o 3D da mesma armação em cada loja.
