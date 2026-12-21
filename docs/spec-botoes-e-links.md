# Spec: botões e links sem destino

Origem: auditoria de botões e links de 20/12/2026 (Graphify, 36 páginas públicas, 679 links, 43 botões). Catálogo completo em `graphify-out/navegacao/catalogo.html`.

## Objetivo

Todo botão e link do site leva a um destino que funciona. São 7 correções. O botão "Comprar" do provador incorporado fica de fora, como explicado no fim.

## Correções

### 1. Formulário de contato envia de verdade (prioridade alta)

- **Hoje:** o botão "Enviar mensagem" aparece desabilitado e `POST /api/contato` responde 503.
- **Causa:** faltam três variáveis em produção na Vercel. `configuracaoContato()` (`apps/web/lib/contato.ts`) retorna `null` sem elas.
- **Fazer:** configurar `RESEND_API_KEY`, `EMAIL_FROM` (remetente de um domínio verificado no Resend) e `CONTATO_EMAIL_DESTINO` (um único e-mail da Provótica) em produção e fazer um novo deploy. Não precisa mudar código.
- **Pronto quando:** uma mensagem enviada em produção chega ao e-mail de destino, e o botão aparece habilitado.

### 2. "Falar com vendas" (13 ocorrências)

- Os links já apontam para `/contato`. A correção 1 resolve este item.
- **Pronto quando:** as 13 ocorrências abrem o formulário habilitado.

### 3–5. Depois do login, a pessoa volta para onde clicou

- **Regra única:** um link que exige login manda para `/entrar?proximo=<caminho original>`. Depois do login, a pessoa cai nesse caminho.
- **Já existe:** o formulário de login lê `proximo` e o repassa ao login social (`apps/web/app/(painel)/entrar/formulario-entrar.tsx`).
- **Fazer:**
  - **Criar chave** (9 ocorrências na documentação): o link passa `proximo` com a página de chaves do console.
  - **Abrir o sandbox** (Empresas e Preços): passa `proximo` com a página do sandbox, não o início do console.
  - **Fila de produção** (operação interna): passa `proximo` com o caminho da fila.
  - O redirecionamento do servidor para `/entrar` (middleware ou layout protegido) também anexa `proximo` com o caminho pedido.
  - **Segurança:** só aceitar `proximo` como caminho interno que começa com `/` e não com `//`. Em qualquer outro caso, ir para o início do painel. Isso evita redirecionamento aberto.
- **Pronto quando:** abrir cada um dos três destinos sem sessão, fazer login com e-mail e com Google e cair no destino original. Um teste cobre a validação de `proximo`.

### 6. "Quero este" da loja demonstrativa usa o WhatsApp real

- **Hoje:** os 3 links de `otica-demo` usam um número fictício.
- **Fazer:** na loja demo, o botão (`apps/web/app/(loja)/loja-site/[slug]/p/[id]/botao-quero-este.tsx`) usa o número real de vendas, de `NEXT_PUBLIC_WHATSAPP_VENDAS` (já usado em `apps/web/app/(marketing)/_site/links.ts`). Se o número informado for outro, trocar o WhatsApp cadastrado na loja `otica-demo`.
- **Pronto quando:** os 3 links abrem `wa.me/<número real>`.

### 7. Pontos do gráfico de Indicadores

- **Hoje:** os pontos parecem clicáveis, mas não respondem a clique nem a teclado.
- **Fazer:** em `apps/web/app/(painel)/painel/indicadores/grafico.tsx`, clicar num ponto ou apertar Enter/Espaço com ele em foco mostra os números do dia, como o detalhe que aparece ao passar o mouse. Os pontos entram na ordem do Tab, as setas passam de um dia para outro, Esc fecha o detalhe, e o leitor de tela anuncia a data e os valores.
- **Pronto quando:** dá para ver o detalhe de qualquer dia só com o teclado, e um teste de componente cobre clique e Enter.

## Fora do escopo

- **"Comprar" no provador incorporado:** depende da integração com a loja de cada cliente. Vira um plano próprio.

## Dados pendentes

- E-mail de destino do contato (`CONTATO_EMAIL_DESTINO`).
- Número de WhatsApp com DDD, se for diferente do `NEXT_PUBLIC_WHATSAPP_VENDAS` atual.

## Nota para quem for executar

Documentação, console e fila de produção estão na versão publicada (`../.wt-provotica/release`), não nesta branch. Faça as correções 3–5 a partir dela. Antes do PR, rode `npm run typecheck` e `npm test`.
