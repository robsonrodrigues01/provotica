import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const sdk = path.dirname(require.resolve('@mediapipe/tasks-vision'));
const assets = path.resolve(root, '../../assets/tryon');
await build({
  entryPoints: [path.join(root, 'main.ts')],
  outfile: path.join(assets, 'provador.bundle.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  legalComments: 'linked'
});
await copyFile(path.join(sdk, 'wasm/vision_wasm_nosimd_internal.js'), path.join(assets, 'vision-wasm.js'));
const dataFile = path.join(assets, 'data.js');
const embedded = JSON.parse((await readFile(dataFile, 'utf8')).split(' = ')[1].trim().replace(/;$/, ''));
embedded.wasm = (await readFile(path.join(sdk, 'wasm/vision_wasm_nosimd_internal.wasm'))).toString('base64');
await writeFile(dataFile, '// Recursos incorporados para prova local, inclusive por file://.\nwindow.PROVADOR_TRYON_ASSETS = ' + JSON.stringify(embedded) + ';\n');
console.log('Provador local compilado com dependências próprias.');
