# Relatorio de conclusao da tarefa Cabine

## O que foi feito

1. Integracao da pagina de produto (`apps/web/app/(loja)/loja-site/[slug]/p/[id]/page.tsx` e `ver-em-voce.tsx`):
   - Consulta ao catalogo da loja via `carregarCatalogo` para extracao de todas as armacoes que possuem modelo 3D cadastrado (`glbChave`), incluindo id, marca, nome, glbUrl e fotoUrl.
   - Verificacao estrita de suporte 3D no produto atual (`temGlb = Boolean(produto.glbChave && urlGlb)`).
   - Renderizacao do botao "Ver em voce" (componente cliente `ver-em-voce.tsx` com classe `.prod-ver-em-voce`) exclusivamente quando o produto possui GLB. Produtos sem GLB nao exibem o botao nem apresentam rota alternativa.
   - Ao clicar no botao, abre o provador em tela cheia (`ProvadorTelaCheia`), carregando os estilos de `provador.css` e importando `@provotica/tryon` de forma dinamica.

2. Interface do provador em tela cheia (`apps/web/app/(loja)/loja-site/provador/provador-tela-cheia.tsx` e `provador.css`):
   - Acessibilidade e navegacao: overlay com `role="dialog"`, `aria-modal="true"`, foco confinado no dialogo, fechamento via tecla Escape ou botao de fechar, e retorno de foco para o botao que disparou a abertura.
   - Bloqueio de rolagem do fundo (`document.body.style.overflow = 'hidden'`) enquanto o provador estiver aberto.
   - Importacao dinamica de `@provotica/tryon` apenas no momento em que o usuario abre o provador, destruindo a instancia e liberando memoria e cameras ao fechar.
   - Injecao de dependencias explicitas (`criarDetector`, `criarRenderizador`, `abrirCamera`, `pararCamera`) para resolucao direta e confiavel dos modulos no cliente Next.js.
   - Telas de estado: carregamento com indicador visual e texto "Preparando o provador..."; tela de erro com a mensagem amigavel exata de `ErroProvador`, botao "Tentar novamente" e botao de atalho "Provar com uma foto" para falhas de camera.
   - Controles flutuantes sobre o video com acabamento em vidro translucido (efeito glassmorphism com `backdrop-filter: blur`), alvos de toque com dimensoes minimas de 44 px e respeito as areas seguras (`safe-area-inset`).
   - Controle de escala: indicador "Tamanho 115%" com botoes de decremento (−) e incremento (+) em passos de 5%, alem do botao "Restaurar" para retornar ao valor inicial.
   - Medicao de DP (Distancia Interpupilar): botao "Medir DP" opcional que dispara a contagem regressiva de 3 segundos na tela e apresenta o resultado "DP estimada: N mm. É uma estimativa visual.".
   - Carrossel horizontal de troca de armacao com miniaturas das armacoes com GLB disponiveis na loja.
   - Modo camera com botoes "Tirar foto" e "Enviar foto" (input de arquivo com suporte a JPEG, PNG e WEBP).
   - Modo foto com botoes "Baixar" (download via tag link com `download` e revogacao de ObjectURL) e "Compartilhar" (via Web Share API `navigator.share` com fallback para download), alem de "Voltar para câmera".
   - Aviso regulatorio obrigatorio e fixo no rodape: "Simulação visual. O ajuste final e a lente com grau são feitos na loja.".
   - Modo de diagnostico ativado automaticamente quando o parametro `?diag=1` esta presente na URL, exibindo telemetria de FPS, inferencia, latencia e backend.
   - Suporte a acessibilidade de movimento com `@media (prefers-reduced-motion: reduce)`.

3. Roteamento por Host e Middleware de Desenvolvimento (`apps/web/lib/host.ts` e `apps/web/next.config.ts`):
   - Adicionada a variavel de ambiente `DEV_FORCAR_LOJA=<slug>` em `apps/web/lib/host.ts`, ativa exclusivamente quando `process.env.NODE_ENV !== 'production'` e o host nao for reconhecido, direcionando o trafego para a loja configurada.
   - Configuracao de `allowedDevOrigins` em `apps/web/next.config.ts` com as origens de tuneis de teste: `['*.trycloudflare.com', '*.ngrok-free.app', '*.loca.lt']`.
   - Testes unitarios cobrindo o comportamento de `DEV_FORCAR_LOJA` em desenvolvimento e sua desativacao estrita em producao adicionados em `apps/web/test/middleware.test.ts`.

4. Guia de testes no iPhone (`docs/TESTAR-NO-IPHONE.md`):
   - Criado guia completo para pessoas nao programadoras explicando a configuracao de tunel com `cloudflared` ou alternativa com `DEV_FORCAR_LOJA`.
   - Comandos organizados em blocos de codigo prontos para copiar e colar.
   - Explicacao clara sobre o requisito de conexao HTTPS para liberacao da camera no navegador do iOS.
   - Roteiro de testes com checklist de 10 itens abordando permissao, acompanhamento 3D, estabilidade, controles de tamanho, medicao de DP, troca de armacao, captura, download, compartilhamento e tratamento de erros.
   - Formato padronizado para anotacao e reporte de resultados.

5. Teste visual automatizado com Google Chrome real:
   - Desenvolvido script de verificacao automatizada `scripts/teste-cabine-visual.mjs` utilizando `puppeteer-core` apontando para o binario do Google Chrome instalado no sistema, com flags de simulacao de midia (`--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`, `--use-gl=angle`, `--use-angle=swiftshader`).
   - Validacao de que o produto Forma 02 (sem GLB) nao exibe o botao "Ver em voce" no catalogo `http://otica-demo.localhost:3000`.
   - Validacao de que o produto Forma 01 (com GLB) exibe o botao "Ver em voce".
   - Validacao do fluxo de abertura do provador, bloqueio de scroll, controles de tamanho (+ / − / Restaurar), overlay de diagnostico com `?diag=1` e fechamento com a tecla Escape.
   - Capturas de tela geradas e inspecionadas na pasta `docs/screenshots-cabine/`:
     - `00-produto-forma02-sem-glb.png`: comprovacao da ausencia do botao no produto sem GLB.
     - `01-pagina-produto-390px-claro.png`: exibicao do botao "Ver em voce" no produto com GLB em tela de 390 px.
     - `02-provador-390px-claro.png`: provador aberto em tela cheia com controles em 390 px e tema claro.
     - `03-provador-390px-escuro.png`: provador em 390 px e tema escuro.
     - `04-provador-1280px-claro.png`: provador em resolucao desktop de 1280 px com video centralizado.
     - `05-provador-1280px-escuro-diag.png`: provador em 1280 px com overlay de diagnostico ativo via `?diag=1`.

## Como rodar os testes

1. Para executar os testes unitarios do middleware e da variavel `DEV_FORCAR_LOJA`:
```bash
npx vitest run apps/web/test/middleware.test.ts
```

2. Para executar os testes unitarios do pacote `@provotica/tryon`:
```bash
npm test --workspace=@provotica/tryon
```

3. Para executar a verificacao visual automatizada com Google Chrome real e captura de telas:
```bash
node scripts/teste-cabine-visual.mjs
```

## O que ficou pendente

Nenhuma pendencia na area de responsabilidade do agente Cabine. Todas as especificacoes de interface, integracao no catalogo publico, acessibilidade, suporte a tuneis de desenvolvimento e verificacoes visuais foram cumpridas com sucesso.
