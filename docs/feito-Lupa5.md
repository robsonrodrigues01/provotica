# Lupa5: Testes Adversariais de Privacidade e Fluxo do Provador Virtual

## O que foi feito

Foi implementada, completada e executada com 100% de sucesso a suite completa de testes em navegador real com o Google Chrome para a Fase 4 (provador virtual com câmera, Three.js e detecção facial local), cobrindo testes estritos de privacidade de dados e testes de fluxo e experiência do usuário.

### 1. Mitigação contra travamentos de navegador (Timeouts com Promise.race)
- Criada a função helper `comTimeout<T>` utilizando `Promise.race` com timers internos e `clearTimeout` garantido no `finally`.
- Todos os comandos assíncronos do Puppeteer (`puppeteer.launch`, `browser.newPage`, `page.goto`, `page.waitForSelector`, `page.waitForFunction` e `browser.close`) foram envelopados com limites estritos de tempo.
- Em cada caso de teste individual (`it`), o fechamento das abas do navegador (`page.close()`) é executado dentro de blocos `finally`, impedindo acúmulo de instâncias órfãs de abas ou processos de Chrome em background.
- Substituída a estratégia de navegação `networkidle0` por `load`, evitando esperas indefinidas causadas por conexões contínuas de desenvolvimento (como HMR/Turbopack do Next.js).

### 2. Testes Adversariais de Privacidade (`apps/web/test/provador.privacidade.test.ts`)
Validação estrita de que nenhum dado biométrico, frame de câmera ou foto de usuário sai do dispositivo:
1. **Auditoria de tráfego de rede e protocolos de saída**:
   - Instrumentação prévia no DOM (`evaluateOnNewDocument`) de `fetch`, `XMLHttpRequest`, `navigator.sendBeacon` e `WebSocket`.
   - Monitoramento direto no protocolo Chrome DevTools via `page.on('request')`.
   - Nenhuma requisição com método diferente de `GET`, `OPTIONS` ou `HEAD`.
   - Nenhuma requisição com `postData`, nem envio de `Blob` ou `ArrayBuffer`.
   - Nenhuma requisição para domínios externos; apenas requisições locais autorizadas para scripts Next.js, modelo e WASM do MediaPipe (`/tryon/face_landmarker.task`, `/tryon/wasm/*`), arquivos estáticos locais e o GLB público do produto.
   - Nenhuma URL contendo parâmetros ou dados codificados com `landmark`, `pontos`, `frame` ou `data:image`.
2. **Auditoria de armazenamento persistente no cliente**:
   - Verificação em `localStorage`, `sessionStorage`, `CacheStorage` e `indexedDB`: nenhum dado de imagem, fotos ou matrizes faciais é persistido.
3. **Liberação física de hardware da câmera**:
   - Monitoramento das trilhas de vídeo retornadas por `getUserMedia`.
   - Ao fechar o provador virtual, todas as trilhas passam para o estado `readyState = 'ended'`, garantindo que a câmera e luz indicadora sejam desligadas imediatamente.
4. **Modo diagnóstico `?diag=1`**:
   - Confirmação de que o modo diagnóstico exibe a telemetria localmente na interface sem realizar qualquer requisição de rede para envio de telemetria externa.

### 3. Testes de Fluxo e Experiência do Usuário (`apps/web/test/provador.fluxo.test.ts`)
Cobertura de todos os cenários e caminhos de interface em viewport móvel de 390x844:
1. **Abrir e fechar provador**:
   - Foco acessível é retornado ao botão `.prod-ver-em-voce` ao fechar pelo botão de fechar.
   - Fechamento pela tecla `Esc` restaura o foco ao botão original.
2. **Câmera negada**:
   - Simulação de `NotAllowedError` mapeia para mensagem oficial exata: "A câmera não abriu. Confira a permissão e tente novamente.".
   - Botões de recuperação "Tentar novamente" e atalho "Provar com uma foto" são exibidos.
3. **Sem câmera**:
   - Simulação de `NotFoundError` mapeia para mensagem oficial exata: "Não encontramos uma câmera neste aparelho. Você ainda pode provar com uma foto.".
4. **Produto sem GLB**:
   - Validação de que a página de produto sem arquivo GLB cadastrado não exibe o botão "Ver em você".
5. **Controles de tamanho de armação**:
   - Escala inicial exibe "Tamanho 115%".
   - Botão `+` incrementa para "Tamanho 120%".
   - Botão `−` decrementa para "Tamanho 115%" e "Tamanho 110%".
   - Botão "Restaurar" retorna com precisão para "Tamanho 115%".
6. **Troca de armação**:
   - Trocar de modelo pelo carrossel horizontal de miniaturas altera a armação 3D mantendo o fluxo da câmera ativo (`readyState = 'live'`).
7. **Aviso de simulação**:
   - Presença contínua e visível do texto oficial: "Simulação visual. O ajuste final e a lente com grau são feitos na loja.".
8. **Foto inválida**:
   - Envio de arquivo corrompido ou não imagem pelo input file exibe a mensagem amigável exata: "Não conseguimos abrir esta foto. Use uma imagem JPG, PNG ou WEBP.".
9. **Detecção facial real**:
   - Execução com arquivo MJPEG sintético derivado de fotografia real portrait com rosto em 640x480.
   - Confirmação de detecção ativa com backend GPU no diagnóstico.

---

## Resultado da Execução dos Testes

Comando executado:
```bash
npx vitest run test/provador.privacidade.test.ts test/provador.fluxo.test.ts
```

Resultado obtido:
- Arquivos de teste: 2 passados (2)
- Total de testes: 11 passados (11)
  - `test/provador.privacidade.test.ts`: 2 testes aprovados
  - `test/provador.fluxo.test.ts`: 9 testes aprovados
- Tempo total de execução: ~108 segundos
- Código de saída: 0 (sucesso absoluto)

---

## Como rodar os testes

A partir da pasta `apps/web`:
```bash
npx vitest run test/provador.privacidade.test.ts test/provador.fluxo.test.ts
```

Ou individualmente:
```bash
npx vitest run test/provador.privacidade.test.ts
npx vitest run test/provador.fluxo.test.ts
```

---

## Pendências

Nenhuma pendência. Todos os 11 testes passaram com sucesso, respeitando integralmente as regras de privacidade, contratos de interface e tempos limites de execução.
