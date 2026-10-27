# Feito por Coleta

## O que foi feito

1. Biblioteca de Seguranca e Validacao (`apps/web/lib/eventos-guarda.ts`):
   - Criada a funcao pura `ehRobo(userAgent, headers, metodo)` com deteccao de user agent vazio/indefinido, padroes de crawlers e ferramentas de automacao (`bot|crawler|spider|headless|lighthouse|preview|facebookexternalhit|slurp|curl|wget|python|node-fetch|axios`), metodo `HEAD` e cabecalhos com `prefetch` (`sec-purpose` e `purpose`).
   - Criada a funcao pura `validarCorpo(json)` com validacao estrita: rejeita qualquer campo extra (incluindo `loja_id`), valida os 8 tipos oficiais (`visita`, `produto_visto`, `prova_camera`, `prova_foto`, `quero_este`, `favorito`, `compartilhamento`, `busca_sem_resultado`), valida `produtoId` como UUID caso informado e valida as regras de anonimato do `termo` exclusivo para `busca_sem_resultado` (3 a 60 caracteres, minusculo, trim, sem `@` e sem sequencias de 6 ou mais digitos).
   - Criada a funcao `criarLimitador({ janelaMs, max })` com controle de taxa por janela deslizante em memoria e limpeza automatica de chaves expiradas.

2. Rota Publica de Coleta (`POST /api/eventos` em `apps/web/app/api/eventos/route.ts`):
   - Identificacao da loja exclusivamente a partir do host da requisicao (`resolverDestinoHost` de `apps/web/lib/host.ts`), rejeitando qualquer tentativa de envio de `loja_id` no corpo.
   - Verificacao de disponibilidade da loja e estado da assinatura (`acessoDaAssinatura`), retornando 404 caso a loja nao exista ou esteja fora do ar. Cache em memoria de curta duracao para consultas de host/assinatura, garantindo alta vazao sem sobrecarregar o banco de dados.
   - Retorno 204 silencioso para robos e crawlers sem contabilizar eventos.
   - Validacao de tamanho de corpo (maximo de 1 KB) e formato JSON estrito, retornando 400 em caso de dados invalidos ou campos extras.
   - Limitador de taxa em memoria por origem (60 req/min por IP extraido de `x-forwarded-for` apenas como chave de mapa, nunca gravado nem logado) e por loja (600 req/min por loja), retornando 429 em excesso.
   - Gravacao via `registrarEvento` de `@provotica/db` sem dados pessoais, sem IP e sem identificador de sessao. Falhas de banco sao tratadas de forma silenciosa retornando 204 com log generico no servidor para nao interromper o catalogo.

3. Rastreador Cliente (`apps/web/lib/rastreador.ts`):
   - Funcao `registrar(tipo, dados)` utilizando `navigator.sendBeacon` com payload `Blob application/json` e fallback resiliente para `fetch` com `keepalive: true`. Nunca lanca excecoes e nao bloqueia a experiencia do usuario.
   - Funcao `registrarUmaVezPorAba(chave, tipo, dados)` com controle via `sessionStorage` em bloco seguro para evitar contagens duplicadas na mesma sessao do navegador.

4. Instrumentacao de Eventos no Catalogo Publico:
   - `visita`: disparado na montagem da pagina inicial do catalogo (`apps/web/app/(loja)/loja-site/[slug]/catalogo-cliente.tsx`), registrado uma vez por aba.
   - `busca_sem_resultado`: campo de busca com debounce de 900 ms em `catalogo-cliente.tsx`, disparado apenas quando o termo tem 3 ou mais caracteres e a lista filtrada contem zero produtos, uma vez por termo por aba. Nenhum outro termo digitado e coletado.
   - `produto_visto`: disparado na visualizacao da pagina de produto (`apps/web/app/(loja)/loja-site/[slug]/p/[id]/botao-quero-este.tsx` e `galeria.tsx`), registrado uma vez por produto por aba.
   - `quero_este`: disparado no clique do botao Quero este em `botao-quero-este.tsx` antes de redirecionar para o WhatsApp, sem atrasar a navegacao.
   - `favorito`: disparado no componente `apps/web/app/(loja)/loja-site/components/botao-favorito.tsx` exclusivamente na acao de favoritar (quando nao esta ativo), nunca no desfavoritar.
   - `compartilhamento`: disparado no clique de compartilhamento em `apps/web/app/(loja)/loja-site/components/botao-compartilhar.tsx`.
   - `prova_camera` e `prova_foto`: integrados em `apps/web/app/(loja)/loja-site/provador/provador-tela-cheia.tsx` nos momentos de abertura/retomada com sucesso da camera e de processamento de fotos (captura e upload de arquivo), sem alterar a logica do provador virtual nem do pacote tryon.

5. Testes Automatizados Unitarios e de Integracao HTTP:
   - `apps/web/test/eventos-guarda.test.ts`: 14 testes unitarios cobrindo todas as funcoes puras de filtro de robos, validacao estrita de corpo e limitador em memoria.
   - `apps/web/test/eventos.http.test.ts`: 16 testes de integracao HTTP contra o servidor Next.js na porta de teste isolada (3210), validando respostas 204, 400, 404, 429, filtragem de robos, isolamento entre lojas e agregacao no banco.

## Arquivos criados e alterados

- Criados:
  - `apps/web/lib/eventos-guarda.ts`
  - `apps/web/lib/rastreador.ts`
  - `apps/web/app/api/eventos/route.ts`
  - `apps/web/test/eventos-guarda.test.ts`
  - `apps/web/test/eventos.http.test.ts`
  - `docs/feito-Coleta.md`
- Alterados:
  - `apps/web/app/(loja)/loja-site/[slug]/catalogo-cliente.tsx`
  - `apps/web/app/(loja)/loja-site/[slug]/p/[id]/botao-quero-este.tsx`
  - `apps/web/app/(loja)/loja-site/[slug]/p/[id]/galeria.tsx`
  - `apps/web/app/(loja)/loja-site/[slug]/p/[id]/page.tsx`
  - `apps/web/app/(loja)/loja-site/components/botao-favorito.tsx`
  - `apps/web/app/(loja)/loja-site/components/botao-compartilhar.tsx`
  - `apps/web/app/(loja)/loja-site/provador/provador-tela-cheia.tsx`
  - `docs/PEDIDOS.md`

## Como rodar os testes

1. Executar os testes unitarios das funcoes puras e testes HTTP da rota de eventos:
   ```bash
   cd apps/web && TEST_PORT=3210 NEXT_DIST_DIR=.next-test-c npx vitest run test/eventos-guarda.test.ts test/eventos.http.test.ts
   ```

2. Executar apenas os testes unitarios do guarda:
   ```bash
   cd apps/web && TEST_PORT=3210 NEXT_DIST_DIR=.next-test-c npx vitest run test/eventos-guarda.test.ts
   ```

3. Executar verificacao de tipos nos arquivos modificados:
   ```bash
   cd apps/web && npx tsc --noEmit
   ```

## Pendencias honestas

- Nenhuma pendencia funcional do lado da Coleta: rota, limitadores em memoria, rastreador e instrumentacao no cliente estao 100% implementados e cobertos por 30 testes aprovados.
- A integracao com o banco foi validada com sucesso no teste de integracao apos a criacao da tabela `eventos_dia` e da funcao `registrarEvento` pelo agente Dados.
