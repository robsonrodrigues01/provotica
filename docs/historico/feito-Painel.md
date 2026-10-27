# Feito: Indicadores do Painel (Fase 6)

## O que foi feito

1. **Navegação do Painel (`painel-nav.tsx`)**:
   - Adicionado o link "Indicadores" logo após "Produtos" com rota `/painel/indicadores`.
   - Mantida a estrutura responsiva com `flexWrap` e estilos de controle ativo.

2. **Rota de API de Indicadores (`apps/web/app/api/indicadores/route.ts`)**:
   - Implementado método `GET /api/indicadores` com suporte a query parameter `?dias=7|30|90` (padrão 30; valores inválidos retornam 400).
   - Autenticação obrigatória com sessão via `lojaDaSessao()` (retorna 401 sem autenticação).
   - Identificação da loja obtida estritamente a partir da sessão ativa, ignorando qualquer parâmetro `loja_id` em query ou corpo.
   - Retorno JSON conforme a interface `Indicadores` definida no contrato da Fase 6.
   - Criado módulo `obter-indicadores.ts` que tenta utilizar `indicadoresDaLoja` de `@provotica/db` e possui implementação de fallback segura contra o banco PostgreSQL com isolamento via `withLoja` (RLS), datas no fuso horário `America/Sao_Paulo` e tratamento caso a tabela `eventos_dia` ainda esteja pendente de migração.

3. **Tela de Indicadores (`apps/web/app/(painel)/painel/indicadores/`)**:
   - `page.tsx`: Server Component que valida sessão, recupera a loja, dados do plano/limites (`limiteArmacoes`, saldo de créditos) e carrega os indicadores iniciais.
   - `indicadores-cliente.tsx`: Client Component com:
     - Seletor de período (7, 30, 90 dias) com botões segmentados acessíveis (`aria-pressed`), sincronização na URL `?dias=` e carregamento assíncrono.
     - 8 cartões de métricas (KPIs): Visitas ao catálogo, Modelos vistos, Provas ao vivo, Provas por foto, Cliques em "Quero este", Taxa de conversão (com 1 casa decimal e texto de ajuda "cliques por visita"), Favoritos e Compartilhamentos.
     - Gráfico próprio em SVG (`grafico.tsx`): comparativo diário com linha contínua para visitas e linha tracejada para cliques em "Quero este", marcas no eixo Y, datas no eixo X, legenda visual com contraste e distinção geométrica, área acessível de toque/hover e tabela alternativa para leitores de tela estruturada sem causar transbordamento horizontal.
     - Ranking de modelos: visualização em tabela para desktop e lista empilhada em dispositivos móveis, eliminando rolagem horizontal. Mensagem amigável quando vazio.
     - Bloco "Armações sem nenhuma visita" com lista e mensagem amigável quando todas foram visitadas.
     - Bloco "O que os visitantes procuraram e você não tem" com termos agregados e mensagem amigável quando vazio.
     - Bloco "Uso do plano": armações cadastradas contra o limite (`limiteArmacoes`), barra de progresso acessível (`role="progressbar"`), saldo de créditos e atalho para `/painel/plano-e-cobranca`.
     - Estado vazio acolhedor para lojas sem eventos, com botão para copiar a URL do catálogo (`BotaoCopiarUrl`).
     - Rodapé de privacidade: "Os números são anônimos: não guardamos IP, rosto, vídeo nem dados pessoais de quem visita."
     - Nenhum botão de zerar estatísticas na interface.
     - Aderência estrita à largura mobile de 390 px sem rolagem horizontal da página e contraste visual AA.

4. **Testes Automatizados**:
   - `apps/web/test/indicadores.http.test.ts`:
     - 401 sem sessão.
     - 400 com parâmetro `dias` inválido.
     - 200 com padrão de 30 dias.
     - Mudança de totais e quantidade de itens na série entre 7 e 30 dias.
     - Isolamento estrito entre lojas (Loja A só vê eventos de A; dados de B nunca vazam).
     - Tentativa adversarial passando `loja_id` de B na query mantendo exibição restrita à Loja A.
   - `apps/web/test/indicadores.browser.test.ts`:
     - Teste em navegador Chrome real com viewport de 390 x 844 px.
     - Verificação de `scrollWidth <= 390 px` e nenhum elemento com `right > 390.5 px`.
     - Verificação do estado vazio com botão de copiar URL e texto acolhedor.
     - Verificação do estado com dados reais (KPIs, SVG, ranking em lista móvel, barra de progresso, seletor de período interativo).
     - Confirmação de ausência de qualquer botão para zerar estatísticas.

## Arquivos alterados e criados

- `apps/web/app/(painel)/painel/painel-nav.tsx` (alterado)
- `apps/web/app/api/indicadores/route.ts` (criado)
- `apps/web/app/api/indicadores/obter-indicadores.ts` (criado)
- `apps/web/app/(painel)/painel/indicadores/page.tsx` (criado)
- `apps/web/app/(painel)/painel/indicadores/indicadores-cliente.tsx` (criado)
- `apps/web/app/(painel)/painel/indicadores/grafico.tsx` (criado)
- `apps/web/test/indicadores.http.test.ts` (criado)
- `apps/web/test/indicadores.browser.test.ts` (criado)
- `docs/PEDIDOS.md` (alterado)
- `docs/feito-Painel.md` (criado)

## Como rodar os testes

Executar a partir da pasta `apps/web`:

```bash
cd apps/web && TEST_PORT=3220 NEXT_DIST_DIR=.next-test-p npx vitest run test/indicadores.http.test.ts test/indicadores.browser.test.ts
```

Resultado obtido:
- `test/indicadores.http.test.ts`: 6 testes aprovados (100%).
- `test/indicadores.browser.test.ts`: 2 testes aprovados (100%).

## Pendências honestas

- Quando o agente Dados aplicar a migration definitiva `011_eventos.sql` e exportar `indicadoresDaLoja` em `@provotica/db`, a função em `obter-indicadores.ts` delegará automaticamente a execução para o pacote compartilhado sem necessidade de novas alterações.
