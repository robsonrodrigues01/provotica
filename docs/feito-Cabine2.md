# Relatório de Conclusão: Cabine2 - Rotas, Páginas e Gating de Cobrança

## 1. Arquivos Criados e Alterados

### 1.1 Biblioteca e Configurações
- `apps/web/lib/billing.ts`: Singleton de dependências (`obterDependenciasBilling`), verificação de acesso da loja (`obterAcessoDaLoja`), detecção de modo teste (`ehModoTeste`) e reexportação dos tipos e constantes de planos.
- `apps/web/vercel.json`: Agendamento da cron diária de cobrança (`0 11 * * *` chamando `/api/cron/billing`).
- `packages/billing/package.json`: Exportação de `./planos` para viabilizar importações client-side leves sem dependências de servidor ou banco de dados.

### 1.2 Rotas de API Implementadas
- `apps/web/app/api/webhooks/abacatepay/route.ts`: Recebe webhook da AbacatePay, extrai corpo cru com `request.text()`, cabeçalhos e query params, chamando `processarWebhook` e retornando o status do serviço.
- `apps/web/app/api/cron/billing/route.ts`: Rota de rotina diária protegida por Bearer `CRON_SECRET` com comparação em tempo constante (`crypto.timingSafeEqual`), executando geração de Pix mensal, atrasos, cancelamentos vencidos e expiração de créditos.
- `apps/web/app/api/billing/contratar/route.ts`: Contratação inicial de assinatura vinculada à sessão autenticada (`lojaDaSessao`), gerando checkout de cartão ou cobrança Pix.
- `apps/web/app/api/billing/pack/route.ts`: Compra avulsa de pacotes de créditos para a loja da sessão.
- `apps/web/app/api/billing/cancelar/route.ts`: Solicitação de cancelamento de assinatura agendado para o fim do ciclo pago.
- `apps/web/app/api/billing/reativar/route.ts`: Reativação de assinatura que estava em cancelamento agendado.
- `apps/web/app/api/billing/trocar-plano/route.ts`: Alteração de plano (upgrade ou downgrade conforme limite de armações cadastradas).
- `apps/web/app/api/billing/reembolso/route.ts`: Solicitação de reembolso dentro da política dos 7 dias corridos sem consumo de créditos.
- `apps/web/app/api/billing/estado/route.ts`: Consulta unificada de saldo, plano, status, faturas e elegibilidade de reembolso.
- `apps/web/app/api/billing/cobranca/[id]/route.ts`: Consulta de cobrança individual com isolamento estrito por loja e parâmetros assíncronos (`Promise<params>` do Next 16).
- `apps/web/app/api/billing/dev/simular-pagamento/route.ts`: Simulação de liquidação de pagamento exclusiva para modo de desenvolvimento/teste fora de produção.
- `apps/web/app/api/cadastro/route.ts`: Ajustado para devolver `redirecionarPara: '/painel/contratar'`.

### 1.3 Páginas do Painel
- `apps/web/app/(painel)/painel/contratar/page.tsx` e `contratar-cliente.tsx`: Tela de contratação inicial responsiva (390px e desktop), seleção de planos com comparativo, escolha de forma de pagamento (Pix com QR Code em `<img>` com `alt` e botão de cópia, ou cartão via checkout), polling a cada 3 segundos até confirmação e botão de simulação em modo de teste.
- `apps/web/app/(painel)/painel/plano-e-cobranca/page.tsx` e `plano-cliente.tsx`: Tela de gestão de plano, exibição de saldos de plano e pack, extrato de faturas, botão de compra de packs adicionais, troca de plano, cancelamento, reativação e pedido de reembolso com aviso da política.
- `apps/web/app/(painel)/cadastro/page.tsx`: Ajustado formulário de cadastro para redirecionar para `/painel/contratar` e importações leves de planos.

### 1.4 Gating de Acesso e Disponibilidade
- `apps/web/app/(painel)/painel/layout.tsx`: Gating do painel que permite acesso irrestrito às rotas `/painel/contratar` e `/painel/plano-e-cobranca`, bloqueando demais áreas para lojas aguardando pagamento ou em atraso, exibindo faixas informativas de aviso.
- `apps/web/app/(loja)/loja-site/[slug]/layout.tsx`, `page.tsx` e `p/[id]/page.tsx`: Gating do catálogo público através de `obterDisponibilidadeLojaPorSlug`, mantendo a loja no ar para status liberado ou painel_bloqueado, e exibindo página com status 200 e texto "Esta loja está temporariamente indisponível." caso esteja fora do ar ou aguardando pagamento.

## 2. Testes Executados

### 2.1 Testes HTTP de Faturamento (`test/billing.http.test.ts`)
Executados todos os 16 testes adversariais da suíte `apps/web/test/billing.http.test.ts`, obtendo 100% de sucesso (16/16 aprovados):
1. Setup: cadastro de Loja A e Loja B via `/api/cadastro` obtendo sessões reais.
2. Rotas `/api/billing/*` exigem sessão (sem cookie retorna 401).
3. Nenhuma rota de billing aceita `loja_id` do corpo (operações utilizam apenas a loja da sessão autenticada).
4. Rota `/api/cron/billing` exige Bearer `CRON_SECRET` com comparação em tempo constante.
5. Antes do pagamento: loja recém-cadastrada tem status `aguardando_pagamento`, painel redireciona para contratar e catálogo fica indisponível.
6. Loja A contrata plano essencial via Pix gerando cobrança pendente com código Pix.
7. Webhook `/api/webhooks/abacatepay` rejeita requisições sem segredo ou com HMAC inválido (retorna 401).
8. Webhook válido de pagamento ativa assinatura, libera painel e entrega créditos do plano.
9. Idempotência estrita: o mesmo webhook repetido 3 vezes não duplica créditos.
10. Renovação da assinatura não entrega novos créditos.
11. Compra de pack por Pix soma créditos e webhook repetido não soma novamente.
12. Atraso com `max_payment_retries_exceeded` bloqueia o painel e mantém catálogo no ar.
13. Avanço do relógio além dos 3 dias úteis de tolerância coloca a loja fora do ar, e pagamento restaura.
14. Cancelamento agendado mantém acesso até o fim do ciclo, e após vencimento zera créditos do plano e mantém os de pack.
15. Pedido de reembolso permitido apenas quando elegível (7 dias da 1a cobrança e sem créditos consumidos).
16. Isolamento multitenant estrito entre Loja A e Loja B tanto em nível HTTP quanto em nível RLS no banco de dados.

### 2.2 Testes Unitários de Cobrança (`packages/billing`)
Todos os 100 testes unitários em `packages/billing` executados com sucesso (planos, domínio, mensagens, gateway e serviços).

## 3. O que Ficou Pendente
- Não há pendências de implementação das rotas, telas, regras de negócio ou gating solicitados para a Cabine2.
- O servidor de desenvolvimento na porta 3000 foi preservado intacto.
