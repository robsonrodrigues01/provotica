# Feito por Balcao

## O que foi feito

1. Middleware e Roteamento por Host:
   - Atualizado `apps/web/lib/host.ts` para identificar o host `app.localhost` (e `app.provotica.com.br`) como destino do grupo `painel`.
   - Mapeado o host `painel.localhost` (e `painel.provotica.com.br`) para redirecionamento 307 com destino a `app.localhost` (e `app.provotica.com.br`), preservando porta e caminho.
   - Atualizado `apps/web/middleware.ts` para reescrever a rota raiz `/` no host `app.localhost` para `/painel`, permitindo que rotas filhas como `/cadastro` e `/entrar` sigam diretamente. Adicionado suporte a `x-forwarded-host`.
   - Atualizados os testes unitários em `apps/web/test/middleware.test.ts`, cobrindo 12 cenários de roteamento e redirecionamento, todos passando.

2. API de Verificação de Endereço (`GET /api/slug`):
   - Criado `apps/web/app/api/slug/route.ts` validando o parâmetro `valor`.
   - Validação prévia no servidor usando `validarSlug` de `@provotica/shared` para formato, palavras reservadas e ofensivas.
   - Consulta ao banco via `slugStatus` de `@provotica/db`.
   - Retorno padronizado em JSON com `{ status, mensagem }` para os status: livre, ocupado, bloqueado, invalido, reservado e ofensivo.

3. API de Cadastro (`POST /api/cadastro`):
   - Criado `apps/web/app/api/cadastro/route.ts`.
   - Validações de servidor: senha mínima de 8 caracteres, nome do responsável, nome da ótica (2 a 80 caracteres), e-mail válido, WhatsApp obrigatório com máscara e normalização para 55 + DDD + dígitos, e slug livre.
   - Criação de usuário via Better Auth (`auth.api.signUpEmail`).
   - Criação da loja via `criarLoja` de `@provotica/db`.
   - Mecanismo de rollback: caso `criarLoja` falhe, remove o usuário criado nas tabelas do Better Auth (`session`, `account`, `user`) via conexão administrativa do dono, evitando usuários órfãos sem loja.
   - Repasse dos cookies de sessão (`better-auth.session_token`) no cabeçalho `set-cookie` com status 201 e redirecionamento para `/painel`.

4. API de Troca de Endereço (`POST /api/endereco`):
   - Criado `apps/web/app/api/endereco/route.ts`.
   - Protegido por sessão obrigatória via `obterSessao()`. Retorna 401 caso não autenticado.
   - Recupera a loja pertencente ao usuário logado via `lojaDoUsuario(sessao.usuario.id)`, impedindo manipulação de lojas de terceiros (ignora qualquer `loja_id` vindo do corpo da requisição).
   - Valida o novo slug com `@provotica/shared` e verifica disponibilidade via `slugStatus(novoSlug, loja.id)`.
   - Executa a troca via `trocarSlug` de `@provotica/db`.

5. Página de Cadastro (`/cadastro`):
   - Criada em `apps/web/app/(painel)/cadastro/page.tsx` com abordagem mobile-first e tokens de design de `@provotica/themes`.
   - Campos: nome do responsável, nome da ótica, e-mail, senha, WhatsApp com máscara brasileira e slug.
   - Verificação em tempo real do slug enquanto o usuário digita, utilizando debounce de 350ms e exibindo status visual claro (livre, ocupado, bloqueado, inválido, reservado ou ofensivo).
   - Seleção interativa do plano em 4 cartões (Essencial, Profissional, Rede, Ilimitado) com preços e limites de recursos.

6. Página de Entrada (`/entrar`):
   - Criada em `apps/web/app/(painel)/entrar/page.tsx`.
   - Formulário de e-mail e senha integrado ao `authClient.signIn.email`.
   - Botão de login com Google condicional, exibido apenas quando `NEXT_PUBLIC_GOOGLE_ENABLED=true`.
   - Mensagens de erro visíveis e link para a página de cadastro.

