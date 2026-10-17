# Tarefa Tinta3 concluida

## O que fez
1. Em `@provotica/billing`:
- Implementada a funcao limiteArmacoes(planoId) em packages/billing/src/planos.ts, que consulta PLANOS e retorna o limite de armacoes (essencial: 20, profissional: 60, rede: 150, ilimitado: null), lancando erro descritivo para planos desconhecidos.
- Exportada a funcao no index do pacote com extensao .js para compatibilidade NodeNext.
- Adicionados testes automatizados cobrindo todos os planos e rejeicao de plano desconhecido em packages/billing/test/planos.test.ts.

2. Em `@provotica/shared`:
- Criado packages/shared/src/urls.ts exportando a funcao urlCatalogo(slug, dominioBase) que gera URLs de desenvolvimento (http://<slug>.localhost:3000) ou producao (https://<slug>.<dominioBase> ou via NEXT_PUBLIC_DOMINIO_BASE), limpando protocolos e pontos redundantes.
- Criado packages/shared/src/mensagem.ts com a constante MENSAGEM_PADRAO_QUERO_ESTE ("Olá! Tenho interesse neste modelo.") e a funcao pura montarMensagemQueroEste(modelo, link, template), que substitui placeholders {modelo} (inclusive repetidos) e {link}, garantindo a presenca de ambos no texto final ao anexar em linhas separadas quando necessario.
- Criado packages/shared/src/arquivos.ts com as constantes LIMITE_FOTO_BYTES (5 MB), LIMITE_GLB_BYTES (25 MB), LIMITE_LOGO_BYTES (2 MB), MAX_FOTOS_EXTRAS (8) e o mapeamento FINALIDADES_UPLOAD (foto_frente, foto_lado, foto_extra, glb, logo) com mimes, extensoes, limiteBytes e tipoMagic. Implementada a funcao pura detectarTipoArquivo(bytes: Uint8Array) com inspecao de magic bytes reais para JPEG (FF D8 FF), PNG (89 50 4E 47), WEBP (RIFF....WEBP) e GLB (glTF), retornando null para lixo ou outros formatos (PDF, GIF, texto, binarios aleatorios).
- Criado packages/shared/src/produto.ts com as constantes TIPOS_PRODUTO (rotulos em portugues), PUBLICOS (masculino, feminino, unissex), LAYOUTS (classico, moderno, minimalista) e funcoes:
  - parseReais: converte strings em reais ('1.234,56' => 123456, '99' => 9900, '0,5' => 50, 'abc' => null, '' => null) para centavos inteiros.
  - formatarReais: formata centavos inteiros para o formato monetario pt-BR, com opcao de incluir o prefixo R$.
  - validarProduto: validacao completa e normalizacao de dados de produtos para a borda TS em camelCase, verificando presenca obrigatoria de marca, nome, fotoFrenteChave e fotoLadoChave; tipo e publico validos; desconto entre 0 e 100 inteiros (-1 e 101 recusados); preco opcional em centavos positivos; medidas de frente, haste e ponte entre 0 e 300 mm; limites de caracteres de textos; e limite maximo de 8 fotos extras.
  - validarConfiguracoes: validacao de configuracoes de loja (corPrincipal no formato #RRGGBB, layout em LAYOUTS, mensagemQueroEste com ate 500 caracteres, limites de texto de frete e proibicao de arquivos SVG para logoChave).
- Atualizado packages/shared/src/index.ts exportando todos os tipos, constantes e funcoes de urls, mensagem, arquivos e produto.
- Criada suite completa de testes vitest em packages/shared/test:
  - test/produto.test.ts (18 testes)
  - test/arquivos.test.ts (3 testes)
  - test/mensagem.test.ts (7 testes)
  - test/urls.test.ts (4 testes)
  - test/slug.test.ts (23 testes mantidos e passando)

## Como rodar os testes
1. Testes do pacote shared:
npm run test -w @provotica/shared

2. Testes do pacote billing:
npm run test -w @provotica/billing

3. Validacao de tipos TypeScript:
npx tsc --noEmit -p packages/shared/tsconfig.json
npx tsc --noEmit -p packages/billing/tsconfig.json

## O que ficou pendente
Nenhuma pendencia no escopo de @provotica/shared e @provotica/billing. Todos os contratos estao implementados, tipados e com 100% dos testes passando.
