# Feito Balcao3 (Página do Produto no Catálogo Público)

## O que fez

1. **Dependência do Visualizador 3D**:
   - Instalado `@google/model-viewer` em `apps/web` (`npm install @google/model-viewer -w apps/web`), operando de forma self-hosted sem uso de CDN externo.
   - Criado `apps/web/app/(loja)/loja-site/[slug]/p/[id]/model-viewer.d.ts` com a tipagem completa do elemento `<model-viewer>` no ecossistema JSX/React.

2. **Componente Visualizador 3D (`apps/web/app/(loja)/loja-site/[slug]/p/[id]/visualizador-3d.tsx`)**:
   - Componente cliente (`'use client'`) com import dinâmico de `@google/model-viewer` em `useEffect`.
   - Renderização do web component `<model-viewer>` com atributos: `camera-controls`, `touch-action="pan-y"`, `auto-rotate`, `shadow-intensity="1"`, `interaction-prompt="auto"` e `alt` acessível.
   - Tratamento de scroll em dispositivos móveis preservando a rolagem vertical da página (`touch-action: pan-y`).
   - Indicador de carregamento acessível (`role="status"`, `aria-live="polite"`, texto "Carregando modelo 3D" e spinner animado com `@keyframes prod-spin`).
   - Mensagem de erro amigável (`role="alert"`) caso o arquivo GLB falhe ou seja corrompido.
   - Dica visual de interação: "Arraste para girar, role para ampliar".

3. **Componente Galeria (`apps/web/app/(loja)/loja-site/[slug]/p/[id]/galeria.tsx`)**:
   - Componente cliente (`'use client'`) estruturado com as classes contratuais `.prod-galeria`, `.prod-galeria-principal` e `.prod-galeria-miniaturas`.
   - Apresenta foto de frente, foto de lado e fotos adicionais.
   - Miniaturas clicáveis (`button.prod-miniatura`) com rótulo descritivo (`aria-label`) e destaque do item selecionado (`aria-current="true"`).
   - Suporte completo a navegação por teclado: teclas de seta esquerda (`ArrowLeft`) e seta direita (`ArrowRight`) alternam entre as fotos.

4. **Barra Fixa Inferior de Contato (`apps/web/app/(loja)/loja-site/[slug]/p/[id]/botao-quero-este.tsx`)**:
   - Elemento fixo no rodapé da viewport (`.prod-quero`) com botão de destaque (`a.prod-quero-botao`) e texto exato "Quero este".
   - Link formatado para `https://wa.me/<whatsapp>?text=<mensagem>` via `montarLinkWhatsApp`, usando o número da loja sanitizado apenas com dígitos.
   - Mensagem montada via `montarMensagemQueroEste` garantindo sempre o nome do modelo e o link da página do produto com o domínio correto (`urlProduto` / `urlCatalogo`).

5. **Página do Produto Server-Side (`apps/web/app/(loja)/loja-site/[slug]/p/[id]/page.tsx`)**:
   - Configurada com `export const dynamic = 'force-dynamic'`.
   - Suporte assíncrono para `params` (`Promise<{ slug: string; id: string }>`).
   - Consulta segura sob RLS via `obterProdutoPublicoPorSlug` de `@provotica/db` (retornando `notFound()` caso inexistente ou pertencente a outra ótica).
   - Conversão de chaves em URLs públicas via `criarArmazenamento().urlPublica`.
   - Lógica de apresentação de mídia: havendo GLB cadastrado, o visualizador 3D atua como mídia principal com a galeria de fotos logo abaixo; sem GLB, a galeria de fotos atua como mídia principal.
   - Informações do produto: marca (`.prod-marca`), nome (`h1.prod-nome`), preço formatado via `PrecoProduto` (com desconto riscado, final e selo percentual, ou "Consulte no WhatsApp" quando sem preço ou oculto).
   - Ações de produto: `BotaoFavorito` e `BotaoCompartilhar` integrados em `.prod-acoes`, com área de toque mínima de 44px e aviso "Link copiado" quando sem `navigator.share`.
   - Descrição do modelo (`.prod-descricao`).
   - Tabela de especificações técnicas (`dl.prod-specs` com `dt`/`dd`) renderizando apenas os campos preenchidos: cor da armação, cor da lente, material, tipo (com rótulo amigável), público (com rótulo amigável) e medidas em milímetros (frente, haste, ponte).
   - Link superior de retorno ao catálogo (`a.prod-voltar` apontando para `/`).
   - Função `generateMetadata`: gera título no formato `Marca Modelo | Ótica`, descrição curta e metadados Open Graph com `og:image` da foto frontal.

6. **Testes e Verificação Visual**:
   - Teste automatizado com conta criada via API (`/api/cadastro`) cadastrando produtos com GLB e sem GLB, validando no Chrome real headless com viewport móvel de 390px.
   - Teste visual e funcional direto contra a loja de demonstração oficial (`otica-demo`), cobrindo os 3 modelos reais: Forma 01 (com modelo 3D real de 2,2 MB e galeria), Forma 02 (com galeria) e Forma 03 Metal (com preço sob consulta).
   - Verificado que `model-viewer` dispara carregamento com sucesso, que `scrollWidth` permanece em 390px sem estouro horizontal e que a barra fixa "Quero este" permanece visível e clicável no rodapé.

## Como rodar os testes

1. Verificação de tipos TypeScript:
   ```bash
   npx tsc --noEmit -p apps/web/tsconfig.json
   ```

2. Testes de integração HTTP do catálogo:
   ```bash
   npx vitest run test/catalogo.http.test.ts -c apps/web/vitest.config.ts
   ```

3. Navegação no servidor de desenvolvimento (porta 3000):
   - Produto com GLB 3D da loja demo: `http://otica-demo.localhost:3000/p/23dd33ee-858f-489d-9ca5-65110f69fac9`
   - Produto sem GLB da loja demo: `http://otica-demo.localhost:3000/p/76cc535b-4f4e-4dfd-ad64-51adff4ee816`
   - Produto com preço sob consulta: `http://otica-demo.localhost:3000/p/c4275713-7959-43cf-8f6f-c96b678c1314`

## O que ficou pendente

Nenhum item pendente para a tarefa Balcao3.
