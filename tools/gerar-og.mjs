import puppeteer from 'puppeteer-core';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const saidaPath = resolve(__dirname, '../apps/web/public/og.png');

// Busca o executavel do Google Chrome
const caminhosChrome = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
].filter(Boolean);

let executablePath = null;
for (const p of caminhosChrome) {
  if (p && fs.existsSync(p)) {
    executablePath = p;
    break;
  }
}

if (!executablePath) {
  throw new Error('Nenhum executavel do Chrome/Chromium encontrado para gerar a imagem OG.');
}

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      width: 1200px;
      height: 630px;
      background: #002BFD;
      color: #FAFAF6;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 80px;
      position: relative;
      overflow: hidden;
    }
    .grid-bg {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-image: 
        radial-gradient(circle at 100% 0%, rgba(229, 255, 0, 0.15) 0%, transparent 50%),
        radial-gradient(circle at 0% 100%, rgba(18, 21, 30, 0.4) 0%, transparent 60%);
      pointer-events: none;
    }
    .header {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 8px 18px;
      background: rgba(250, 250, 246, 0.12);
      border: 1px solid rgba(250, 250, 246, 0.25);
      border-radius: 999px;
      font-size: 18px;
      font-weight: 600;
      letter-spacing: 0.04em;
      color: #FAFAF6;
      text-transform: uppercase;
    }
    .content {
      position: relative;
      z-index: 2;
      max-width: 980px;
    }
    .brand-title {
      font-size: 88px;
      font-weight: 800;
      line-height: 1.05;
      letter-spacing: -0.03em;
      margin-bottom: 24px;
      display: flex;
      align-items: baseline;
    }
    .brand-title .marca {
      color: #FAFAF6;
    }
    .brand-title .ponte {
      color: #E5FF00;
    }
    .subtitle {
      font-size: 38px;
      font-weight: 600;
      line-height: 1.25;
      color: #FAFAF6;
      margin-bottom: 16px;
    }
    .description {
      font-size: 24px;
      font-weight: 400;
      line-height: 1.4;
      color: rgba(250, 250, 246, 0.85);
      max-width: 820px;
    }
    .footer {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 32px;
      border-top: 1px solid rgba(250, 250, 246, 0.2);
    }
    .domain {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: 0.05em;
      color: #E5FF00;
    }
    .tag {
      font-size: 20px;
      color: rgba(250, 250, 246, 0.7);
    }
  </style>
</head>
<body>
  <div class="grid-bg"></div>

  <div class="header">
    <div class="badge">Provador Virtual 3D</div>
  </div>

  <div class="content">
    <h1 class="brand-title">
      <span class="marca">Prov</span><span class="ponte">ó</span><span class="marca">tica</span>
    </h1>
    <h2 class="subtitle">Seu catálogo, no rosto de quem escolhe.</h2>
    <p class="description">Plataforma para óticas com provador virtual 3D em tempo real e catálogo interativo.</p>
  </div>

  <div class="footer">
    <span class="domain">provotica.com.br</span>
    <span class="tag">Privacidade garantida, sem envio de imagens para o servidor</span>
  </div>
</body>
</html>`;

const navegador = await puppeteer.launch({
  executablePath,
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--no-first-run'],
});

try {
  const pagina = await navegador.newPage();
  await pagina.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await pagina.setContent(html, { waitUntil: 'networkidle0' });
  await pagina.screenshot({ path: saidaPath, type: 'png' });
  console.log('Imagem OG gerada com sucesso em:', saidaPath);
} finally {
  await navegador.close();
}
