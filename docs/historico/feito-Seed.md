# Conclusão da tarefa Seed: Loja de Demonstração

## O que foi feito

1. Criado o script `tools/seed-demo.mjs`:
   - Desenvolvido em Node 22 com ESM e uso nativo de `fetch`.
   - Implementa fluxo real através da API do servidor de desenvolvimento (`http://localhost:3000`), enviando cabeçalhos `Host: app.localhost:3000` e `Origin: http://app.localhost:3000`.
   - Cadastro e autenticação via Neon Auth (`/api/cadastro` e `/api/auth/sign-in/email`), gerenciando manualmente os cookies de sessão (`neon-auth.session_token` e `__Secure-neon-auth.session_token`).
   - Idempotência completa: verifica se a loja ou produtos já existem antes de criar, reutilizando a sessão e não duplicando itens.
   - Atualização das configurações da loja via `PUT /api/configuracoes`: cor principal `#002BFD`, layout `classico`, `mostrarPreco: true`, `mostrarDesconto: true`, frete ativo com texto "Frete grátis" e região "Grande Porto Alegre", mensagem personalizada do botão "Quero este".
   - Upload de fotos e modelos 3D via fluxo real (`POST /api/upload/solicitar` e `PUT` binário).
   - Cadastro dos 3 produtos de demonstração:
     * Forma 01: marca Provótica Conceito, armação de grau, público unissex, valor R$ 489,90, desconto 15%, acetato preto com lente transparente, medidas 52/145/18, modelo 3D GLB real (2,2 MB) e foto extra.
     * Forma 02: marca Provótica Conceito, armação de grau, público feminino, valor R$ 559,00 sem desconto, acetato âmbar, medidas 51/140/17, fotos frente e lado.
     * Forma 03 Metal: marca Horizonte, solar, público masculino, sem valor (exibindo "Consulte no WhatsApp"), metal prata, medidas 49/143/20, fotos frente e lado.

2. Criado o script `tools/seed-demo-limpar.mjs`:
   - Realiza a limpeza da loja demo.
   - Remove produtos pela API (`DELETE /api/produtos/[id]`) acionando a remoção de arquivos no armazenamento.
   - Realiza limpeza estrutural no banco de dados via conexão do dono (`getSqlOwner`), removendo registros em `lojas`, `configuracoes_loja`, `slugs_bloqueados` e usuário em `neon_auth`.

3. Verificações realizadas:
   - Execução do seed por duas vezes consecutivas para validar idempotência.
   - Validação da listagem via `GET /api/produtos` e detalhes via `GET /api/produtos/[id]`.
   - Validação de status HTTP 200 e tipo MIME correto para todas as imagens públicas e arquivo GLB 3D.
   - Validação da renderização pública do catálogo no endereço `http://otica-demo.localhost:3000`.
   - A loja demo permanece criada no ambiente conforme solicitado.

## Acesso e URLs da Demonstração

- Catálogo público: [http://otica-demo.localhost:3000](http://otica-demo.localhost:3000)
- Painel administrativo: [http://app.localhost:3000/painel](http://app.localhost:3000/painel)
- E-mail: `demo-otica@example.com`
- Senha: `demo12345`
- Slug: `otica-demo`

## Como executar os scripts

Para executar o seed novamente:
```bash
node tools/seed-demo.mjs
```

Para limpar os dados da loja de demonstração quando desejado:
```bash
node tools/seed-demo-limpar.mjs
```
