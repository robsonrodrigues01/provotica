import puppeteer from 'puppeteer-core';
const esp=(ms)=>new Promise(r=>setTimeout(r,ms));
const url=process.argv[2], out=process.argv[3];
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:'new',
  args:['--no-first-run','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/rosto-orq.mjpeg','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try {
  const p = await b.newPage(); await p.setViewport({width:430,height:900,deviceScaleFactor:2});
  p.on('pageerror', e=>console.log('PAGEERROR:', String(e.message).slice(0,300)));
  p.on('console', m=>{ if(['error','warning'].includes(m.type())) console.log('CONSOLE', m.type()+':', m.text().slice(0,300)); });
  p.on('response', r=>{ if(r.status()>=400) console.log('HTTP', r.status(), r.url().slice(0,160)); });
  await p.goto(url,{waitUntil:'load',timeout:90000}); await esp(5000);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button,a')].find(e=>/Ver em você/.test(e.textContent)); b && b.click();});
  for (let i=0;i<40;i++){ await esp(1000); const d=await p.evaluate(()=>document.body.innerText.match(/detec[^\n]*/i)?.[0]||''); if(i%5===0) console.log('t',i,d); }
  console.log('texto:', (await p.evaluate(()=>document.querySelector('[role=dialog]')?.innerText||'sem dialogo')).replace(/\n+/g,' | ').slice(0,300));
  console.log('dom:', JSON.stringify(await p.evaluate(()=>{const v=[...document.querySelectorAll('video')].map(v=>({w:v.videoWidth,h:v.videoHeight,rs:v.readyState,paused:v.paused,disp:getComputedStyle(v).display,op:getComputedStyle(v).opacity,rect:JSON.stringify(v.getBoundingClientRect())})); const c=[...document.querySelectorAll('canvas')].map(c=>({w:c.width,h:c.height,disp:getComputedStyle(c).display,rect:JSON.stringify(c.getBoundingClientRect())})); return {v,c};})));
  await p.screenshot({path:out});
} finally { await b.close(); }
