/**
 * Teste visual automatizado da Cabine (Provador Virtual)
 * Utiliza puppeteer-core com Google Chrome real e flags de midia falsa.
 */

import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SAIDA_DIR = path.resolve('docs/historico/screenshots-cabine');

if (!fs.existsSync(SAIDA_DIR)) {
  fs.mkdirSync(SAIDA_DIR, { recursive: true });
}

console.log('Iniciando teste visual da Cabine...');

const browser = await puppeteer.launch({
  executablePath: CHROME_PATH,
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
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
    if (msg.type() === 'error' || text.includes('provador') || text.includes('tryon')) {
      console.log('[CHROME LOG]', msg.type(), text);
    }
  });

  page.on('pageerror', (err) => {
    console.error('[CHROME ERRO DE PAGINA]', err.message);
  });

  // Concede permissao de camera para otica-demo.localhost:3000
  const context = browser.defaultBrowserContext();
  await context.overridePermissions('http://otica-demo.localhost:3000', ['camera']);

  // 1. Testa Forma 02 (SEM GLB)
  console.log('Verificando produto Forma 02 (sem GLB)...');
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto('http://otica-demo.localhost:3000/p/76cc535b-4f4e-4dfd-ad64-51adff4ee816', {
    waitUntil: 'networkidle0',
    timeout: 30000,
  });

  const botaoForma02 = await page.$('.prod-ver-em-voce');
  if (botaoForma02 !== null) {
    throw new Error('Falha: o produto Forma 02 (sem GLB) exibiu indevidamente o botao .prod-ver-em-voce');
  }
  const acoesForma02 = await page.$('.prod-acoes');
  if (acoesForma02) {
    await acoesForma02.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 400));
  }
  await page.screenshot({ path: path.join(SAIDA_DIR, '00-produto-forma02-sem-glb.png') });
  console.log('Captura salva: 00-produto-forma02-sem-glb.png');
  console.log('Sucesso: Forma 02 nao exibe botao .prod-ver-em-voce.');

  // 2. Testa Forma 01 (COM GLB) em 390px, tema claro
  console.log('Testando Forma 01 (com GLB) em 390px - tema claro...');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.goto('http://otica-demo.localhost:3000/p/23dd33ee-858f-489d-9ca5-65110f69fac9', {
    waitUntil: 'networkidle0',
    timeout: 30000,
  });

  const botaoVerEmVoce = await page.waitForSelector('.prod-ver-em-voce', { timeout: 15000 });
  if (!botaoVerEmVoce) {
    throw new Error('Falha: o produto Forma 01 (com GLB) nao exibiu o botao .prod-ver-em-voce');
  }

  await botaoVerEmVoce.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(SAIDA_DIR, '01-pagina-produto-390px-claro.png') });
  console.log('Captura salva: 01-pagina-produto-390px-claro.png');

  // Abre o provador
  console.log('Abrindo provador em 390px claro...');
  await botaoVerEmVoce.click();
  await page.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 15000 });

  // Confere bloqueio de scroll
  const scrollBloqueado = await page.evaluate(() => document.body.style.overflow === 'hidden');
  if (!scrollBloqueado) {
    console.warn('Aviso: document.body.style.overflow nao esta "hidden"');
  }

  // Aguarda controles aparecerem
  await page.waitForSelector('.prv-tamanho-label', { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 1000));

  await page.screenshot({ path: path.join(SAIDA_DIR, '02-provador-390px-claro.png') });
  console.log('Captura salva: 02-provador-390px-claro.png');

  // Testa botoes de tamanho
  console.log('Testando botoes de tamanho...');
  const labelInicial = await page.$eval('.prv-tamanho-label', (el) => el.textContent?.trim());
  console.log('Tamanho inicial:', labelInicial);
  if (labelInicial !== 'Tamanho 115%') {
    throw new Error(`Esperado "Tamanho 115%", obtido: ${labelInicial}`);
  }

  await page.click('button[aria-label="Aumentar tamanho da armação"]');
  await page.waitForFunction(() => {
    const el = document.querySelector('.prv-tamanho-label');
    return el?.textContent?.trim() === 'Tamanho 120%';
  }, { timeout: 5000 });
  console.log('Tamanho apos aumentar: 120%');

  await page.click('button[aria-label="Diminuir tamanho da armação"]');
  await page.waitForFunction(() => {
    const el = document.querySelector('.prv-tamanho-label');
    return el?.textContent?.trim() === 'Tamanho 115%';
  }, { timeout: 5000 });
  console.log('Tamanho apos diminuir: 115%');

  // Testa fechar com Esc
  console.log('Testando fechamento com Escape...');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.prv-overlay', { hidden: true, timeout: 5000 });
  console.log('Provador fechado com sucesso via Escape.');

  // 3. Testa Forma 01 em 390px, tema escuro
  console.log('Testando Forma 01 em 390px - tema escuro...');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.click('.prod-ver-em-voce');
  await page.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 15000 });
  await page.waitForSelector('.prv-tamanho-label', { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 1000));

  await page.screenshot({ path: path.join(SAIDA_DIR, '03-provador-390px-escuro.png') });
  console.log('Captura salva: 03-provador-390px-escuro.png');

  // Fecha pelo botao fechar
  await page.click('.prv-btn-fechar');
  await page.waitForSelector('.prv-overlay', { hidden: true, timeout: 5000 });

  // 4. Testa Desktop em 1280px, tema claro
  console.log('Testando Forma 01 em 1280px - tema claro...');
  await page.setViewport({ width: 1280, height: 800, isMobile: false, hasTouch: false });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.click('.prod-ver-em-voce');
  await page.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 15000 });
  await page.waitForSelector('.prv-tamanho-label', { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 1000));

  await page.screenshot({ path: path.join(SAIDA_DIR, '04-provador-1280px-claro.png') });
  console.log('Captura salva: 04-provador-1280px-claro.png');

  await page.click('.prv-btn-fechar');
  await page.waitForSelector('.prv-overlay', { hidden: true, timeout: 5000 });

  // 5. Testa Desktop em 1280px, tema escuro com ?diag=1
  console.log('Testando Forma 01 em 1280px com ?diag=1 - tema escuro...');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.goto('http://otica-demo.localhost:3000/p/23dd33ee-858f-489d-9ca5-65110f69fac9?diag=1', {
    waitUntil: 'networkidle0',
    timeout: 30000,
  });

  await page.waitForSelector('.prod-ver-em-voce', { timeout: 15000 });
  await page.click('.prod-ver-em-voce');
  await page.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 15000 });
  await page.waitForSelector('.prv-tamanho-label', { timeout: 15000 });
  await page.waitForSelector('#diagnostics-overlay, .prv-diag-painel', { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 1000));

  await page.screenshot({ path: path.join(SAIDA_DIR, '05-provador-1280px-escuro-diag.png') });
  console.log('Captura salva: 05-provador-1280px-escuro-diag.png');

  // Fecha o provador
  await page.click('.prv-btn-fechar');
  await page.waitForSelector('.prv-overlay', { hidden: true, timeout: 5000 });

  await page.close();
  console.log('TODAS AS VERIFICACOES VISUAIS CONCLUIDAS COM SUCESSO!');
} finally {
  await browser.close();
  console.log('Navegador Chrome encerrado.');
}
