import { test, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { build } from 'esbuild';
import { padrao } from '@/lib/embed-config';

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
test.skipIf(!existsSync(chrome))(
  'botão, iframe, câmera, foto local e eventos sem upload',
  async () => {
    const browser = await puppeteer.launch({
      executablePath: chrome,
      headless: true,
      args: ['--enable-unsafe-swiftshader'],
    });
    try {
      const page = await browser.newPage();
      // Substitui só o motor para simular dispositivos e uma detecção sem biometria real.
      const frame = (
        await build({
          entryPoints: ['lib/embed-frame.ts'],
          bundle: true,
          write: false,
          plugins: [
            {
              name: 'camera',
              setup(b) {
                b.onResolve({ filter: /^@provotica\/tryon$/ }, () => ({
                  namespace: 'mock',
                  path: 'motor',
                }));
                b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
                  contents: `
 export const criarDetector=()=>{},pararCamera=()=>{},abrirCamera=()=>{},RenderizadorOculos=class {};
 export function criarProvador({aoMudar}){
 return {destruir(){},carregarArmacao(){},iniciarCamera(){throw {codigo:window.errorCode}},usarFoto(f){if(f.size)aoMudar({temRosto:true,fase:'foto'})}}
 }`,
                }));
              },
            },
          ],
        })
      ).outputFiles[0].text;
      const bodies: string[] = [];
      let model = true;
      await page.setRequestInterception(true);
      page.on('request', (r) => {
        const u = new URL(r.url());
        if (r.postData()) bodies.push(r.postData()!);
        const headers = { 'access-control-allow-origin': 'https://loja.test' };
        if (u.host === 'loja.test')
          return void r.respond({
            contentType: 'text/html',
            body: `<div id="alvo"></div><script>window.events=[];for(const k of ['tried','buy'])addEventListener('provotica:'+k,e=>events.push(e.detail))</script><script src="https://embed.test/v1.js" data-key="pk_test_aaa" data-target="#alvo" data-sku="ABC"></script>`,
          });
        if (u.pathname === '/v1.js')
          return void r.respond({
            contentType: 'text/javascript',
            body: readFileSync('public/embed/v1.js', 'utf8'),
          });
        if (u.pathname === '/frame.js')
          return void r.respond({
            contentType: 'text/javascript',
            body: frame,
          });
        if (u.searchParams.has('frame'))
          return void r.respond({
            contentType: 'text/html',
            body: `<body><script type="application/json" id="data">${JSON.stringify({ modelo: model ? 'a.glb' : null, sku: 'ABC', origem: 'https://loja.test', estilo: padrao })}</script><script src="/frame.js"></script>`,
          });
        void r.respond({ headers, body: JSON.stringify(padrao) });
      });
      await page.goto('https://loja.test');
      async function open() {
        await page.waitForSelector('#alvo button');
        await page.click('#alvo button');
        const f = await (await page.waitForSelector('iframe'))!.contentFrame();
        await f!.waitForSelector('#message');
        return f!;
      }
      const f = await open();
      for (const [code, msg] of [
        ['sem_camera', 'Sem câmera'],
        ['camera_negada', 'Câmera bloqueada'],
        ['sem_suporte', 'Navegador incompatível'],
      ]) {
        await f.evaluate(
          (c) => Object.assign(window, { errorCode: c }) && true,
          code,
        );
        await f.click('#camera');
        expect(await f.$eval('#message', (e) => e.textContent)).toBe(msg);
      }
      const input = await (await f.$('input[type=file]'))!.toElement('input');
      await input.uploadFile('public/marketing/hero.jpg');
      await f.waitForSelector('#buy', { visible: true });
      await f.click('#buy');
      await page.waitForSelector('iframe', { hidden: true });
      expect(await page.evaluate('events')).toEqual([
        { sku: 'ABC', mode: 'photo' },
        { sku: 'ABC', mode: 'photo' },
      ]);
      model = false;
      const other = await open();
      expect(await other.$eval('#message', (e) => e.textContent)).toBe(
        'Modelo indisponível',
      );
      expect(bodies).toEqual([]);
    } finally {
      await browser.close();
    }
  },
  60000,
);
