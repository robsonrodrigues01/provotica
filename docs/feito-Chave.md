# Feito Chave

## O que foi feito
1. Instalacao das dependencias `better-auth` e `pg` em `apps/web`, alem de `@types/pg` em devDependencies.
2. Configuracao do carregamento de ambiente no `apps/web/next.config.ts` e em `apps/web/lib/auth.ts`, garantindo que as variaveis do `.env.local` estejam acessiveis.
3. Criacao de `apps/web/lib/auth.ts` inicializando o Better Auth com:
   - Pool PostgreSQL conectado via `DATABASE_URL` (dono).
   - `baseURL` configurada via `BETTER_AUTH_URL`.
   - `secret` configurado via `BETTER_AUTH_SECRET`.
   - `trustedOrigins` permitindo `http://app.localhost:3000` e `http://localhost:3000`.
   - Autenticacao por e-mail e senha habilitada com tamanho minimo de senha de 8 caracteres.
   - Provedor social Google configurado condicionalmente caso existam `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.
4. Criacao da rota de API `apps/web/app/api/auth/[...all]/route.ts` utilizando `toNextJsHandler(auth)` com exports de `GET` e `POST`.
5. Criacao do cliente de autenticacao `apps/web/lib/auth-client.ts` utilizando `createAuthClient` do pacote `better-auth/react`.
6. Criacao dos utilitarios de sessao no servidor em `apps/web/lib/sessao.ts`:
   - `obterSessao()`: le os cabecalhos da requisicao via `headers()` de `next/headers`, consulta `auth.api.getSession` e devolve `{ usuario: { id, email, name } }` ou `null`.
   - `exigirSessao()`: invoca `obterSessao()` e redireciona para `/entrar` caso o usuario nao esteja autenticado.
7. Criacao da migration idempotente `packages/db/migrations/007_better_auth.sql`:
   - Tabelas `user`, `session`, `account` e `verification` conforme a especificacao do Better Auth para PostgreSQL.
   - Indices em `session("userId")` e `account("userId")`.
   - Estrutura sem politicas RLS e sem conceder permissoes ao papel restrito `provotica_app` (apenas o servidor e o papel dono acessam).
8. Execucao da migration via `npm run migrate -w @provotica/db`, concluida com sucesso no banco de dados.
9. Execucao do servidor de desenvolvimento Next.js (`npm run dev -w apps/web`) e validacao completa de ponta a ponta via `curl`:
   - Cadastro via `POST /api/auth/sign-up/email`: status 200 OK, usuario criado e cookie de sessao `better-auth.session_token` emitido.
   - Login via `POST /api/auth/sign-in/email`: status 200 OK e nova sessao emitida.
   - Consulta de sessao via `GET /api/auth/get-session` passando o cookie da sessao: status 200 OK com os dados do usuario e da sessao retornados.
   - Limpeza do usuario e sessoes de teste do banco de dados apos a validacao.

## Endpoints do Better Auth
A rota `apps/web/app/api/auth/[...all]/route.ts` disponibiliza todos os endpoints nativos do Better Auth, incluindo:
- `POST /api/auth/sign-up/email`: cadastro de usuario com `{ name, email, password }`.
- `POST /api/auth/sign-in/email`: autenticacao por e-mail e senha com `{ email, password }`.
- `GET /api/auth/get-session`: obtencao dos dados da sessao e do usuario autenticado a partir dos cookies.
- `POST /api/auth/sign-out`: encerramento da sessao e revogacao do cookie.

## Como ligar o login com Google
Para habilitar o login social com Google, basta definir as seguintes variaveis no arquivo `.env.local`:
```env
GOOGLE_CLIENT_ID="seu_client_id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="seu_client_secret"
```
Quando ambas as variaveis estao definidas no ambiente, o arquivo `apps/web/lib/auth.ts` ativa automaticamente o provedor Google no Better Auth.

No cliente React (`apps/web/lib/auth-client.ts`), a autenticacao via Google pode ser iniciada chamando:
```ts
await authClient.signIn.social({
  provider: "google",
  callbackURL: "http://app.localhost:3000/painel",
});
```

## Como rodar os testes
1. Para reaplicar as migrations do banco de dados:
```bash
npm run migrate -w @provotica/db
```

2. Para rodar a suite de testes do banco:
```bash
npm run test -w @provotica/db
```

3. Para testar o fluxo de autenticacao via curl:
```bash
# Subir o servidor de desenvolvimento
npm run dev -w apps/web

# Criar usuario de teste
curl -i -X POST http://localhost:3000/api/auth/sign-up/email \
  -H "Origin: http://app.localhost:3000" \
  -H "Host: app.localhost:3000" \
  -H "Content-Type: application/json" \
  -d '{"name":"Usuario Teste","email":"teste@provotica.com.br","password":"senhaForte123"}' \
  -c /tmp/cookies.txt

# Obter sessao ativa
curl -i -X GET http://localhost:3000/api/auth/get-session \
  -H "Origin: http://app.localhost:3000" \
  -H "Host: app.localhost:3000" \
  -b /tmp/cookies.txt
```

## O que ficou pendente
- Nada pendente. Todos os requisitos da tarefa foram concluidos e testados.
