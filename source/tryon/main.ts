import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { extractFaceAnchors } from './anchors';
import { computePlacement } from './placement';
import { acquireCamera, cameraErrorMessage, type CameraStage } from './camera';
import type { FaceAnchors, Frame } from './contracts';

declare global {
  interface Window { PROVADOR_TRYON_ASSETS: Record<string, string>; }
}
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas=byId<HTMLCanvasElement>('tryon-canvas');
const context=canvas.getContext('2d')!;
const video=byId<HTMLVideoElement>('tryon-video');
const input=byId<HTMLInputElement>('photo-input');
const status=byId('tryon-status');
const photoButton=byId<HTMLButtonElement>('choose-photo');
const cameraButton=byId<HTMLButtonElement>('start-camera');
const stopButton=byId<HTMLButtonElement>('stop-camera');
const saveButton=byId<HTMLButtonElement>('save-photo');
const size=byId<HTMLInputElement>('tryon-size');
const height=byId<HTMLInputElement>('tryon-height');
const frames:Record<string,Frame>={
  guess:{code:'guess',name:'Guess GU2827 052',widthMm:134,frontWidthMm:134,anchorY:.5},
  next:{code:'next',name:'NEXT redondo preto',widthMm:136,frontWidthMm:136,anchorY:.5}
};
let selected='guess';
let detector:FaceLandmarker|null=null;
let detectorPromise:Promise<FaceLandmarker>|null=null;
let detectorMode:'IMAGE'|'VIDEO'='IMAGE';
let source:HTMLImageElement|HTMLVideoElement|null=null;
let anchors:FaceAnchors|null=null;
let stream:MediaStream|null=null;
let animation=0;
let version=0;
let lastVideoTime=-1;
let lastInference=0;
const urls:string[]=[];
const pictures=new Map<string,Promise<HTMLCanvasElement>>();
const decode=(value:string)=>{
  const text=atob(value);const bytes=new Uint8Array(text.length);
  for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);
  return bytes;
};
function message(text:string,error=false){status.textContent=text;status.classList.toggle('tryon-error',error);}
function busy(value:boolean){photoButton.disabled=value;cameraButton.disabled=value;}
async function getDetector(mode:'IMAGE'|'VIDEO'){
  if(!detectorPromise){
    message('Preparando a prova virtual no seu aparelho…');
    detectorPromise=(async()=>{
      const binary=decode(window.PROVADOR_TRYON_ASSETS.wasm);
      const wasmURL=URL.createObjectURL(new Blob([binary],{type:'application/wasm'}));urls.push(wasmURL);
      const fileset={wasmLoaderPath:new URL('assets/tryon/vision-wasm.js',document.baseURI).href,wasmBinaryPath:wasmURL};
      const instance=await FaceLandmarker.createFromOptions(fileset,{
        baseOptions:{modelAssetBuffer:decode(window.PROVADOR_TRYON_ASSETS.faceModel),delegate:'CPU'},
        runningMode:'IMAGE',numFaces:1,minFaceDetectionConfidence:.5,minFacePresenceConfidence:.5,minTrackingConfidence:.5
      });
      detector=instance;return instance;
    })().catch(error=>{detectorPromise=null;throw error;});
  }
  const instance=await detectorPromise;
  if(detectorMode!==mode){await instance.setOptions({runningMode:mode});detectorMode=mode;}
  return instance;
}
function imageFromURL(url:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{
  const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Não foi possível abrir essa imagem. Use JPG, PNG ou WebP.'));image.src=url;
});}
function frameImage(id:string){
  if(!pictures.has(id))pictures.set(id,(async()=>{
    const image=await imageFromURL(`data:image/png;base64,${window.PROVADOR_TRYON_ASSETS[id]}`);
    const buffer=document.createElement('canvas');buffer.width=image.naturalWidth;buffer.height=image.naturalHeight;
    const ctx=buffer.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(image,0,0);
    const data=ctx.getImageData(0,0,buffer.width,buffer.height).data;
    let left=buffer.width,right=-1,top=buffer.height,bottom=-1;
    for(let y=0;y<buffer.height;y++)for(let x=0;x<buffer.width;x++)if(data[(y*buffer.width+x)*4+3]>20){
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    if(right<left)throw new Error('Imagem de armação inválida.');
    const cropped=document.createElement('canvas');cropped.width=right-left+1;cropped.height=bottom-top+1;
    cropped.getContext('2d')!.drawImage(buffer,left,top,cropped.width,cropped.height,0,0,cropped.width,cropped.height);
    return cropped;
  })());
  return pictures.get(id)!;
}
async function draw(){
  if(!source)return;
  const id=selected;const picture=await frameImage(id);if(id!==selected||!source)return;
  const w=source instanceof HTMLVideoElement?source.videoWidth:source.naturalWidth;
  const h=source instanceof HTMLVideoElement?source.videoHeight:source.naturalHeight;
  if(!w||!h)return;
  const scale=Math.min(1,1280/Math.max(w,h));
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  context.drawImage(source,0,0,canvas.width,canvas.height);
  if(anchors){
    const p=computePlacement(anchors,frames[id]);
    const width=p.widthPx*1.07*(Number(size.value)/100)*scale;
    const frameHeight=width*picture.height/picture.width;
    context.save();
    context.translate(p.center.x*scale,(p.center.y+p.widthPx*Number(height.value)/300)*scale);
    context.rotate(p.rollRad);context.drawImage(picture,-width/2,-frameHeight/2,width,frameHeight);context.restore();
    canvas.dataset.frame=id;canvas.dataset.face='detected';
  }else{delete canvas.dataset.face;}
  canvas.hidden=false;byId('tryon-empty').hidden=true;
}
function stopCamera(announce=true){
  version++;cancelAnimationFrame(animation);animation=0;
  if(stream)stream.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;
  cameraButton.hidden=false;stopButton.hidden=true;
  if(source instanceof HTMLVideoElement){source=null;anchors=null;canvas.hidden=true;byId('tryon-empty').hidden=false;saveButton.hidden=true;}
  if(announce)message('Câmera encerrada. Você pode escolher uma foto ou iniciar novamente.');
}
async function processPhoto(file:File){
  stopCamera(false);const current=++version;busy(true);saveButton.hidden=true;
  const objectURL=URL.createObjectURL(file);
  try{
    const image=await imageFromURL(objectURL);
    if(current!==version)return;
    const engine=await getDetector('IMAGE');if(current!==version)return;
    const longest=Math.max(image.naturalWidth,image.naturalHeight);
    let prepared:HTMLImageElement|HTMLCanvasElement=image;
    if(longest>1280){
      const reduced=document.createElement('canvas');const ratio=1280/longest;
      reduced.width=Math.round(image.naturalWidth*ratio);reduced.height=Math.round(image.naturalHeight*ratio);
      reduced.getContext('2d')!.drawImage(image,0,0,reduced.width,reduced.height);prepared=reduced;
    }
    const result=engine.detect(prepared);if(current!==version)return;
    source=image;
    anchors=result.faceLandmarks[0]?extractFaceAnchors(result.faceLandmarks[0],image.naturalWidth,image.naturalHeight):null;
    await draw();
    if(!anchors){message('Não encontramos um rosto. Escolha uma foto de frente e com boa iluminação.',true);return;}
    saveButton.hidden=false;message('Pronto. Alterne as armações ou ajuste a visualização. Sua foto fica neste aparelho.');
    document.dispatchEvent(new CustomEvent('provador:photo-ready',{detail:{frame:selected,faceDetected:true}}));
  }catch(error){
    console.error('Prova por foto:',error);
    message(error instanceof Error&&error.message.startsWith('Não foi')?error.message:'Não foi possível preparar a prova. Tente novamente ou escolha outra foto.',true);
  }finally{URL.revokeObjectURL(objectURL);if(current===version)busy(false);}
}
async function startCamera(){
  stopCamera(false);const current=++version;busy(true);saveButton.hidden=true;
  let stage:CameraStage='request';
  message('Aguardando acesso à câmera. Permita o acesso quando o navegador solicitar.');
  try{
    if(!navigator.mediaDevices?.getUserMedia){
      const error=new Error('Câmera indisponível neste navegador');error.name='CameraUnavailableError';throw error;
    }
    const acquired=await acquireCamera(navigator.mediaDevices);
    if(current!==version){acquired.getTracks().forEach(track=>track.stop());return;}
    stream=acquired;video.srcObject=acquired;stage='playback';await video.play();
    if(current!==version)return;
    stage='detector';
    message('Câmera aberta. Preparando a prova virtual…');
    const engine=await getDetector('VIDEO');if(current!==version)return;
    await Promise.all([frameImage('guess'),frameImage('next')]);
    source=video;cameraButton.hidden=true;stopButton.hidden=false;lastVideoTime=-1;lastInference=0;
    const tick=async(now:number)=>{
      if(current!==version||!stream)return;
      try{
        if(video.readyState>=2&&video.currentTime!==lastVideoTime&&now-lastInference>80){
          lastVideoTime=video.currentTime;lastInference=now;
          const result=engine.detectForVideo(video,now);
          anchors=result.faceLandmarks[0]?extractFaceAnchors(result.faceLandmarks[0],video.videoWidth,video.videoHeight):null;
          await draw();message(anchors?'Prova ao vivo. Olhe de frente para a câmera.':'Posicione seu rosto de frente e em boa iluminação.');
        }
      }catch(error){console.error('Prova ao vivo:',error);stopCamera(false);message('A câmera foi encerrada. Você ainda pode testar com uma foto.',true);return;}
      animation=requestAnimationFrame(tick);
    };
    animation=requestAnimationFrame(tick);
  }catch(error){
    if(current!==version)return;
    console.error('Inicialização da câmera:',stage,error);
    stopCamera(false);
    message(cameraErrorMessage(error,stage,window.isSecureContext),true);
  }finally{busy(false);}
}
photoButton.addEventListener('click',()=>input.click());
input.addEventListener('change',()=>{const file=input.files?.[0];if(file)void processPhoto(file);input.value='';});
cameraButton.addEventListener('click',()=>void startCamera());
stopButton.addEventListener('click',()=>stopCamera());
document.querySelectorAll<HTMLButtonElement>('[data-tryon-frame]').forEach(button=>button.addEventListener('click',()=>{
  selected=button.dataset.tryonFrame!;
  document.querySelectorAll('[data-tryon-frame]').forEach(option=>{const active=option===button;option.classList.toggle('selected',active);option.setAttribute('aria-pressed',String(active));});
  void draw();
}));
size.addEventListener('input',()=>void draw());height.addEventListener('input',()=>void draw());
byId('reset-adjustments').addEventListener('click',()=>{size.value='100';height.value='0';void draw();});
saveButton.addEventListener('click',()=>{
  try{const link=document.createElement('a');link.download='minha-prova-virtual.png';link.href=canvas.toDataURL('image/png');link.click();}
  catch{message('Não foi possível salvar esta imagem neste navegador.',true);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream)stopCamera();});
window.addEventListener('pagehide',event=>{
  stopCamera(false);if(event.persisted)return;
  detector?.close();urls.forEach(url=>URL.revokeObjectURL(url));
});
