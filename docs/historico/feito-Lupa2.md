# Feito Lupa2

## O que fez
1. Leitura e analise minuciosa de `docs/BRIEFING.md`, `docs/BRIEFING-F1.md`, `docs/tarefas-f1/Lupa2.md` e dos relatorios dos predecessores (`docs/feito-Tinta2.md`, `docs/feito-Cofre2.md`, `docs/feito-Chave.md`, `docs/feito-Balcao.md`).
2. Criacao da suite completa de testes adversariais de ponta a ponta em `apps/web/test/fase1.e2e.test.ts` (Vitest), cobrindo todos os cenarios (a) a (i) especificados:
   - **(a) Cadastro completo e abertura de subdominio**: Cria usuario via Better Auth (`/api/auth/sign-up/email`), cria loja via transacao multitenant vinculando dono_user_id e novo `loja_id` UUID. Testa chamada HTTP com `Host: slug.localhost:PORT` e valida que a pagina responde com HTTP 200 contendo o nome e informacoes publicas da loja.
   - **(b) Slug ocupado**: Valida que a rota `GET /api/slug?valor=...` retorna `{ disponivel: false, status: 'ocupado' }` e que tentativa de submissao em `POST /api/cadastro` rejeita com HTTP 400.
   - **(c) Slugs reservados**: Valida que termos reservados do sistema (`www`, `app`, `admin`, `api`, `painel`) retornam status `'reservado'` e `disponivel: false`.
   - **(d) Slugs ofensivos**: Valida deteccao pelo dicionario de palavras ofensivas retornando status `'ofensivo'` e `disponivel: false`.
   - **(e) Formatos invalidos de slug**: Testa caracteres maiusculos, acentos, espacos, hifens no inicio/fim e comprimentos inferiores a 3 caracteres, confirmando status `'invalido'` e `disponivel: false`.
   - **(f) Ciclo de troca de endereco e quarentena de 30 dias**:
     - Realiza troca de slug via `POST /api/endereco` com sessao ativa.
     - Confirma que o slug antigo passa a retornar 404 imediatamente no Host correspondente.
     - Confirma que o slug novo abre com sucesso (200) no novo Host.
     - Confirma que outra loja nao consegue assumir o slug antigo (permanece bloqueado com status `'bloqueado'` e data de liberacao futura em `slugs_bloqueados`).
     - Confirma que a mesma loja consegue reassumir seu slug anterior.
     - Simula expiracao da quarentena de 30 dias (`UPDATE slugs_bloqueados SET liberado_em = NOW() - INTERVAL '1 day'`) com conexao administrativa e valida que outra loja consegue entao registrar com sucesso o slug expirado.
   - **(g) Adversarial multitenant entre usuarios**:
     - Tentativa de acesso sem sessao a `POST /api/endereco` e `GET /painel` resulta em 401 ou redirecionamento para login.
     - Usuario A autenticado tenta enviar `loja_id` ou parametros da Loja B na rota `POST /api/endereco`: a rota ignora IDs forjados no corpo da requisicao e opera estritamente sobre a loja obtida atraves de `lojaDoUsuario(sessao.usuario.id)`. A loja B permanece intacta.
   - **(h) Prevencao de usuarios orfaos**: Testa submissao de cadastro com WhatsApp invalido ou vazio; confirma falha da operacao e faz verificacao direta no banco de dados Neon assegurando que nenhum usuario orfao foi persistido na tabela `user`.
   - **(i) Politica de senha**: Testa tentativa de cadastro com senha com menos de 8 caracteres; confirma recusa pelo Better Auth e ausencia de usuario persistido no banco.
3. Teardown rigoroso de limpeza:
   - Todas as entidades criadas durante a execucao dos testes (usuarios, contas, sessoes, lojas, configuracoes, produtos e slugs bloqueados) sao expurgadas ao final do ciclo de testes diretamente via conexao administrativa `DATABASE_URL`, garantindo que nao haja poluicao no banco de producao/desenvolvimento.
4. Execucao e validacao:
   - Teste executado com sucesso: `9/9` testes da suite E2E aprovados (100%).
   - Total em `apps/web`: `21/21` testes aprovados (12 de middleware + 9 de ponta a ponta).

## Como rodar os testes
Para rodar a suite completa de ponta a ponta da Fase 1:
```bash
npx vitest run test/fase1.e2e.test.ts
```

Para rodar todos os testes do pacote web:
```bash
npm test -w apps/web
```

Para rodar todos os testes de todos os workspaces do monorepo:
```bash
npm test
```

## O que ficou pendente
- Nenhum item pendente. Todos os requisitos da Fase 1 foram integrados, verificados e aprovados de ponta a ponta com sucesso.
