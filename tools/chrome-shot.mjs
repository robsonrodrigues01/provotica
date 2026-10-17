// Ferramenta de teste visual: abre o Chrome real, faz login e tira captura de uma página do painel.
// Uso: node tools/chrome-shot.mjs <email> <senha> <caminho> <saida.png> [largura=430] [tema=dark|light]
// Exemplo: node tools/chrome-shot.mjs a@example.com senha12345 /painel /tmp/painel.png 1280 light
import puppeteer from 'puppeteer-core';
const [email, senha, caminho = '/painel', saida = '/tmp/captura.png', largura = '430', tema = 'dark'] = process.argv.slice(2);
const base = 'http://app.localhost:3000';
const navegador = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-first-run'],
});
try {
  const pagina = await navegador.newPage();
  await pagina.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: tema }]);
  await pagina.setViewport({ width: Number(largura), height: 900 });
  await pagina.goto(`${base}/entrar`, { waitUntil: 'networkidle0' });
  await pagina.type('input[type=email]', email);
  await pagina.type('input[type=password]', senha);
  await Promise.all([pagina.waitForNavigation({ timeout: 60000 }).catch(() => {}), pagina.click('form button')]);
  await new Promise((r) => setTimeout(r, 3000));
  await pagina.goto(`${base}${caminho}`, { waitUntil: 'networkidle0' });
  await pagina.screenshot({ path: saida, fullPage: true });
  console.log('ok', pagina.url(), saida);
} finally {
  await navegador.close();
}
