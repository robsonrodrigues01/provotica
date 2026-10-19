# Relatorio de Conclusao: Agente Olho

Modulo responsavel pela deteccao facial, gerenciamento de camera, ingestao de fotos e execucao isolada em Web Worker do provador virtual (@provotica/tryon).

## 1. O que foi feito

### Modulo de Deteccao (packages/tryon/src/deteccao/)
- **contexto.ts**:
  - Validacao de contexto seguro (HTTPS) para habilitar camera.
  - Reconhecimento automatico de ambientes locais seguros: `localhost`, `127.0.0.1`, `::1` e subdominios `*.localhost` (como os slugs de teste das oticas).
- **camera.ts**:
  - Funcao `abrirCamera`: solicita permissao de video frontal com resolucao ideal em 1280x720 e fallback para configuracao generica de video em caso de restricao (`OverconstrainedError`).
  - Mapeamento estrito de excecoes em `ErroProvador`:
    - `NotAllowedError` e `SecurityError` mapeados para `camera_negada`.
    - `NotFoundError` e `OverconstrainedError` mapeados para `sem_camera`.
    - `NotReadableError` e `AbortError` mapeados para `camera_ocupada`.
    - Ausencia de `navigator.mediaDevices` ou `getUserMedia` mapeada para `sem_suporte`.
    - Host nao seguro sem HTTPS e nao local mapeado para `contexto_inseguro`.
  - Funcao `pararCamera`: encerra todas as trilhas ativas do stream de video para liberar o hardware e desligar a luz da camera no dispositivo.
- **foto.ts**:
  - Funcao `validarArquivoImagem`: valida tipo MIME compativel (JPEG, PNG, WEBP) e tamanho maximo de 15 MB. Rejeita arquivos vazios ou formatos nao permitidos com `foto_invalida`.
  - Funcao `calcularDimensoesRedimensionamento`: calcula proporcao exata para limitar o maior lado da imagem a 1600 px, sem distorcao.
  - Funcao `carregarImagem`: decodifica imagem via `createImageBitmap` respeitando orientacao EXIF (`imageOrientation: 'from-image'`), redimensiona se necessario e descarta bitmaps intermediarios para evitar vazamento de memoria.
- **worker.ts**:
  - Web Worker dedicado com @mediapipe/tasks-vision 0.10.35.
  - Suporta os modos VIDEO (camera) e IMAGE (fotografia).
  - Configuracao com 1 rosto, deteccao de marcos faciais (478 pontos) e saida de matriz de transformacao facial 4x4 (`outputFacialTransformationMatrixes: true`).
  - Recebe quadros via transferencia de `ImageBitmap` e encerra cada quadro com `.close()` no bloco `finally`.
  - Retorna exclusivamente numeros primitivos (`Float32Array` de 1434 floats para pontos, `Float32Array` de 16 floats para matriz, alem de larguras e tempos numericos).
  - Privacidade estrita: nenhum pixel, quadro ou dado biometrico e transmitido para fora do aparelho ou salvo em disco.
- **detector.ts**:
  - Funcao `criarDetector`: inicializa o detector priorizando execucao em Web Worker, com suporte a worker classico gerado ou worker modulo.
  - Fallback automatico para a thread principal caso o Web Worker nao esteja disponivel no navegador.
  - Fallback automatico de aceleracao WebGL (GPU) para CPU em caso de falha de contexto grafico no modo `auto`.
  - Limpeza idempotente no metodo `destruir()`.
- **tools/copiar-assets-tryon.mjs** e **tools/verificar-olho-chrome.mjs**:
  - Integracao da geracao automatica do worker classico minificado em `apps/web/public/tryon/worker.js`.
  - Script de verificacao real automatizado com Google Chrome headless via puppeteer-core.

## 2. Como rodar os testes

### Testes unitarios (Vitest)
Executar na raiz do repositorio:
```bash
npm run test -w @provotica/tryon
```

Todos os 31 testes especificos do modulo de deteccao foram aprovados:
- `test/deteccao/camera.test.ts` (11 testes)
- `test/deteccao/foto.test.ts` (13 testes)
- `test/deteccao/detector.test.ts` (7 testes)
Total no pacote `@provotica/tryon`: 114 testes passando em 18 suites de teste.

### Verificacao real no Google Chrome headless
Executar na raiz do repositorio:
```bash
node tools/verificar-olho-chrome.mjs
```

## 3. Resultado da Verificacao Real com portrait.jpg

Arquivo de teste: `~/Library/Mobile Documents/com~apple~CloudDocs/Provótica/identity/assets/photography/portrait.jpg` (dimensoes 1024x1536 pixels).
Navegador: Google Chrome 141 (headless 'new', com suporte a WebGL e SwiftShader).

Resultados obtidos:
- **Execucao em Web Worker (GPU WebGL)**:
  - Pontos faciais detectados: 478 pontos (tamanho do array: 1434 floats)
  - Matriz facial 4x4: presente e valida (16 floats, valores iniciais: `[0.97789..., 0.13900..., -0.15623..., 0]`)
  - Dimensoes do frame: 1024 x 1536 pixels
  - Backend: GPU (delegado: GPU, emWorker: true)
  - Tempo de inferencia: ~6503 ms (renderizador de software SwiftShader em ambiente headless)
- **Execucao na Thread Principal (Fallback local)**:
  - Pontos faciais detectados: 478 pontos
  - Matriz facial 4x4: presente e valida (16 floats)
  - Backend: GPU (emWorker: false)
  - Tempo de inferencia: ~6470 ms

## 4. O que ficou pendente

Nenhuma pendencia tecnica. O modulo de deteccao atende a todos os requisitos do contrato da fase 4 e diretrizes de privacidade.
