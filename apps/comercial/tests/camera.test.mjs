import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from '../source/tryon/node_modules/esbuild/lib/main.js';
const source=await readFile(new URL('../../../packages/tryon/src/camera.ts',import.meta.url),'utf8');
const {code}=await transform(source,{loader:'ts',format:'esm'});
const {acquireCamera,cameraErrorMessage,errorName}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

test('recusa preserva o erro e não solicita permissão novamente',async()=>{
 let calls=0;const denied={name:'NotAllowedError'};
 await assert.rejects(acquireCamera({getUserMedia:async()=>{calls++;throw denied;}}),error=>error===denied);
 assert.equal(calls,1);
 assert.match(cameraErrorMessage(denied,'request',true),/bloqueou/);
});
test('erro de preferência tenta qualquer câmera, sem áudio',async()=>{
 const calls=[];const stream={};
 const result=await acquireCamera({getUserMedia:async constraints=>{
  calls.push(constraints);if(calls.length===1)throw {name:'OverconstrainedError'};return stream;
 }});
 assert.equal(result,stream);assert.deepEqual(calls[1],{video:true,audio:false});
});
test('falhas de dispositivo, vídeo e detector geram orientações distintas',()=>{
 assert.match(cameraErrorMessage({name:'NotFoundError'},'request',true),/Nenhuma câmera/);
 assert.match(cameraErrorMessage({name:'NotReadableError'},'request',true),/Feche outros aplicativos/);
 assert.match(cameraErrorMessage({name:'NotAllowedError'},'playback',true),/não iniciou o vídeo/);
 assert.match(cameraErrorMessage(new Error('WASM'),'detector',true),/detecção facial/);
 assert.match(cameraErrorMessage({name:'CameraUnavailableError'},'request',true),/não disponibiliza/);
 assert.match(cameraErrorMessage(undefined,'request',false),/HTTPS/);
 assert.equal(errorName({name:'NotAllowedError'}),'NotAllowedError');
});
