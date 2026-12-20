// Copia os arquivos WASM do MediaPipe (pacote npm, versao fixa) para apps/web/public/tryon/wasm.
// Assim nada do rastreio do rosto depende de CDN de terceiros. O modelo face_landmarker.task fica versionado no git.
import { cpSync, mkdirSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
  for (const [fonte, saida] of [
    ['worker.ts', 'worker.js'],
    ['worker-cabelo.ts', 'worker-cabelo.js'],
  ]) {
    const workerSrc = join(raiz, 'packages/tryon/src/deteccao', fonte);
    const workerDest = join(raiz, 'apps/web/public/tryon', saida);
    if (existsSync(workerSrc)) {
      buildSync({
        entryPoints: [workerSrc],
        outfile: workerDest,
        bundle: true,
        format: 'iife',
        platform: 'browser',
        minify: true,
      });
      console.log('Worker classico gerado em apps/web/public/tryon/' + saida);
    }
  }
} catch {
  // Opcional caso esbuild nao esteja instalado no ambiente de producao
}

// Modelo de cabelo do MediaPipe (16 MB, grande demais para o git): baixado do armazenamento oficial
// do Google e conferido por SHA-256. Se nao baixar, o provador segue sem o cabelo na frente.
const MODELO_CABELO = {
  arquivo: join(raiz, 'apps/web/public/tryon/selfie_multiclass_256x256.tflite'),
  url: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
  sha256: 'c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0',
};
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
if (!process.argv.includes('--sem-modelo-cabelo')) {
  try {
    if (!existsSync(MODELO_CABELO.arquivo) || sha256(readFileSync(MODELO_CABELO.arquivo)) !== MODELO_CABELO.sha256) {
      const resposta = await fetch(MODELO_CABELO.url);
      if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
      const dados = Buffer.from(await resposta.arrayBuffer());
      if (sha256(dados) !== MODELO_CABELO.sha256) throw new Error('SHA-256 diferente do esperado');
      writeFileSync(MODELO_CABELO.arquivo, dados);
      console.log('Modelo de cabelo baixado (' + Math.round(dados.length / 1048576) + ' MB)');
    } else {
      console.log('Modelo de cabelo ja presente e conferido');
    }
  } catch (erro) {
    console.warn('Aviso: modelo de cabelo nao baixado (' + (erro instanceof Error ? erro.message : erro) + '). O provador segue sem o cabelo na frente.');
  }
}

const { buildSync } = await import('esbuild');
buildSync({
  entryPoints: [join(raiz, 'apps/web/lib/embed-frame.ts')],
  outfile: join(raiz, 'apps/web/public/tryon/embed.js'),
  platform: 'browser', format: 'iife', minify: true, bundle: true,
});
