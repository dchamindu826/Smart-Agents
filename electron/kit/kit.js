// Design kit helpers. Applied automatically to elements with these data attributes:
//   data-extrude="depth,color[,angleDeg]"   solid 3D extruded text (posters like 'AGRI 2027')
//   data-long-shadow="length,color"        flat long shadow
//   data-network="nodes,color,seed"        plexus network lines/dots (tech look) - on a positioned container
//   data-counter="from,to,start,dur"       animated number (motion)
// Motion: write normal CSS @keyframes / transitions. The renderer seeks ALL animations to each frame time,
// so output is frame-accurate. For JS-driven effects define window.onFrame = (t) => {...} (t in seconds).
(function(){
  function rng(seed){let s=seed>>>0||1;return()=> (s=(s*1664525+1013904223)>>>0)/4294967296}
  function shade(hex,amt){const n=parseInt(hex.slice(1),16);let r=n>>16,g=n>>8&255,b=n&255;
    r=Math.max(0,Math.min(255,r+amt));g=Math.max(0,Math.min(255,g+amt));b=Math.max(0,Math.min(255,b+amt));
    return `rgb(${r},${g},${b})`}
  window.Kit={
    extrude(el,depth,color,angle){const a=(angle??135)*Math.PI/180,dx=Math.cos(a),dy=Math.sin(a);const s=[];
      for(let i=1;i<=depth;i++)s.push(`${(dx*i).toFixed(2)}px ${(dy*i).toFixed(2)}px 0 ${shade(color,-i*2)}`);
      s.push(`${dx*depth+6}px ${dy*depth+14}px 24px rgba(0,0,0,.35)`);el.style.textShadow=s.join(',')},
    longShadow(el,len,color){const s=[];for(let i=1;i<=len;i++)s.push(`${i}px ${i}px 0 ${color}`);el.style.textShadow=s.join(',')},
    network(el,n,color,seed){const r=rng(seed||7),W=el.clientWidth,H=el.clientHeight,p=[];
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width',W);svg.setAttribute('height',H);
      svg.style.position='absolute';svg.style.inset='0';
      for(let i=0;i<n;i++)p.push([r()*W,r()*H]);
      p.forEach((a,i)=>p.forEach((b,j)=>{if(j<=i)return;const d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(d<Math.min(W,H)*.28){
        const l=document.createElementNS(svg.namespaceURI,'line');l.setAttribute('x1',a[0]);l.setAttribute('y1',a[1]);
        l.setAttribute('x2',b[0]);l.setAttribute('y2',b[1]);l.setAttribute('stroke',color);l.setAttribute('stroke-opacity',(1-d/(Math.min(W,H)*.28))*.6);
        svg.appendChild(l)}}));
      p.forEach(a=>{const c=document.createElementNS(svg.namespaceURI,'circle');c.setAttribute('cx',a[0]);c.setAttribute('cy',a[1]);
        c.setAttribute('r',2+r()*3);c.setAttribute('fill',color);svg.appendChild(c)});el.prepend(svg)},
    counters:[],
  };
  function init(){
    document.querySelectorAll('[data-extrude]').forEach(el=>{const[d,c,a]=el.dataset.extrude.split(',');
      if(el.classList.contains('grad-text')){
        // gradient fill is transparent, so the extrusion lives on a back copy and the gradient on a front copy
        const txt=el.innerHTML;el.classList.remove('grad-text');el.style.display='grid';
        el.innerHTML=`<span class="ex-back" style="grid-area:1/1;color:${c.trim()}">${txt}</span><span class="ex-front grad-text" style="grid-area:1/1">${txt}</span>`;
        Kit.extrude(el.firstChild,+d,c.trim(),a?+a:undefined);
      } else Kit.extrude(el,+d,c.trim(),a?+a:undefined)});
    document.querySelectorAll('[data-long-shadow]').forEach(el=>{const[l,c]=el.dataset.longShadow.split(',');Kit.longShadow(el,+l,c.trim())});
    document.querySelectorAll('[data-network]').forEach(el=>{const[n,c,s]=el.dataset.network.split(',');Kit.network(el,+n,c.trim(),+(s||7))});
    document.querySelectorAll('[data-counter]').forEach(el=>{const[f,t,s,d]=el.dataset.counter.split(',').map(Number);Kit.counters.push({el,f,t,s,d})});
  }
  // ---- sound sync: elements with data-sfx="whoosh pop" play those sounds when their first animation starts.
  //      data-sfx-at="2.4" overrides the time; window.SFX_CUES=[{t,sfx}] adds manual cues.
  window.__cues=function(){
    const cues=[];
    document.querySelectorAll('[data-sfx]').forEach(el=>{
      let t=0;const an=el.getAnimations();
      if(an.length)t=Math.min(...an.map(a=>(a.effect.getTiming().delay||0)/1000));
      if(el.dataset.sfxAt)t=+el.dataset.sfxAt;
      el.dataset.sfx.split(/\s+/).filter(Boolean).forEach(n=>cues.push({t,sfx:n,offset:+(el.dataset.sfxOffset||0)}));
    });
    (window.SFX_CUES||[]).forEach(c=>cues.push(c));
    return cues.sort((a,b)=>a.t-b.t);
  };
  // ---- captions: any element with class "captions" shows the current voice-over line, active word highlighted.
  let CAP=[];
  window.__setCaptions=function(words){CAP=words||[]};
  function drawCaptions(t){
    const els=document.querySelectorAll('.captions');if(!els.length||!CAP.length)return;
    const cur=CAP.filter(w=>w.s<=t+0.05&&t<=w.e+0.6);const line=cur.length?cur[cur.length-1].line:null;
    const html=line===null?'':CAP.filter(w=>w.line===line).map(w=>
      `<span class="${w.s<=t&&t<w.e+0.05?'on':(w.s<=t?'said':'')}">${w.w}</span>`).join(' ');
    els.forEach(e=>e.innerHTML=html);
  }
  // Called by the renderer for every frame.
  // <video data-start="2" data-rate="1"> clips are seeked exactly per frame (muted; audio comes from the mixer).
  window.__seek=function(t){
    drawCaptions(t);
    const vids=[...document.querySelectorAll('video')];
    const waits=vids.map(v=>{v.muted=true;v.pause();const st=+(v.dataset.start||0),rate=+(v.dataset.rate||1);
      const target=Math.max(0,(t-st)*rate);const d=v.duration||1e9;
      const tt=v.loop?target%d:Math.min(target,d-0.04);
      if(Math.abs(v.currentTime-tt)<0.001&&v.readyState>=2)return Promise.resolve();
      return new Promise(res=>{const done=()=>{v.removeEventListener('seeked',done);res()};
        v.addEventListener('seeked',done);v.currentTime=tt;setTimeout(res,3000)})});
    document.getAnimations().forEach(a=>{a.pause();a.currentTime=t*1000});
    Kit.counters.forEach(c=>{const k=Math.min(1,Math.max(0,(t-c.s)/c.d));const e=1-Math.pow(1-k,3);
      c.el.textContent=Math.round(c.f+(c.t-c.f)*e).toLocaleString()});
    if(window.onFrame)window.onFrame(t);
    return Promise.all(waits);
  };
  const vidsReady=()=>Promise.all([...document.querySelectorAll('video')].map(v=>v.readyState>=2?1:
    new Promise(r=>{v.addEventListener('loadeddata',r,{once:true});v.preload='auto';v.load();setTimeout(r,8000)})));
  window.__ready=document.fonts.ready.then(vidsReady).then(()=>{init();return true});
})();
