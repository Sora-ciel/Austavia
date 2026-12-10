(async () => {
  const out = {};
  try {
    const N = Number(window.__N || 40);
    async function pic(i){const w=4000,h=3000;const cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');
      for(let k=0;k<1500;k++){x.fillStyle=`hsl(${(i*37+Math.random()*60)%360},100%,${35+Math.random()*25}%)`;x.fillRect(Math.random()*w,Math.random()*h,40+Math.random()*300,40+Math.random()*300);}
      const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',0.92));return new File([b],'p'+i+'.jpg',{type:'image/jpeg'});}
    const files=[];for(let i=0;i<N;i++) files.push(await pic(i));
    out.bytes = files.reduce((s,f)=>s+f.size,0);
    const dt=new DataTransfer();files.forEach(f=>dt.items.add(f));
    const t=document.querySelector('.canvas');const r=t.getBoundingClientRect();
    for(const e of ['dragenter','dragover','drop']) t.dispatchEvent(new DragEvent(e,{bubbles:true,cancelable:true,dataTransfer:dt,clientX:r.left+200,clientY:r.top+200}));
    await new Promise(r=>setTimeout(r,3000));
    document.querySelector('.picture-size-bar button')?.click();
    await new Promise(r=>setTimeout(r,40000));
    out.imgs = document.querySelectorAll('.media-container img').length;
    out.copies = [...document.querySelectorAll('.media-container img')].filter(i=>i.naturalWidth<4000).length;
    const sc = t; sc.scrollTop = 0; await new Promise(r=>setTimeout(r,500));
    out.scrollH = sc.scrollHeight;
    document.title = 'SCROLL';
    await new Promise(r=>setTimeout(r,300));
    for (let pass=0; pass<4; pass++) {
      const down = pass%2===0;
      for (let k=0;k<120;k++){ sc.scrollTop += down?60:-60; await new Promise(r=>requestAnimationFrame(r)); }
    }
  } catch (e) { out.err = String(e); }
  document.title = 'R:' + JSON.stringify(out);
})();
