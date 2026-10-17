# Relatório de Conclusão: Lupa3 (Testes E2E Adversariais da Fase 2)

## O que foi feito

Foi implementada a suíte completa de testes de ponta a ponta adversariais para a Fase 2 em [`apps/web/test/fase2.e2e.test.ts`](file:///Users/robsoncoffy/Library/Mobile%20Documents/com~apple~CloudDocs/Provótica/provotica/apps/web/test/fase2.e2e.test.ts), utilizando Vitest, banco de dados real e requisições HTTP reais contra a aplicação Next.js (com cabeçalhos `Host: app.localhost:3000` e autenticação com cookies de sessão do Neon Auth `__Secure-neon-auth.session_token`).

A suíte cobre com rigor todos os requisitos de (a) a (i):

1. **(a) Criação de produtos completa e sem GLB**:
   - Criação de produto com foto de frente, foto de lado, modelo 3D GLB e fotos extras, validando retorno 201 e URLs públicas calculadas.
   - Criação de produto sem GLB, validando retorno 201 com `urlGlb` nula e fotos presentes.

2. **(b) Edição e remoção de produtos com ciclo de vida no armazenamento**:
   - Atualização via `PATCH /api/produtos/[id]` substituindo foto de frente: comprovação de que o arquivo antigo foi removido do armazenamento (`GET /api/arquivos/<chaveAntiga>` retorna 404 e arquivo no disco é nulo) e o novo permanece ativo.
   - Remoção via `DELETE /api/produtos/[id]`: remoção limpa, produto passa a retornar 404 e todos os arquivos vinculados (frente, lado, extras) são expurgados do storage.

3. **(c) Validação estrita de campos obrigatórios**:
   - Rejeição com status 422 ao omitir foto de frente, foto de lado, marca ou nome do modelo, com indicação do campo correspondente no objeto de erros.

4. **(d) Limite de armações nos 4 planos via HTTP**:
   - **Plano Essencial**: limite de 20 armações; produtos inseridos até 19 via SQL do dono; produto 20 via HTTP passa com 201; produto 21 retorna 409 com `{ codigo: 'limite_do_plano', mensagem: 'Limite do plano atingido' }`.
   - **Plano Profissional**: limite de 60 armações; produto 60 passa com 201; produto 61 retorna 409 com mensagem exata.
   - **Plano Rede**: limite de 150 armações; produto 150 passa com 201; produto 151 retorna 409 com mensagem exata.
   - **Plano Ilimitado**: ultrapassa o limite de 150 (inseridos 150 via SQL, produto 151 criado via HTTP retorna 201 com sucesso).

5. **(e) Upload de GLB e validação de tamanho**:
   - GLB com 25 MB + 1 byte recusado imediatamente em `POST /api/upload/solicitar` com status 422.
   - GLB com exatamente 25 MB aceito com status 200.
   - Upload local com divergência entre os bytes enviados no `PUT /api/upload/local` e o tamanho assinado no token recusado com erro (HTTP >= 400).

6. **(f) Tipos inválidos e validação por magic bytes**:
   - Mimes/extensões não permitidas (GIF, SVG, PDF, executáveis) recusadas em `POST /api/upload/solicitar` com 422.
   - Arquivo `.jpg` contendo texto em vez de assinatura JPEG recusado ao salvar produto com 422 indicando inconsistência no formato.
   - Arquivo PNG enviado como GLB recusado ao salvar produto com 422 por divergência da assinatura `glTF`.

7. **(g) Isolamento estrito entre lojas e controle de sessão**:
   - Lojas A e B com sessões distintas autenticadas no Neon Auth.
   - Loja A não lê produto de B (`GET /api/produtos/[id]` retorna 404).
   - Loja A não altera produto de B (`PATCH /api/produtos/[id]` retorna 404) e integridade de B é mantida.
   - Loja A não remove produto de B (`DELETE /api/produtos/[id]` retorna 404).
   - Loja A não consegue associar arquivos da Loja B aos seus produtos (rejeição com 422 ao tentar usar chave da outra loja).
   - Loja A não consegue forjar upload para o prefixo da Loja B: parâmetros como `chave`, `lojaId` ou `loja_id` passados no corpo são ignorados e a chave gerada sempre usa a loja da sessão ativa.
   - Path traversal bloqueado: requisições a `/api/arquivos` contendo sequências `..` retornam 400 e não saem da pasta.
   - Sem sessão ativa, todas as rotas de produtos, uploads e configurações retornam 401.

8. **(h) Configurações da loja e persistência isolada**:
   - Salvar (`PUT /api/configuracoes`) e recarregar (`GET /api/configuracoes`) mantém configurações distintas e isoladas entre a Loja A e Loja B.
   - Rejeição com 422 para cor fora do padrão `#RRGGBB`, layout inexistente e mensagem com mais de 500 caracteres (testado com 501 caracteres).
   - Rejeição de logo em formato SVG com 422.

9. **(i) Mensagem "Quero este"**:
   - `montarMensagemQueroEste` testada garantindo presença compulsória do modelo e link, com template padrão, template customizado com substituição e template sem placeholders (anexando no rodapé).

10. **Limpeza e Teardown**:
    - Todos os usuários gerados em `neon_auth`, lojas, produtos, fotos, configurações e registros em `slugs_bloqueados`, além de arquivos gerados em disco, são limpos automaticamente no `afterAll`.

---

## Como rodar os testes

No diretório `apps/web`:
```bash
npx vitest run test/fase2.e2e.test.ts
```

Ou a partir da raiz do monorepo:
```bash
npm test -w apps/web -- test/fase2.e2e.test.ts
```

---

## Resultado da Execução

```
 ✓ test/fase2.e2e.test.ts (31 tests) 112697ms
   ✓ Fase 2: Testes E2E Adversariais (Lupa3) (31)
     ✓ Setup: cadastra Loja A e Loja B via /api/cadastro obtendo sessoes reais
     ✓ (a) Criar produto completo (com GLB e fotos extras) e sem GLB (2)
       ✓ Cria produto completo com fotos, GLB e fotos extras
       ✓ Cria produto sem GLB
     ✓ (b) Editar e remover produto; o objeto antigo some do armazenamento (2)
       ✓ Ao editar com PATCH trocando a foto de frente, a imagem anterior some do armazenamento
       ✓ Ao remover com DELETE, produto da 404 e os objetos somem do armazenamento
     ✓ (c) Campos obrigatórios (4)
       ✓ Sem foto de frente da 422 com o campo em erros
       ✓ Sem foto de lado da 422 com o campo em erros
       ✓ Sem marca da 422 com o campo em erros
       ✓ Sem nome do modelo da 422 com o campo em erros
     ✓ (d) Limite do plano nos 4 planos pelo caminho HTTP (4)
       ✓ Plano essencial: limite de 20 armacoes respeitado via HTTP (ultimo passa, proximo da 409)
       ✓ Plano profissional: limite de 60 armacoes respeitado via HTTP (ultimo passa, proximo da 409)
       ✓ Plano rede: limite de 150 armacoes respeitado via HTTP (ultimo passa, proximo da 409)
       ✓ Plano ilimitado: passa do 150 sem restricao
     ✓ (e) Upload de GLB e validacao de tamanho no upload local (3)
       ✓ GLB com 25 MB + 1 byte e recusado ja em /api/upload/solicitar (422)
       ✓ GLB de exatamente 25 MB e aceito em /api/upload/solicitar (200)
       ✓ Upload local com bytes diferentes do tamanho declarado e recusado
     ✓ (f) Tipos inválidos e deteccao por assinatura magic bytes (3)
       ✓ Tipos inválidos: GIF, SVG, PDF, .exe declarados sao recusados em /api/upload/solicitar (422)
       ✓ Arquivo .jpg com conteudo de texto e recusado ao salvar produto (422)
       ✓ PNG enviado como GLB e recusado ao salvar produto (422)
     ✓ (g) Isolamento estrito entre lojas e controle de sessao (8)
       ✓ Setup Loja B: cria produto na Loja B para testes de invasao
       ✓ Loja A nao le produto de Loja B (GET /api/produtos/[id] da 404)
       ✓ Loja A nao altera produto de Loja B (PATCH /api/produtos/[id] da 404)
       ✓ Loja A nao remove produto de Loja B (DELETE /api/produtos/[id] da 404)
       ✓ Loja A nao consegue usar chave de arquivo da Loja B ao criar produto (422)
       ✓ Loja A nao consegue pedir upload para prefixo da Loja B (chave e lojaId no corpo sao ignorados)
       ✓ GET /api/arquivos com caminho contendo ".." nao sai da pasta (400)
       ✓ Sem sessao todas as rotas protegidas retornam 401
     ✓ (h) Configuracoes da loja e isolamento (3)
       ✓ Salvar, recarregar e persistir por loja (lojas A e B independentes)
       ✓ Recusa cor invalida, layout inexistente e mensagem com 501 caracteres (422)
       ✓ Logo SVG e recusado ao salvar configuracoes (422)
     ✓ (i) montarMensagemQueroEste (1)
       ✓ Inclui sempre modelo e link no texto gerado

 Test Files  1 passed (1)
      Tests  31 passed (31)
```

---

## Pendências

Nenhuma pendência encontrada. Todos os 31 testes da suíte passaram com 100% de sucesso.