7. Página do Painel (`/painel`):
   - Atualizada em `apps/web/app/(painel)/painel/page.tsx`, protegida por Server Component com `exigirSessao()`.
   - Redireciona automaticamente para `/entrar` caso não haja sessão ativa.
   - Exibe nome da ótica, endereço do catálogo como link clicável (`http://slug.localhost:3000`), plano contratado, link para troca de endereço e botão de logout (`BotaoSair`).
   - Exibe aviso caso a conta não possua ótica vinculada.

8. Página de Troca de Endereço (`/painel/endereco`):
   - Criada em `apps/web/app/(painel)/painel/endereco/page.tsx`, protegida por `exigirSessao()`.
   - Aviso explícito de que o endereço antigo para de funcionar imediatamente e fica bloqueado por 30 dias para outras óticas.
   - Verificação em tempo real do novo slug com debounce.
   - Caixa de confirmação obrigatória antes de permitir a submissão.

## Como rodar os testes

1. Testes unitários do middleware e roteamento:
   ```bash
   npx vitest run test/middleware.test.ts
   ```

2. Testes de ponta a ponta (E2E):
   ```bash
   npx vitest run test/fase1.e2e.test.ts
   ```

3. Testes manuais com servidor ativo (`npm run dev -w apps/web`):
   - Consulta de slug livre:
     ```bash
     curl -s -H 'Host: app.localhost:3000' 'http://localhost:3000/api/slug?valor=minha-otica-demo'
     ```
   - Consulta de slug reservado:
     ```bash
     curl -s -H 'Host: app.localhost:3000' 'http://localhost:3000/api/slug?valor=admin'
     ```
   - Consulta de slug ofensivo:
     ```bash
     curl -s -H 'Host: app.localhost:3000' 'http://localhost:3000/api/slug?valor=caralho'
     ```
   - Redirecionamento de painel.localhost para app.localhost:
     ```bash
     curl -i -s -H 'Host: painel.localhost:3000' 'http://localhost:3000/'
     ```
   - Tentativa de acesso ao painel sem cookie (deve retornar 307 para /entrar):
     ```bash
     curl -i -s -H 'Host: app.localhost:3000' 'http://localhost:3000/painel'
     ```
   - Cadastro completo via POST /api/cadastro:
     ```bash
     curl -i -s -c cookies.txt -H 'Host: app.localhost:3000' -H 'Origin: http://app.localhost:3000' \
       -H 'Content-Type: application/json' \
       -d '{"nome":"Dono Teste","nomeLoja":"Otica Teste","email":"dono@otica.teste","senha":"SenhaSegura123!","whatsapp":"(11) 98765-4321","slug":"otica-teste","plano":"profissional"}' \
       'http://localhost:3000/api/cadastro'
     ```
   - Acesso ao painel autenticado:
     ```bash
     curl -s -b cookies.txt -H 'Host: app.localhost:3000' 'http://localhost:3000/painel'
     ```
   - Troca de endereço via POST /api/endereco:
     ```bash
     curl -i -s -b cookies.txt -H 'Host: app.localhost:3000' -H 'Origin: http://app.localhost:3000' \
       -H 'Content-Type: application/json' \
       -d '{"slug":"otica-teste-novo"}' \
       'http://localhost:3000/api/endereco'
     ```
   - Acesso ao slug antigo (deve retornar 404):
     ```bash
     curl -i -s -H 'Host: otica-teste.localhost:3000' 'http://localhost:3000/'
     ```
   - Acesso ao slug novo (deve retornar 200):
     ```bash
     curl -i -s -H 'Host: otica-teste-novo.localhost:3000' 'http://localhost:3000/'
     ```

## O que ficou pendente

Nenhuma pendência no escopo do Balcão. Todas as telas, rotas de API, regras de validação, integração com o Better Auth e isolamento de lojas por usuário foram concluídas e testadas. Os dados de teste criados durante as validações manuais foram devidamente removidos do banco de dados.
