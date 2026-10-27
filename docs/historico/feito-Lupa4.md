# Lupa4: Testes Adversariais e de Regressao Visual do Catalogo Publico

## O que foi feito

Foi implementada a suite completa de testes adversariais para a Fase 3 (catalogo publico da otica), cobrindo tanto testes de contrato e seguranca HTTP quanto testes visuais e interativos em navegador movel real (Puppeteer + Google Chrome).

### 1. Testes HTTP Adversariais (`apps/web/test/catalogo.http.test.ts`)
Foram cobertos 12 cenarios de teste rigorosos:
1. **Isolamento entre lojas no catalogo publico**: `GET /` da Loja A lista exclusivamente os produtos da Loja A e nenhum da Loja B (e vice-versa).
2. **Isolamento de produto por ID (404 transversal)**: Acessar a pagina do produto na Loja A usando o ID de um produto da Loja B retorna HTTP 404.
3. **Slug inexistente**: Retorna HTTP 404 contendo a mensagem "Loja não encontrada".
4. **Troca de endereco via API `/api/endereco`**: Apos atualizar o slug, o slug antigo passa a responder 404 e o novo slug abre normalmente com HTTP 200.
5. **Loja sem produtos cadastrados**: Retorna HTTP 200 com a mensagem "Esta ótica ainda não publicou armações." e nao quebra o layout.
6. **Preco oculto (`mostrarPreco: false`)**: O HTML renderiza "Consulte no WhatsApp" e nao vaza preco numerico, nem centavos, nem valor formatado.
7. **Preco visivel com desconto**: O HTML renderiza tanto o preco final calculado com desconto quanto o preco original tachado.
8. **Banner de frete condicional**: Quando ativo, exibe o texto configurado e a regiao; quando inativo, a classe e o texto do banner sao omitidos do HTML.
9. **Botao "Quero este" com WhatsApp**: Valida texto exato "Quero este", link no formato `https://wa.me/55...` com numero exclusivamente numerico e mensagem contendo o nome da armacao e URL do produto.
10. **Privacidade e seguranca de dados**: O HTML publico nunca vaza o e-mail do dono da otica nem seu identificador de usuario (`dono_user_id` / `userId`).
11. **Atributo `data-layout` e fallback**: O layout salvo na configuracao e refletido em `data-layout` no HTML (ex.: `moderno`), e valores invalidos aplicam fallback para `classico`.
12. **Acesso publico sem sessao**: Nenhuma pagina publica exige cookies ou credenciais, nem injeta cookies de sessao nos visitantes.

### 2. Testes em Navegador Movel Real (`apps/web/test/catalogo.browser.test.ts`)
Utilizando Puppeteer e viewport movel de 390x844 (iPhone 12/13/14):
1. **Verificacao dos 3 layouts (`classico`, `moderno`, `minimalista`)**:
   - `document.documentElement.scrollWidth <= 390`.
   - Inspecao elemento a elemento de que nenhum no ultrapassa 390px (sem scroll horizontal indesejado).
2. **Busca instantanea**:
   - Digitar no campo de busca filtra os cards exibidos em tempo real.
   - Limpar o campo restaura a lista completa de produtos.
3. **Filtros por tipo e publico**:
   - Selecionar tipo filtra os cards corretamente.
   - Selecionar publico filtra os cards correspondentes.
4. **Favoritos via LocalStorage sem trafego de rede**:
   - Favoritar um card persiste o estado apos reload da pagina.
   - Monitoramento de rede confirma que nenhuma requisicao contendo "favorit" e enviada ao backend.
5. **Compartilhamento com fallback de clipboard**:
   - Em navegadores sem suporte a `navigator.share`, clica no botao de compartilhar, copia a URL para o clipboard e exibe o feedback visual "Link copiado".
6. **Pagina de produto com modelo 3D (GLB real)**:
   - Componente `<model-viewer>` carrega com sucesso o arquivo GLB em menos de 40 segundos (tempo real medido inferior a 3 segundos).
   - Inspecao de `scrollWidth <= 390` mantida com visualizador 3D.
   - Barra `.prod-quero` visivel e fixa na base da viewport (`position: fixed`, `bottom: 0px`) com botao "Quero este".
7. **Pagina de produto sem GLB**:
   - Exibe a galeria de imagens e nao renderiza nenhum elemento `<model-viewer>`.

### 3. Ajustes de Coexistencia e Resiliencia
- Adicionado cabecalho `Access-Control-Allow-Origin: *` em `apps/web/app/api/arquivos/[...chave]/route.ts` para permitir que o `<model-viewer>` faca fetch do GLB hospedado no storage publico entre subdominios locais.
- Adicionado fallback via `document.execCommand('copy')` em `BotaoCompartilhar` para cobrir navegadores ou contextos headless sem permissao de escrita na Clipboard API.
- Configurado `fileParallelism: false` em `apps/web/vitest.config.ts` para execucao sequencial das suites de integracao com servidor Next.js compilado sob demanda e retentativas graduais em caso de rate limit de cadastro (HTTP 429) no provedor de autenticacao.

---

## Como rodar os testes

A partir da raiz do monorepo:

```bash
cd apps/web
npx vitest run test/catalogo.http.test.ts test/catalogo.browser.test.ts
```

Ou individualmente:

```bash
cd apps/web
npx vitest run test/catalogo.http.test.ts
npx vitest run test/catalogo.browser.test.ts
```

> **Nota**: O `globalSetup` do Vitest gerencia automaticamente o ciclo de vida do servidor Next.js de teste na porta configurada, utilizando pasta isolada de build (`.next-test`) para nao interferir no servidor de desenvolvimento da porta 3000.

---

## Pendencias

Nenhuma. Todos os 19 testes (12 HTTP e 7 em navegador) passaram com 100% de sucesso.
