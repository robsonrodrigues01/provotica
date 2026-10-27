# Feito Cofre3

## O que foi feito
1. Analise detalhada dos contratos em docs/BRIEFING.md, docs/BRIEFING-F1.md, docs/BRIEFING-F2.md e docs/tarefas-f2/Cofre3.md.
2. Criacao da migration packages/db/migrations/008_produtos_fase2.sql (idempotente):
   - Tabela produtos:
     - Adicao das colunas: marca (text not null default ''), tipo, publico, desconto_percentual, cor_armacao, cor_lente, material, medida_frente_mm, medida_haste_mm, medida_ponte_mm, foto_frente_chave, foto_lado_chave, glb_chave, glb_tamanho_bytes, atualizado_em (timestamptz not null default now()).
     - Remocao da coluna antiga glb_url.
     - Adicao de constraints de check: publico (masculino, feminino, unissex), desconto_percentual (0 a 100), medidas de frente, haste e ponte (> 0 e <= 300 quando nao nulos), preco_centavos (>= 0).
   - Tabela produto_fotos:
     - Remocao da coluna url.
     - Adicao de chave (text) e ordem (smallint not null default 0).
   - Tabela configuracoes_loja:
     - Adicao das colunas: mostrar_preco (boolean not null default true), mostrar_desconto (boolean not null default true), frete_ativo (boolean not null default false), frete_regiao (text), logo_chave (text).
     - Remocao da coluna logo_url.
     - Defaults configurados: cor_principal '#002BFD', layout 'classico', mensagem_quero_este 'Olá! Tenho interesse neste modelo.'.
   - Triggers plpgsql de validacao:
     - verificar_limite_produtos: trigger BEFORE INSERT em produtos. Le o plano da loja, aplica pg_advisory_xact_lock(hashtext(NEW.loja_id::text)) para travar condicoes de corrida em insercoes concorrentes, conta os produtos da loja e lanca excecao limite_do_plano (ERRCODE P0001) quando atingir o teto do plano (essencial: 20, profissional: 60, rede: 150, ilimitado: sem limite).
     - verificar_limite_fotos_produto: trigger BEFORE INSERT em produto_fotos. Confere que o produto pertence a mesma loja e limita em no maximo 8 fotos por produto, lancando limite_fotos (ERRCODE P0001).
     - Concessao de permissao EXECUTE ao papel provotica_app.
3. Execucao das migrations com sucesso no banco Neon via npm run migrate -w @provotica/db.
4. Implementacao em TypeScript:
   - packages/db/src/lojas.ts: inclusao dos codigos limite_do_plano e limite_fotos no tipo CodigoErroLoja; exportacao de tratarErroPostgres com suporte a check constraints (codigo 23514) e P0001.
   - packages/db/src/produtos.ts:
     - Funcoes listarProdutos, obterProduto (com fotosExtras ordenadas), contarProdutos, criarProduto, atualizarProduto e removerProduto.
     - Todas rodando com withLoja(lojaId) sob RLS ativo.
     - Dados em camelCase na borda TypeScript com aliases compativeis em snake_case.
     - Em atualizarProduto e removerProduto, retorno exato das chaves de arquivos (fotos e GLB) que deixaram de ser referenciadas.
   - packages/db/src/configuracoes.ts:
     - Funcoes obterConfiguracoes e salvarConfiguracoes sob withLoja(lojaId).
     - Caso a loja nao possua registro em configuracoes_loja, retorna os valores padrao definidos em CONFIGURACOES_PADRAO.
     - salvarConfiguracoes realiza upsert preservando valores nao modificados e retornando chavesRemovidas em caso de troca de logo.
   - packages/db/src/index.ts: reexportacao de todas as funcoes, tipos e constantes de produtos e configuracoes.
   - packages/db/src/connection.ts: adicao de dns.setDefaultResultOrder('ipv4first') para evitar timeouts de conexao IPv6 no ambiente macOS ao se conectar ao pooler do Neon.
5. Criacao da suite de testes packages/db/test/produtos.test.ts cobrindo 25 cenarios:
   - CRUD completo de produto e fotos extras ordenadas.
   - Rejeicao de constraints no banco (publico invalido, desconto > 100, desconto negativo, medidas invalidas, preco negativo).
   - Validacao de limites nos 4 planos (essencial 20, profissional 60, rede 150, ilimitado passando de 150), com carga em lote rapida via generate_series.
   - Comparacao dos limites do trigger com limiteArmacoes de @provotica/billing.
   - Limite estrito de no maximo 8 fotos extras por produto.
   - Concorrencia com pg_advisory_xact_lock: 25 chamadas simultaneas de criarProduto em loja essencial com 15 produtos previos resultando em exatamente 5 sucessos e 20 falhas com limite_do_plano, finalizando com contagem 20.
   - Isolamento RLS entre Loja A e Loja B: lista, busca, atualizacao, remocao, tentativa de foto cruzada e isolamento de configuracoes.
6. Atualizacao dos testes legados em test/isolamento.test.ts para adequacao a coluna chave em produto_fotos.
7. Execucao de toda a suite de testes do pacote db via npm run test -w @provotica/db com 100% de sucesso (59 testes passando).

## Como rodar os testes
Para rodar as migrations:
```bash
npm run migrate -w @provotica/db
```

Para rodar a suite completa de testes do banco:
```bash
npm run test -w @provotica/db
```

Para rodar especificamente os testes da Fase 2 de produtos:
```bash
npx vitest run test/produtos.test.ts
```

## O que ficou pendente
- Nada pendente. Todas as tarefas do roteiro de Cofre3 e o ajuste solicitado de concorrencia foram implementados e validados com 100% de testes aprovados.
