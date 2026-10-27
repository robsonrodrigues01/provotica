(() => {
  const send=async value=>fetch('/__report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const wait=async(predicate,limit=30000)=>{
    const start=performance.now();while(!predicate() && performance.now()-start<limit)await delay(100);return !!predicate();
  };
  const capture=async(blob,id)=>{
    const image=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});
    await send({type:'capture',id,image});
  };
  window.addEventListener('error',e=>void send({type:'error',message:e.message}));
  window.addEventListener('unhandledrejection',e=>void send({type:'error',message:String(e.reason)}));
  window.addEventListener('load',async()=>{
    try{
      if(document.querySelector('model-viewer')){
        document.querySelector('#armacoes').scrollIntoView();
        const viewers=[...document.querySelectorAll('model-viewer')];
        const loaded=await wait(()=>viewers.every(viewer=>viewer.loaded));
        await send({type:'models',loaded,models:viewers.map(v=>({id:v.dataset.model,loaded:v.loaded,hidden:v.hidden}))});
        if(loaded)for(const viewer of viewers){
          const before=viewer.turntableRotation;await delay(800);
          const rotated=Math.abs(viewer.turntableRotation-before)>.01;
          const button=document.querySelector(`[data-rotate="${viewer.id}"]`);
          button.click();await delay(100);const paused=viewer.turntableRotation;await delay(500);
          const stopped=Math.abs(viewer.turntableRotation-paused)<.01;
          button.click();await delay(500);
          await send({type:'rotation',id:viewer.dataset.model,rotated,stopped,resumed:Math.abs(viewer.turntableRotation-paused)>.01});
          await capture(await viewer.toBlob({mimeType:'image/png',idealAspect:true}),viewer.dataset.model);
        }
        document.querySelector('[data-frame="next"]').click();
        await send({type:'landing',switched:document.querySelector('#frame-name').textContent==='NEXT redondo preto',localButtons:[...document.querySelectorAll('[data-tryon]')].every(a=>a.getAttribute('href')==='provador.html')});
        await send({type:'complete',page:'landing'});return;
      }
      const blob=await(await fetch('assets/experiencia.webp')).blob();
      const transfer=new DataTransfer();transfer.items.add(new File([blob],'portrait.webp',{type:'image/webp'}));
      const input=document.querySelector('#photo-input');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      const canvas=document.querySelector('#tryon-canvas');
      const detected=await wait(()=>canvas.dataset.face==='detected');
      await send({type:'photo',detected,frame:canvas.dataset.frame,width:canvas.width,height:canvas.height,saveAvailable:!document.querySelector('#save-photo').hidden,status:document.querySelector('#tryon-status').textContent});
      if(detected){
        await capture(await new Promise(resolve=>canvas.toBlob(resolve)), 'photo-guess');
        document.querySelector('[data-tryon-frame="next"]').click();await wait(()=>canvas.dataset.frame==='next',3000);
        await send({type:'photo-switch',switched:canvas.dataset.frame==='next',selected:document.querySelector('[data-tryon-frame="next"]').getAttribute('aria-pressed')==='true'});
        await capture(await new Promise(resolve=>canvas.toBlob(resolve)),'photo-next');
      }
      if(navigator.mediaDevices){
        const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('Synthetic refusal','NotAllowedError'));
        document.querySelector('#start-camera').click();await wait(()=>!document.querySelector('#start-camera').disabled,3000);
        const refusalStatus=document.querySelector('#tryon-status').textContent;
        await send({type:'camera-refusal',explained:/recus|bloque/i.test(refusalStatus),status:refusalStatus,retryAvailable:!document.querySelector('#start-camera').disabled});
        const image=await createImageBitmap(blob),movie=document.createElement('canvas');movie.width=960;movie.height=1200;
        const ctx=movie.getContext('2d');ctx.drawImage(image,0,0,960,1200);
        const interval=setInterval(()=>ctx.drawImage(image,0,0,960,1200),80);
        const synthetic=movie.captureStream(12);
        navigator.mediaDevices.getUserMedia=async()=>synthetic;
        document.querySelector('#start-camera').click();
        const live=await wait(()=>!document.querySelector('#stop-camera').hidden && canvas.dataset.face==='detected',15000);
        await send({type:'synthetic-video',live,frame:canvas.dataset.frame});
        document.querySelector('#stop-camera').click();clearInterval(interval);image.close();
        await send({type:'camera-stop',tracksStopped:synthetic.getTracks().every(track=>track.readyState==='ended')});
        navigator.mediaDevices.getUserMedia=original;
      }
      await send({type:'complete',page:'tryon'});
    }catch(error){await send({type:'error',message:String(error)});}
  });
})();
