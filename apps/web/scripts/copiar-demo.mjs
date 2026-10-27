// Copia a landing e o provador de demonstracao (apps/comercial) para public/demo.
import { cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const origem = fileURLToPath(new URL('../../comercial/', import.meta.url));
const destino = fileURLToPath(new URL('../public/demo/', import.meta.url));
const arquivos = ['index.html', 'provador.html', 'styles.css', 'provador.css', 'config.js', 'script.js', 'viewer.js', 'assets'];

await rm(destino, { recursive: true, force: true });
for (const arquivo of arquivos) {
  await cp(origem + arquivo, destino + arquivo, { recursive: true });
}
console.log('Demonstracao copiada para public/demo.');
