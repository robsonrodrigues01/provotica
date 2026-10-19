// Copia os arquivos WASM do MediaPipe (pacote npm, versao fixa) para apps/web/public/tryon/wasm.
// Assim nada do rastreio do rosto depende de CDN de terceiros. O modelo face_landmarker.task fica versionado no git.
import { cpSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const candidatos = [
  join(raiz, 'node_modules/@mediapipe/tasks-vision/wasm'),
  join(raiz, 'packages/tryon/node_modules/@mediapipe/tasks-vision/wasm'),
];
const origem = candidatos.find((c) => existsSync(c));
if (!origem) {
  console.error('Pacote @mediapipe/tasks-vision nao encontrado. Rode npm install na raiz.');
  process.exit(1);
}
const destino = join(raiz, 'apps/web/public/tryon/wasm');
mkdirSync(destino, { recursive: true });
cpSync(origem, destino, { recursive: true });
console.log('WASM copiado:', readdirSync(destino).join(', '));

try {
  const { buildSync } = await import('esbuild');
  const workerSrc = join(raiz, 'packages/tryon/src/deteccao/worker.ts');
  const workerDest = join(raiz, 'apps/web/public/tryon/worker.js');
  if (existsSync(workerSrc)) {
    buildSync({
      entryPoints: [workerSrc],
      outfile: workerDest,
      bundle: true,
      format: 'iife',
      platform: 'browser',
      minify: true,
    });
    console.log('Worker classico gerado em apps/web/public/tryon/worker.js');
  }
} catch {
  // Opcional caso esbuild nao esteja instalado no ambiente de producao
}
