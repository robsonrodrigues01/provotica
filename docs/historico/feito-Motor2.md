# Relatorio de conclusao da tarefa Motor2

## O que foi feito
1. Tipos e contratos:
   - Criado e consolidado `packages/tryon/src/tipos.ts` com todos os tipos exigidos: ResultadoFace, PoseCabeca, Armacao, ModoProvador, CodigoErro, ErroProvador, Ponto2D, AncorasRosto, DiagnosticoSnapshot, EstadoProvador, RenderizadorOculos, DetectorFace, DependenciasProvador, OpcoesProvador e Provador.
   - Criado `packages/tryon/src/mensagens.ts` provisorio com os textos exatos do briefing f4 para todos os codigos de erro e o aviso de simulacao visual.
   - Exportados todos os tipos e modulos do motor em `packages/tryon/src/index.ts`.

2. Modulos puros do motor em `packages/tryon/src/motor/` (sem DOM e sem Three.js):
   - `pose.ts`: conversao bidirecional entre matriz 4x4 column-major e angulos de Euler (YXZ), quaternions normalizados com Hamilton product e montagem de PoseCabeca com ancoragem na ponte nasal (indice 168), recuperacao de yaw e descarte de rosto cortado.
   - `escala.ts`: calculo de escala inicial baseada na distancia entre os olhos e DP com correcao trigonometrica sob rotacao (yaw), conversoes px/mm e mm/px, calculo de escala proporcional ao contorno facial e aplicacao do fator de tamanho.
   - `filtros.ts`: implementacao pura do filtro One Euro para escalares, filtro de rotacao esferica com quaternions mantendo continuidade de sinal e interpolacao esferica (SLERP) adaptativa, e FiltroPose com 3 filtros independentes (posicao, rotacao e escala). Zero previsao de movimento e zero extrapolacao.
   - `ancoras.ts`: extracao de centros oculares (indices 33/133 e 362/263), ponte nasal (168) e contorno facial (234/454), inversao adequada de mapeamento sob selfie espelhada, deteccao de corte de borda e selecao do maior rosto.
   - `tamanho.ts`: controle de tamanho inicial em 115%, passo de 5%, limites com clamp entre 70% e 160%, funcao de restaurar para 115% e classe utilitaria com estado ControladorTamanho.
   - `dp.ts`: avaliacao de qualidade de captura (enquadramento, postura frontal, olhos abertos e iluminacao), sessao de calibracao de 3000 ms com calculo da mediana da DP a partir do diametro da iris (referencia 11,7 mm), descarte de amostras com movimento e retorno com nivel de confianca.
   - `apresentacao.ts`: PosePresenter com retencao da pose mais recente por ate 180 ms, descarte de poses com idade superior a 180 ms e zero extrapolacao.
   - `tracking.ts`: FrameGate para processamento estrito de um quadro por vez e descarte de quadros com mesmo tempo de video, CameraFramePump sem fila e TrackingMetrics com janela deslizante de 5000 ms.
   - `index.ts`: ponto de entrada reexportando todos os modulos com suporte a resolucao NodeNext.

3. Suite completa de testes vitest em `packages/tryon/test/motor/`:
   - `pose.test.ts`: matriz identidade, rotacoes de 90 graus nos eixos X, Y e Z, ida e volta euler/matriz e euler/quaternion, recuperacao de yaw conhecido e montagem de PoseCabeca.
   - `escala.test.ts`: calculo de escala inicial, compensacao de yaw, conversoes px/mm, escala proporcional ao rosto e aplicacao de 115%.
   - `filtros.test.ts`: convergencia de entrada constante sem overshoot, reducao de desvio padrao de ruido superior a 50%, seguimento de salto de rotacao sem atraso, preservacao de sinal em inversao de hemisferio do quaternion, total independencia entre os 3 filtros, verificacao de nenhuma previsao em rampa linear e reset.
   - `tamanho.test.ts`: valores padrao, variacao em passos de 5%, clamp nos limites de 70% a 160% e restauracao para 115%.
   - `dp.test.ts`: estimativa de DP sintetica, conclusao da sessao de 3000 ms com precisao dentro de 1 mm, descarte de amostras ruins e confianca baixa para poucas amostras.
   - `apresentacao.test.ts`: retencao de pose recente, descarte estrito de poses com idade maior que 180 ms e ausencia de extrapolacao.
   - `tracking.test.ts`: controle de fluxo com FrameGate, CameraFramePump e metricas de tracking.
   - `ancoras.test.ts`: extracao de ancoras em pixels, comportamento sob espelhamento, deteccao de corte e selecao do maior rosto.

## Como rodar os testes
Na raiz do monorepo:
```bash
npm run test -w @provotica/tryon -- test/motor/
```
Ou para rodar todos os testes do pacote:
```bash
npm run test -w @provotica/tryon
```

## O que ficou pendente
Nenhuma pendencia na area de responsabilidade do agente Motor2. Todos os requisitos, regras inegociaveis e testes de `packages/tryon/src/motor/` e `packages/tryon/src/tipos.ts` foram entregues e validados com 100% de sucesso.
