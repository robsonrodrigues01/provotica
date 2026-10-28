import assert from 'node:assert/strict';
import {readFile, readdir, lstat} from 'node:fs/promises';
import {resolve, relative, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseHTML} from 'linkedom';
import {createHash} from 'node:crypto';

const root=resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ignored=new Set(['.git','node_modules','release']);
const files=[];
async function walk(folder){
  for(const name of await readdir(folder)){
    if(ignored.has(name))continue;
    const path=resolve(folder,name),info=await lstat(path);
    assert(!info.isSymbolicLink(),`External link: ${relative(root,path)}`);
    if(info.isDirectory())await walk(path);else files.push(path);
  }
}
await walk(root);
assert(!files.some(path=>/(^|\/)(\.env(?:\.|$)|\.vercel|\.gitmodules|project\.json|vercel\.json)/.test(relative(root,path))), 'Infrastructure or credential configuration must be reviewed separately.');
const additionalForbidden=(process.env.AUDIT_FORBIDDEN || '').split('|').filter(Boolean);
for(const path of files){
  const buffer=await readFile(path),text=buffer.toString('utf8'),name=relative(root,path);
  // Upstream WASM glue includes a virtual /home/web_user path, unrelated to host files.
  const hostPaths=text.replaceAll('/home/web_user','/virtual-runtime');
  assert(!/\/Users\/[^\s"']+|\/home\/[^\s"']+|file:\.\.\//.test(hostPaths),`External local path: ${name}`);
  assert(!/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|\bsk-[A-Za-z0-9]{35,}/.test(text),`Credential pattern: ${name}`);
  for(const forbidden of additionalForbidden)assert(!text.toLowerCase().includes(forbidden.toLowerCase()),`Forbidden identity in ${name}`);
  if(name.endsWith('package-lock.json')){
    const lock=JSON.parse(text);
    for(const pkg of Object.values(lock.packages))assert(!pkg.link && (!pkg.resolved || pkg.resolved.startsWith('https://registry.npmjs.org/')),`Non-registry dependency: ${name}`);
  }
}
for(const page of ['index.html','provador.html']){
  const {document}=parseHTML(await readFile(resolve(root,page),'utf8'));
  for(const element of document.querySelectorAll('[src], [href]')){
    const value=element.getAttribute('src') || element.getAttribute('href');
    if(!value || value.startsWith('#'))continue;
    // Paginas do app web do provotica, fora da demonstracao estatica.
    if(['/lojistas','/termos','/privacidade','/reembolso'].includes(value))continue;
    if(/^https?:/.test(value)){
      assert(value.startsWith('https://wa.me/5551999884374'),`Unapproved external page destination: ${value}`);continue;
    }
    assert(!/^(?:\/|\.\.|[a-z]+:)/i.test(value),`Non-local resource: ${value}`);
    assert((await lstat(resolve(root,value))).isFile(),`Missing local resource: ${value}`);
  }
}
const loadData=async(file)=>JSON.parse((await readFile(resolve(root,file),'utf8')).split(' = ',2)[1].trim().replace(/;$/, ''));
const models=await loadData('assets/models-data.js');
const tryon=await loadData('assets/tryon/data.js');
const manifest=JSON.parse(await readFile(resolve(root,'assets/models/manifest.json'),'utf8'));
assert.deepEqual(Object.keys(models).sort(),['guess','next']);
assert.deepEqual(Object.keys(tryon).sort(),['faceModel','guess','next','wasm']);
for(const id of ['guess','next']){
  const binary=Buffer.from(models[id],'base64');
  assert(binary.equals(await readFile(resolve(root,`assets/models/${id}.glb`))),`Embedded GLB differs: ${id}`);
  assert(Buffer.from(tryon[id],'base64').equals(await readFile(resolve(root,`assets/${id}-frente.png`))),`Embedded frame differs: ${id}`);
  assert.equal(createHash('sha256').update(binary).digest('hex'),manifest[id].sha256,`Existing GLB was changed: ${id}`);
  assert.equal(binary.toString('ascii',0,4),'glTF');
  assert.equal(binary.readUInt32LE(8),binary.length);
  const metadata=JSON.parse(binary.toString('utf8',20,20+binary.readUInt32LE(12)));
  for(const resource of [...(metadata.images || []),...(metadata.buffers || [])]){
    assert(!resource.uri || resource.uri.startsWith('data:'),`External GLB resource: ${id}`);
  }
  for(const forbidden of additionalForbidden)assert(!binary.toString('utf8').toLowerCase().includes(forbidden.toLowerCase()),`Encoded identity in ${id}`);
}
for(const [key,value] of Object.entries(tryon)){
  const decoded=Buffer.from(value,'base64').toString('utf8');
  for(const forbidden of additionalForbidden)assert(!decoded.toLowerCase().includes(forbidden.toLowerCase()),`Encoded identity in ${key}`);
}
console.log(`PASS: ${files.length} files, local links, independent packages, decoded resources and unchanged existing GLBs.`);
