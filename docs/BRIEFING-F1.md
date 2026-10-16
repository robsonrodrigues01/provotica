# Briefing Provótica fase 1: contas e lojas (todos os agentes leem)

Leia antes docs/BRIEFING.md (regras gerais, que continuam valendo: português do Brasil, sem travessão, sem emoji, sem git commit, sem push, nunca mexer nas tabelas fora do escopo, não imprimir segredos). Repo em npm workspaces. Banco: Neon, variáveis em ./.env.local (DATABASE_URL dono, DATABASE_URL_APP papel provotica_app sujeito a RLS, BETTER_AUTH_SECRET, BETTER_AUTH_URL). Fase 0 já pronta (migrations 001 a 005, withLoja, resolverLojaPorSlug, hostParaRota, apps/web com middleware).

## Decisões desta fase (já tomadas, não reabrir)
- Login: Better Auth (pacote better-auth) direto no banco Neon do projeto, e-mail e senha. Google fica pronto no código e só liga se GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET existirem. (O Neon Auth gerenciado não está ativado; Better Auth é a base dele.)
- Cadastro, login e painel ficam no host app.localhost:3000 (produção: app.provotica.com.br). Assim o cookie de sessão é de um host só. painel.localhost redireciona para app.localhost. O catálogo público de cada loja (slug.localhost:3000) não usa login.
- Um usuário tem uma loja nesta fase (lojas.dono_user_id = id do usuário do Better Auth, que é text).
- Plano só registrado (essencial, profissional, rede, ilimitado). Cobrança é a fase 5.
- Tabelas do Better Auth (user, session, account, verification) ficam em public e NÃO têm RLS (não são dados de loja). Só o servidor as acessa. O papel provotica_app não recebe acesso a elas.

## Contrato do banco (agente Cofre2 implementa em packages/db/migrations/006_*.sql, idempotente; todos os outros usam)
Colunas novas em lojas: plano text not null default 'essencial' (check nos 4 valores).
Funções SECURITY DEFINER, search_path fixo (public), EXECUTE só para provotica_app (REVOKE de PUBLIC):
- slug_status(p_slug text, p_loja_id uuid default null) returns text: 'livre', 'ocupado' (existe em lojas de outra loja), 'bloqueado' (em slugs_bloqueados de OUTRA loja com liberado_em > now()), 'invalido' (formato: ^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$, sem hífen duplo seguido não exigido). Se p_loja_id é a dona do slug bloqueado, devolve 'livre'. Slug bloqueado com liberado_em vencido é 'livre'. Não decide palavras reservadas nem ofensivas (isso é do app, via @provotica/shared).
- criar_loja(p_user_id text, p_nome text, p_whatsapp text, p_slug text, p_plano text) returns uuid: valida nome 2 a 80 caracteres, whatsapp só dígitos 10 a 13 (o app normaliza antes), plano válido, slug_status = 'livre', usuário ainda sem loja; insere em lojas e em configuracoes_loja; erro com mensagem curta e código estável (RAISE EXCEPTION USING ERRCODE 'P0001', MESSAGE 'slug_ocupado' etc.: slug_invalido, slug_ocupado, slug_bloqueado, usuario_ja_tem_loja, whatsapp_invalido, nome_invalido, plano_invalido).
- trocar_slug(p_user_id text, p_loja_id uuid, p_novo_slug text) returns text: confere que lojas.dono_user_id = p_user_id (senão 'sem_permissao'), slug_status do novo = 'livre' (considerando p_loja_id), grava o slug antigo em slugs_bloqueados (liberado_em = now() + interval '30 days', loja_id = a loja) e atualiza lojas.slug. O antigo deixa de resolver na hora (resolver_loja_por_slug não o encontra). Voltar a um slug próprio bloqueado remove a linha de slugs_bloqueados daquela loja para aquele slug. Troca para o mesmo slug atual: erro 'slug_igual'.
- loja_do_usuario(p_user_id text) returns table(id uuid, slug text, nome text, plano text, whatsapp text): a loja do dono.
Funções em TS exportadas por @provotica/db (packages/db/src/lojas.ts): slugStatus, criarLoja, trocarSlug, lojaDoUsuario, todas usando getSqlApp() e traduzindo os erros P0001 para uma classe ErroLoja com .codigo.
Auth: Better Auth usa getSqlOwner()/DATABASE_URL (pool próprio). Sessão no servidor.

## Contrato do app (apps/web)
- apps/web/lib/auth.ts exporta `auth` (Better Auth). apps/web/lib/sessao.ts exporta `obterSessao()` (retorna {usuario:{id,email,name}} ou null, lendo os headers) e `exigirSessao()` (redireciona para /entrar).
- Rota de API do Better Auth: apps/web/app/api/auth/[...all]/route.ts.
- Rotas no host app: /cadastro, /entrar, /painel (protegido), /painel/endereco (troca de endereço). Rotas JSON: GET /api/slug?valor=xxx (verificação na hora, devolve {status:'livre'|'ocupado'|'bloqueado'|'invalido'|'reservado'|'ofensivo', mensagem}); POST /api/cadastro; POST /api/endereco (exige sessão).
- Validação de slug no servidor: validarSlug de @provotica/shared (formato, reservadas, ofensivas) ANTES de chamar o banco.
- Visual: usar os tokens de @provotica/themes (css já importado no layout), formulários limpos, mobile primeiro, mensagens em português do Brasil, erros visíveis (não silenciosos).
- Middleware: o host app.localhost vai para o grupo (painel) em /; painel.localhost redireciona para app.localhost. Manter os testes de middleware passando e atualizar.

## Palavras ofensivas
@provotica/shared expõe PALAVRAS_OFENSIVAS (lista ampla em português do Brasil, incluindo variações com números/leet comuns como 0 por o, 1 por i, 3 por e, 4 por a) e validarSlug deve bloquear slug que CONTENHA uma delas, devolvendo motivo 'ofensivo'. Palavras reservadas do sistema continuam em PALAVRAS_RESERVADAS (motivo 'reservado').

## Testes
Cada agente testa a própria parte. O teste final de ponta a ponta fica com o agente Lupa2 (docs/tarefas-f1/Lupa2.md).
