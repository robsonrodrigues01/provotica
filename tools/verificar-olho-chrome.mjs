/**
 * Verificacao real da deteccao facial com Chrome headless e MediaPipe.
 * Rastreia o rosto de portrait.jpg e afere marcos faciais e matriz 4x4.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const raiz = path.resolve(__dirname, '..');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORTRAIT_PATH = '/Users/robsoncoffy/Library/Mobile Documents/com~apple~CloudDocs/Provótica/identity/assets/photography/portrait.jpg';
const WASM_DIR = path.join(raiz, 'apps/web/public/tryon/wasm');
const MODELO_PATH = path.join(raiz, 'apps/web/public/tryon/face_landmarker.task');

if (!fs.existsSync(PORTRAIT_PATH)) {
  console.error('Arquivo portrait.jpg nao encontrado em:', PORTRAIT_PATH);
  process.exit(1);
}

console.log('Compilando bundles com esbuild...');

const workerBuild = await esbuild.build({
  entryPoints: [path.join(raiz, 'packages/tryon/src/deteccao/worker.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
});
const workerJs = workerBuild.outputFiles[0].text;

const clientBuild = await esbuild.build({
  stdin: {
    contents: `
      import { criarDetector } from './packages/tryon/src/deteccao/detector.ts';
      import { carregarImagem } from './packages/tryon/src/deteccao/foto.ts';
      window.testAPI = { criarDetector, carregarImagem };
    `,
    resolveDir: raiz,
    sourcefile: 'client-test.ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
});
const clientJs = clientBuild.outputFiles[0].text;

console.log('Iniciando servidor HTTP de teste...');

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);
  const pathname = url.pathname;
  console.log('[HTTP SERVER]', req.method, pathname);

  if (pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Verificacao Try-On Olho</title></head>
<body>
  <h1>Teste Olho - Deteccao Facial</h1>
  <script type="module" src="/client.js"></script>
</body>
</html>`);
    return;
  }

  if (pathname === '/client.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(clientJs);
    return;
  }

  if (pathname === '/worker.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(workerJs);
    return;
  }

  if (pathname === '/portrait.jpg') {
    res.writeHead(200, { 'Content-Type': 'image/jpeg' });
    fs.createReadStream(PORTRAIT_PATH).pipe(res);
    return;
  }

  if (pathname === '/tryon/face_landmarker.task') {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    fs.createReadStream(MODELO_PATH).pipe(res);
    return;
  }

  if (pathname === '/tryon/worker.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(workerJs);
    return;
  }

  if (pathname.startsWith('/tryon/wasm/')) {
    const nomeArquivo = path.basename(pathname);
    const arquivoWasm = path.join(WASM_DIR, nomeArquivo);
    if (fs.existsSync(arquivoWasm)) {
      const mime = nomeArquivo.endsWith('.wasm')
        ? 'application/wasm'
        : 'application/javascript; charset=utf-8';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(arquivoWasm).pipe(res);
      return;
    }
  }

  res.writeHead(404);
  res.end('Nao encontrado');
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const porta = server.address().port;
const baseUrl = `http://127.0.0.1:${porta}`;
console.log(`Servidor de teste ativo em ${baseUrl}`);

console.log('Iniciando Google Chrome headless...');
const browser = await puppeteer.launch({
  executablePath: CHROME_PATH,
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
});

try {
  const page = await browser.newPage();

  page.on('console', (msg) => {
    const text = msg.text();
    console.log('[CHROME CONSOLE]', msg.type(), text);
  });
  page.on('pageerror', (err) => console.error('[CHROME PAGEERROR]', err.message));

  console.log('Acessando pagina de teste...');
  await page.goto(baseUrl, { waitUntil: 'networkidle0' });

  console.log('Executando deteccao facial com portrait.jpg...');
  const resultado = await page.evaluate(async () => {
    // 1. Baixar foto local
    const resp = await fetch('/portrait.jpg');
    const blob = await resp.blob();

    // 2. Carregar como ImageBitmap com validacao e redimensionamento
    const bitmap = await window.testAPI.carregarImagem(blob);

    // 3. Inicializar detector via Web Worker padrao (/tryon/worker.js)
    const detector = await window.testAPI.criarDetector({
      urlModelo: '/tryon/face_landmarker.task',
      urlWasm: '/tryon/wasm',
      delegado: 'auto',
    });

    const info = detector.info();

    // 4. Executar deteccao no modo imagem via Worker
    const t0 = performance.now();
    const faceWorker = await detector.detectarImagem(bitmap);
    const tempoWorkerMs = performance.now() - t0;
    detector.destruir();

    // 5. Testar tambem na thread principal (fallback)
    const detectorLocal = await window.testAPI.criarDetector({
      urlModelo: '/tryon/face_landmarker.task',
      urlWasm: '/tryon/wasm',
      delegado: 'auto',
      desabilitarWorker: true,
    });
    const infoLocal = detectorLocal.info();
    const tLocal0 = performance.now();
    const faceLocal = await detectorLocal.detectarImagem(bitmap);
    const tempoLocalMs = performance.now() - tLocal0;
    detectorLocal.destruir();

    if (!faceWorker) {
      return { sucesso: false, erro: 'Nenhum rosto detectado no Worker' };
    }
    if (!faceLocal) {
      return { sucesso: false, erro: 'Nenhum rosto detectado na Thread Principal' };
    }

    return {
      sucesso: true,
      worker: {
        totalPontos: faceWorker.pontos.length / 3,
        pontosArrayLength: faceWorker.pontos.length,
        matrizPresente: faceWorker.matriz !== null,
        matrizLength: faceWorker.matriz ? faceWorker.matriz.length : 0,
        matrizPrimeirosValores: faceWorker.matriz ? Array.from(faceWorker.matriz.slice(0, 4)) : [],
        larguraFrame: faceWorker.larguraFrame,
        alturaFrame: faceWorker.alturaFrame,
        inferenciaMs: faceWorker.inferenciaMs,
        tempoTotalMs: tempoWorkerMs,
        backend: info.backend,
        delegado: info.delegado,
        emWorker: info.emWorker,
      },
      threadPrincipal: {
        totalPontos: faceLocal.pontos.length / 3,
        matrizPresente: faceLocal.matriz !== null,
        inferenciaMs: faceLocal.inferenciaMs,
        tempoTotalMs: tempoLocalMs,
        backend: infoLocal.backend,
        emWorker: infoLocal.emWorker,
      },
    };
  });

  console.log('Resultado da verificacao real:');
  console.log(JSON.stringify(resultado, null, 2));

  if (!resultado.sucesso) {
    throw new Error('Falha na deteccao: ' + resultado.erro);
  }

  if (resultado.worker.totalPontos !== 478) {
    throw new Error(`Esperado 478 pontos faciais no worker, obtido: ${resultado.worker.totalPontos}`);
  }

  if (!resultado.worker.matrizPresente || resultado.worker.matrizLength !== 16) {
    throw new Error(`Matriz facial 4x4 invalida ou ausente no worker (length: ${resultado.worker.matrizLength})`);
  }

  if (resultado.threadPrincipal.totalPontos !== 478) {
    throw new Error(`Esperado 478 pontos faciais na thread principal, obtido: ${resultado.threadPrincipal.totalPontos}`);
  }

  console.log('VERIFICACAO REAL CONCLUIDA COM SUCESSO (WORKER E THREAD PRINCIPAL)!');
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  console.log('Navegador e servidor de teste encerrados.');
}
