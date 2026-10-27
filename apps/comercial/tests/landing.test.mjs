import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {URL as NodeURL} from 'node:url';
import {parseHTML} from 'linkedom';
import validator from 'gltf-validator';

const read=path=>readFileSync(new NodeURL('../'+path,import.meta.url),'utf8');
const html=read('index.html');
function setup(reduced=false){
  const dom=parseHTML(html),document=dom.document;
  const window={Event:dom.window.Event,addEventListener:dom.window.addEventListener.bind(dom.window)};
  const timers=[],handlers=[],revoked=[];
  window.matchMedia=()=>({matches:reduced,addEventListener:(_,fn)=>handlers.push(fn),removeEventListener:()=>{}});
  window.setTimeout=(fn,delay)=>{timers.push({fn,delay});return timers.length;};
  window.clearTimeout=()=>{};window.Blob=Blob;
  window.atob=v=>Buffer.from(v,'base64').toString('binary');
  window.URL={createObjectURL:()=> 'blob:local-demo',revokeObjectURL:url=>revoked.push(url)};
  const context=vm.createContext({window,document,console});
  for(const file of ['config.js','script.js','assets/models-data.js','viewer.js'])vm.runInContext(read(file),context);
  return {window,document,timers,handlers,revoked};
}
test('try-on stays local and commercial contact stays configured',()=>{
  const {document}=setup();
  for(const button of document.querySelectorAll('[data-tryon]')){
    assert.equal(button.getAttribute('href'),'provador.html');assert(!button.hasAttribute('target'));
  }
  assert(document.querySelector('#commercial-cta').getAttribute('href').startsWith('https://wa.me/5551999884374?text='));
  for(const anchor of document.querySelectorAll('a[href^="#"]')){
    const id=anchor.getAttribute('href').slice(1);if(id)assert(document.getElementById(id));
  }
});
test('switching demonstration frames updates image, title and accessible state',()=>{
  const {document}=setup();
  document.querySelector('[data-frame="next"]').click();
  assert.equal(document.querySelector('#frame-name').textContent,'NEXT redondo preto');
  assert.equal(document.querySelector('#frame-image').getAttribute('src'),'assets/next-frente.webp');
  assert.equal(document.querySelector('[data-frame="next"]').getAttribute('aria-pressed'),'true');
  assert.equal(document.querySelector('[data-frame="guess"]').getAttribute('aria-pressed'),'false');
  document.querySelector('[data-frame="guess"]').click();
  assert.equal(document.querySelector('#frame-name').textContent,'Guess GU2827 052');
});
test('3D rotation, reduced motion, fallback and recovery work for original models',()=>{
  const {document,window,handlers}=setup();
  const viewer=document.querySelector('#guess-viewer');
  const button=document.querySelector('[data-rotate="guess-viewer"]');
  assert.equal(viewer.src,'blob:local-demo');
  button.click();assert(!viewer.hasAttribute('auto-rotate'));assert.equal(button.getAttribute('aria-pressed'),'true');
  button.click();assert(viewer.hasAttribute('auto-rotate'));
  handlers[0]({matches:true});
  for(const model of document.querySelectorAll('model-viewer'))assert(!model.hasAttribute('auto-rotate'));
  viewer.dispatchEvent(new window.Event('error'));assert(viewer.hidden);assert(!viewer.parentElement.querySelector('.model-fallback').hidden);
  viewer.dispatchEvent(new window.Event('load'));assert(!viewer.hidden);assert(viewer.parentElement.querySelector('.model-fallback').hidden);
  const reduced=setup(true);for(const model of reduced.document.querySelectorAll('model-viewer'))assert(!model.hasAttribute('auto-rotate'));
});
for(const id of ['guess','next'])test(`existing ${id} GLB preserves its validation baseline`,async()=>{
  const bytes=readFileSync(new NodeURL(`../assets/models/${id}.glb`,import.meta.url));
  const result=await validator.validateBytes(new Uint8Array(bytes),{maxIssues:100});
  if(id==='guess'){
    // Preserve the requested original file and its known normal-vector findings.
    assert.equal(result.issues.numErrors,42);
    assert(result.issues.messages.filter(issue=>issue.severity===0).every(issue=>issue.code==='ACCESSOR_VECTOR3_NON_UNIT'));
  }else assert.equal(result.issues.numErrors,0,JSON.stringify(result.issues.messages));
  assert.equal(result.issues.numWarnings,0,JSON.stringify(result.issues.messages));
});
