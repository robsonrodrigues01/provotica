# Feito Balcao2 (Telas do Painel e Gestão de Produtos)

## O que fez

1. **Painel do Lojista (`apps/web/app/(painel)/painel/page.tsx`)**:
   - Integrado com a sessão Neon Auth (`obterSessao()`) e busca de dados da loja com `lojaDoUsuario(userId)`.
   - Lê contagem total de armações via `contarProdutos(loja.id)` e limite do plano via `limiteArmacoes(loja.plano)` de `@provotica/billing`.
   - Card de informações da loja mantido com Nome da Ótica, Endereço do Catálogo com link e opção de troca, e Plano Atual.
   - Ajustado cabeçalho removendo o botão 'Sair' e título redundantes com o `PainelLayout` (que já provê cabeçalho com nome, botão Copiar URL e Sair).
   - Integração com o componente cliente `ProdutosLista` passando a lista formatada com miniaturas públicas e contagem inicial sincronizada.

2. **Lista de Produtos (`apps/web/app/(painel)/painel/produtos-lista.tsx`)**:
   - Exibição da contagem amigável: formato "X de Y armações" para planos limitados ou "X armações" para plano ilimitado.
   - Botão "Adicionar óculos" (link para `/painel/produtos/novo`) que trava e exibe aviso "Limite do plano atingido" quando a loja atinge o teto do plano.
   - Estado vazio amigável quando a loja ainda não possui produtos cadastrados.
   - Cards de produtos exibindo:
     - Miniatura quadrada da foto de frente gerada pela URL pública do armazenamento.
     - Marca em destaque (uppercase, peso 700).
     - Nome do modelo.
     - Selo "3D" (`badge-3d`) para armações com modelo GLB vinculado.
     - Preço formatado em Reais (`formatarReais(precoCentavos, true)`).
     - Botão "Editar" apontando para `/painel/produtos/[id]/editar`.
     - Botão "Remover" que solicita confirmação (`window.confirm`), executa chamada HTTP `DELETE /api/produtos/[id]`, atualiza o estado local e rebaixa a contagem imediatamente.

3. **Página de Novo Produto (`apps/web/app/(painel)/painel/produtos/novo/page.tsx`)**:
   - Verificação no servidor com `contarProdutos` e `limiteArmacoes`.
   - Se o limite já foi atingido, exibe tela informativa com aviso "Limite do plano atingido" e impede cadastro excedente.
   - Caso dentro do limite, renderiza o formulário `ProdutoForm` no modo criar.

4. **Página de Edição de Produto (`apps/web/app/(painel)/painel/produtos/[id]/editar/page.tsx`)**:
   - Trata `params` assíncrono (Next.js 16).
   - Busca dados do produto no escopo da loja com `obterProduto(loja.id, id)`.
   - Retorna 404 caso o produto não pertença à loja da sessão.
   - Formata dados e imagens com URLs públicas via `formatarProdutoDetalhes(produto, armazenamento)` e injeta no `ProdutoForm` no modo editar.

5. **Formulário Unificado de Produto (`apps/web/app/(painel)/painel/produtos/produto-form.tsx`)**:
   - Suporte completo aos modos "criar" (POST `/api/produtos`) e "editar" (PATCH `/api/produtos/[id]`).
   - Upload de arquivos em 3 etapas aderente à especificação:
     1. Validação client-side de MIME e tamanho contra `FINALIDADES_UPLOAD` de `@provotica/shared`.
     2. Solicitação de autorização via POST `/api/upload/solicitar` com retorno de `{ chave, upload }`.
     3. Envio direto via PUT com streaming para a URL do driver (local ou S3).
   - Seções e campos:
     - Foto de frente (obrigatória) com dica "fundo branco".
     - Foto de lado (obrigatória) com dica "fundo branco".
     - Modelo 3D GLB (opcional, até 25 MB, com dica 'sem GLB o produto entra só com as fotos').
     - Fotos diversas (opcional, até 8 fotos extras com pré-visualização e botão de remoção individual).
     - Marca (obrigatória).
     - Nome do modelo (obrigatório).
     - Valor (R$, opcional, parseado com `parseReais`).
     - Desconto % (opcional, 0 a 100).
     - Tipo (select com opções de `TIPOS_PRODUTO`).
     - Público (select com opções de `PUBLICOS`).
     - Descrição (textarea).
     - Cor da armação, Cor da lente, Material.
     - Medidas em mm: Frente, Haste e Ponte (numéricos positivos até 300 mm).
   - Feedback de status por arquivo (enviando, ok, erro) e preview instantâneo.
   - Tratamento de erro 409 (exibindo "Limite do plano atingido") e erros 422 com mensagens mapeadas por campo.
   - Redirecionamento após salvar para `/painel`.

6. **Estilos e Design System (`apps/web/app/globals.css`)**:
   - Classes `.upload-dropzone` e `.badge-3d` integradas aos tokens de cores, foco e raio do projeto.
   - Campos e botões com altura mínima de 44px (touch target mobile-first).
   - Rótulos visíveis e contraste AA em mensagens de erro e alertas.

7. **Verificação Visual e Limpeza**:
   - Verificação com o Chrome real via `node tools/chrome-shot.mjs` cobrindo resoluções de 430px (mobile) e 1280px (desktop), nos temas claro e escuro.
   - Todos os dados de teste (usuários em `neon_auth`, lojas, produtos, e pastas em `.storage-local/lojas/`) e scripts temporários foram completamente limpos.

## Como rodar os testes

1. Para executar os testes de rotas da API de produtos:
   ```bash
   npx vitest run test/produtos-api.test.ts
   ```

2. Para verificar a compilação do Next.js / TypeScript:
   ```bash
   npx tsc --noEmit -p tsconfig.json
   ```

3. Para capturar telas no Chrome real com sessão autenticada:
   ```bash
   node tools/chrome-shot.mjs <email> <senha> /painel /tmp/painel.png 1280 light
   node tools/chrome-shot.mjs <email> <senha> /painel /tmp/painel-mobile.png 430 dark
   node tools/chrome-shot.mjs <email> <senha> /painel/produtos/novo /tmp/novo.png 1280 light
   ```

## O que ficou pendente

Nenhum item pendente para a tarefa Balcao2.
