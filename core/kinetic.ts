// Kinetic engine: voice-synced, beat-per-line motion video (the "Katana style").
// A script line = one beat. Each beat type is a designer-made shot; the per-frame runtime adds motion blur
// smears, glitch, camera shake/punch, colour flips, lip-sync and sound cues. Agents only write the script.

export interface KLine {
  beat: string; text: string; sub?: string; value?: string; items?: string[]; src?: string;
  bg?: "dark" | "light" | "accent"; sfx?: string; say?: string;
}
export interface KBeat extends KLine { s: number; d: number; words: { w: string; s: number }[] }
export interface KPalette { bg: string; light: string; a1: string; a2: string }
export interface KBrand { name: string; phone?: string; website?: string; logo?: string }

export const BEATS: [string, string][] = [
  ["slam", "big line(s) slam in with motion blur. Hooks, single punches. text may use | for 2 lines"],
  ["slide", "2 lines (split with |) whip in from opposite sides with glitch. 'NO | WAY.'"],
  ["stack", "each word on its own line, slams on the spoken word, background flips per word. 'Every. Single. Month.'"],
  ["flip", "one word at a time full screen, colour flip per word. Taglines: 'Automate. Innovate. Elevate.'"],
  ["stretch", "small lead-in + last word stretches and snaps. 'You're still doing PAYROLL'"],
  ["question", "line + giant ? swinging in. Questions that hurt."],
  ["stamp", "line + last word stamped like a rubber stamp. 'Late EPF'"],
  ["glitch", "violent shake + RGB glitch. Pain, chaos, errors"],
  ["whisper", "small spaced words + light streak. A pause before the turn: 'What if...'"],
  ["prompt", "a UI prompt box types the text, cursor clicks send. Show the product doing it"],
  ["checklist", "items (list) tick in one by one. Features. Give items:[...]"],
  ["timer", "a counter runs to value (e.g. '05:00', '90%', '24/7') then text stamps. Proof"],
  ["reveal", "light streak sweeps, product/brand name glows in. sub = small line above. The big reveal"],
  ["logo", "brand mark pops + name. 'By LUMI'"],
  ["cta", "button with text + phone below. sub = small line above"],
  ["grid", "spreadsheet/paperwork grid fills behind the text. Old manual way"],
  ["footage", "full-screen video/photo (src: assets/...) with Ken Burns + text. Real-world moments"],
  ["character", "the mascot (or src image) talks with lip-sync, text as caption. Friendly explainer moments"],
  ["endcard", "brand + website. Added automatically at the end"],
];

const SINHALA = /[඀-෿]/;
export const plainSay = (l: KLine) => l.say ?? (l.items?.length ? [l.text, ...l.items].filter(Boolean).join(". ") : l.text).replace(/[*|]/g, " ").replace(/\s+/g, " ").trim();

/** Words with estimated start times inside a beat (weighted by length). */
export function timeWords(text: string, s: number, d: number) {
  const words = text.replace(/\|/g, " ").split(/\s+/).filter(Boolean);
  const wt = words.map((w) => w.replace(/[^\p{L}\p{N}]/gu, "").length + 1.5);
  const tot = wt.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return words.map((w, k) => { const r = { w, s: +(s + (acc / tot) * d).toFixed(3) }; acc += wt[k]; return r; });
}

/** Lay out beats on a timeline. durations[i] = voice length of line i (or an estimate). */
export function scheduleBeats(lines: KLine[], durations: number[]) {
  let t = 0.3;
  const beats: KBeat[] = lines.map((l, i) => {
    const d = durations[i];
    const b: KBeat = { ...l, s: +t.toFixed(3), d, words: timeWords(l.say ?? l.text, t, d) };
    const next = lines[i + 1]?.beat;
    t += d + (next === "reveal" ? 0.45 : next === "cta" || l.beat === "whisper" ? 0.3 : 0.12);
    return b;
  });
  if (beats[beats.length - 1]?.beat !== "endcard") beats.push({ beat: "endcard", text: "", s: +t.toFixed(3), d: 1.8, words: [] });
  const last = beats[beats.length - 1];
  return { beats, duration: +(last.s + Math.max(last.d, 1.8) + 0.2).toFixed(2) };
}
export const estimateDuration = (l: KLine) => Math.max(0.55, plainSay(l).length * 0.062 + 0.25);

export function buildKinetic(o: { beats: KBeat[]; duration: number; palette: KPalette; brand: KBrand; amp?: number[]; sfx?: { t: number; file: string }[]; font?: string; fontCss?: string }) {
  const si = o.beats.some((b) => SINHALA.test(b.text + (b.items ?? []).join("")));
  const F = o.font ? `"${o.font.replace(/"/g, "")}",` : "";
  return `<style>${o.fontCss ?? ""}
*{margin:0;padding:0;box-sizing:border-box}
#st{position:absolute;inset:0;overflow:hidden;background:${o.palette.bg}}
#cam{position:absolute;inset:-60px;transform-origin:50% 50%}
.bt{position:absolute;inset:60px;display:none;overflow:hidden}
.c{position:absolute;left:0;right:0;text-align:center;white-space:nowrap}
.W{font-family:${F}"Archivo Black","Gemunu Libre";text-transform:uppercase;letter-spacing:-2px;line-height:.95}
.T{font-family:${F}Anton,"Gemunu Libre";text-transform:uppercase;line-height:.92}
.S{font-family:${si ? '"Noto Sans Sinhala",' : ""}Outfit;font-weight:700;text-transform:uppercase;letter-spacing:8px}
#flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
.grain{position:absolute;inset:0;pointer-events:none;opacity:.12;mix-blend-mode:overlay;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence baseFrequency='.85' numOctaves='2'/></filter><rect width='220' height='220' filter='url(%23n)'/></svg>")}
.vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(110% 80% at 50% 50%,transparent 65%,rgba(0,0,0,.3))}
.grid{position:absolute;inset:-200px 0 0 0;background-image:linear-gradient(#0002 2px,transparent 2px),linear-gradient(90deg,#0002 2px,transparent 2px);background-size:180px 64px}
.cell{position:absolute;height:60px;background:color-mix(in srgb,var(--a1) 16%,transparent);border:2px solid color-mix(in srgb,var(--a1) 40%,transparent)}
.box{position:absolute;left:100px;right:100px;top:820px;height:170px;border-radius:34px;background:linear-gradient(180deg,#1b1424,#0f0b16);border:2px solid color-mix(in srgb,var(--a1) 60%,transparent);box-shadow:0 0 80px color-mix(in srgb,var(--a1) 30%,transparent);display:flex;align-items:center;padding:0 160px 0 46px}
.box .tx{font:600 60px ${si ? '"Noto Sans Sinhala",' : ""}Outfit;color:#fff;white-space:nowrap;overflow:hidden}.caret{display:inline-block;width:6px;height:62px;background:var(--a1);vertical-align:middle;margin-left:6px}
.go{position:absolute;right:30px;top:30px;width:110px;height:110px;border-radius:26px;background:linear-gradient(135deg,var(--a1),var(--a2));display:grid;place-items:center;font:900 54px Outfit;color:#fff}
.ptr{position:absolute;width:70px;height:70px}.rip{position:absolute;width:40px;height:40px;border-radius:50%;border:5px solid #fff;opacity:0}
.row{position:absolute;left:100px;right:60px;height:180px;display:flex;align-items:center;gap:36px}
.chk{width:140px;height:140px;border-radius:50%;background:linear-gradient(135deg,var(--a1),var(--a2));display:grid;place-items:center;font:900 84px Outfit;color:#fff;box-shadow:0 0 60px color-mix(in srgb,var(--a1) 55%,transparent);flex:none}
.bar{position:absolute;left:140px;right:140px;top:1060px;height:26px;border-radius:13px;background:#ffffff18;overflow:hidden}.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--a1),var(--a2))}
.streak{position:absolute;left:-200px;right:-200px;height:6px;background:linear-gradient(90deg,transparent,#fff8 30%,#fff 50%,#fff8 70%,transparent);box-shadow:0 0 40px 12px var(--a1),0 0 120px 30px color-mix(in srgb,var(--a1) 40%,transparent)}
.flare{position:absolute;left:90px;top:520px;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--a1) 40%,transparent),transparent 60%)}
.btn{position:absolute;left:80px;right:80px;top:800px;height:220px;border-radius:110px;background:#fff;display:grid;place-items:center;font:900 64px "Archivo Black","Gemunu Libre";color:var(--a1);text-transform:uppercase;white-space:nowrap;box-shadow:0 30px 80px #0006}
.mark{position:absolute;left:50%;width:240px;height:240px;margin-left:-120px;border-radius:56px;object-fit:contain}
.media{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,transparent 35%,rgba(0,0,0,.85) 80%)}
.bub{position:absolute;left:60px;right:60px;top:240px;padding:46px 50px;border-radius:48px;background:#fff;color:#111;font:800 86px/1.12 ${si ? '"Noto Sans Sinhala",' : ""}Outfit;text-align:center;white-space:normal;box-shadow:0 30px 70px #0006}
.bub:after{content:"";position:absolute;left:50%;bottom:-30px;margin-left:-30px;border:30px solid transparent;border-top-color:#fff;border-bottom:0}
</style>
<div id="st" style="--a1:${o.palette.a1};--a2:${o.palette.a2}"><div id="cam"></div><div id="flash"></div><div class="grain"></div><div class="vig"></div></div>
<script>
const B=${JSON.stringify(o.beats)},DUR=${o.duration},PAL=${JSON.stringify(o.palette)},BR=${JSON.stringify(o.brand)},AMP=${JSON.stringify((o.amp ?? []).map((x) => +x.toFixed(2)))};
const EXTRA_SFX=${JSON.stringify(o.sfx ?? [])};
${RUNTIME}
</script>`;
}

// The per-frame runtime (plain JS, runs inside the render window).
const RUNTIME = String.raw`
const $=id=>document.getElementById(id),cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const oX=x=>x>=1?1:1-Math.pow(2,-10*x),oB=x=>{const c=2.2;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
const rnd=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;');
const BG={dark:PAL.bg,light:PAL.light,accent:PAL.a1};
const INK={dark:'#f6f5f2',light:'#0b0b0f',accent:'#ffffff'},HI={dark:PAL.a1,light:PAL.a1,accent:'#0b0b0f'};
const ROT=['dark','accent','dark','light'];
const amp=t=>AMP.length?AMP[Math.min(AMP.length-1,Math.max(0,Math.floor(t*30)))]||0:0;
// *word* -> accent, | -> line break
function rich(t,tone){return esc(t).replace(/\*([^*]+)\*/g,'<span style="color:'+HI[tone]+'">$1</span>').replace(/\s*\|\s*/g,'<br>')}
function smear(el,vx,vy,col){const v=Math.hypot(vx,vy),L=Math.min(520,v*0.022);if(L<3){el.style.textShadow='';return}
 const n=10,ux=-vx/v,uy=-vy/v,o=[];for(let i=1;i<=n;i++){const d=L*i/n;o.push((ux*d).toFixed(1)+'px '+(uy*d).toFixed(1)+'px '+(i*1.5).toFixed(1)+'px '+col+Math.round(255*0.42*(1-i/(n+1))).toString(16).padStart(2,'0'))}el.style.textShadow=o.join(',')}
const rgb=(el,a)=>el.style.textShadow=a>0.5?(-a)+'px 0 #00e5ff,'+a+'px 0 #ff2d7a':'';
function slam(el,lt,from,dur){const k=cl(lt/dur),s=from+(1-from)*oX(k),v=(from-1)*10*Math.pow(2,-10*k);
 el.style.transform='scale('+s.toFixed(4)+')';el.style.filter=v>0.4?'blur('+Math.min(14,v*3).toFixed(1)+'px)':'';el.style.opacity=lt<0?0:1}
function slide(el,lt,dx,dy,dur,col,extra){const k=cl(lt/dur),e=oX(k),f=10*Math.log(2)*Math.pow(2,-10*k)/dur;
 el.style.transform='translate('+(dx*(1-e)).toFixed(1)+'px,'+(dy*(1-e)).toFixed(1)+'px)'+(extra||'');el.style.opacity=lt<0?0:1;smear(el,k<1?dx*f:0,k<1?dy*f:0,col)}
const IMP=[],FL=[];window.SFX_CUES=[];const C=(t,s)=>window.SFX_CUES.push({t:+Math.max(0,t).toFixed(3),sfx:s});
EXTRA_SFX.forEach(x=>C(x.t,'file:'+x.file));
const cam=$('cam');let ri=0;
const end=i=>i+1<B.length?B[i+1].s-0.04:DUR+1;
const lines=t=>String(t||'').split('|').map(x=>x.trim()).filter(Boolean);
function el(h){const d=document.createElement('div');d.innerHTML=h;return d.firstElementChild}
function fitTag(e,mx){e.dataset.fit=mx;return e}
// ---------- build scenes
B.forEach((b,i)=>{
 const tone=b.bg||(b.beat==='reveal'||b.beat==='logo'||b.beat==='endcard'||b.beat==='prompt'||b.beat==='character'?'dark':b.beat==='cta'?'accent':b.beat==='grid'?'light':ROT[ri++%ROT.length]);
 b.tone=tone;const sc=document.createElement('div');sc.className='bt';sc.style.background=tone==='dark'&&(b.beat==='prompt'||b.beat==='character')?'radial-gradient(80% 60% at 50% 50%,'+PAL.a2+'33,'+PAL.bg+')':BG[tone];
 const ink=INK[tone],L=lines(b.text);b.el={};const add=(k,h)=>{const e=el(h);sc.appendChild(e);b.el[k]=e;return e};
 const big=(k,txt,top,mx,cls)=>fitTag(add(k,'<div class="c '+(cls||'W')+'" style="top:'+top+'px;font-size:'+mx+'px;color:'+ink+'">'+rich(txt,tone)+'</div>'),mx);
 const small=(k,txt,top,sz)=>add(k,'<div class="c S" style="top:'+top+'px;font-size:'+(sz||56)+'px;color:'+(tone==='accent'?'#fff':ink)+';opacity:.85">'+esc(txt)+'</div>');
 switch(b.beat){
  case 'slide':L.slice(0,2).forEach((x,k)=>big('l'+k,x,k?930:620,330));if(L.length<2)big('l1','',930,330);break;
  case 'stack':b.words.slice(0,4).forEach((w,k,a)=>fitTag(add('w'+k,'<div class="c T" style="top:'+(960-a.length*175+k*350)+'px;font-size:370px">'+esc(w.w)+'</div>'),370));break;
  case 'flip':big('w','',760,420);break;
  case 'stretch':{const ws=b.text.split(/\s+/);small('sub',b.sub||ws.slice(0,-1).join(' '),600,64);big('big',b.sub?b.text:ws[ws.length-1],720,420,'T');break}
  case 'question':add('q','<div class="c W" style="top:300px;font-size:1250px;line-height:1;color:'+(tone==='accent'?'#0b0b0f':PAL.a1)+'">?</div>');big('t',b.text.replace(/\?$/,''),780,300);break;
  case 'stamp':{const ws=b.text.split(/\s+/);big('a',ws.slice(0,-1).join(' ')||b.text,560,380);
   add('b','<div class="c" style="top:900px"><span class="W" style="display:inline-block;font-size:220px;color:'+(tone==='dark'?PAL.bg:PAL.a1)+';background:'+(tone==='dark'?PAL.a1:'#0b0b0f')+';padding:20px 50px 0;border-radius:24px;transform:rotate(-6deg)">'+esc(ws.length>1?ws[ws.length-1]:'!')+'</span></div>');break}
  case 'glitch':big('t',L.join('|'),700,300);break;
  case 'whisper':add('s','<div class="streak" style="top:1000px"></div>');small('t',b.text,880,100);break;
  case 'prompt':small('sub',b.sub||BR.name,640,34);add('box','<div class="box"><span class="tx"><span></span><span class="caret"></span></span><div class="go">→</div></div>');
   add('p','<svg class="ptr" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#000" stroke-width="1.2"/></svg>');add('r','<div class="rip"></div>');break;
  case 'checklist':small('sub',b.text,330,56);(b.items||[]).slice(0,4).forEach((x,k)=>{const r=add('r'+k,'<div class="row" style="top:'+(540+k*250)+'px"><div class="chk">✓</div><span class="W" style="font-size:130px;color:'+ink+'">'+esc(x)+'</span></div>');fitTag(r.querySelector('span'),130).dataset.maxw=740});break;
  case 'timer':add('n','<div class="c T" style="top:560px;font-size:400px;color:'+ink+';font-variant-numeric:tabular-nums">0</div>');fitTag(b.el.n,400);add('bar','<div class="bar"><i></i></div>');big('d',b.text,1180,260);break;
  case 'reveal':add('f','<div class="flare"></div>');add('s','<div class="streak" style="top:990px"></div>');small('a',b.sub||'',740,56);big('b',b.text,830,240);break;
  case 'logo':add('m',BR.logo?'<img class="mark" style="top:500px" src="'+BR.logo+'">':'<div class="mark" style="top:500px;background:linear-gradient(135deg,'+PAL.a1+','+PAL.a2+');display:grid;place-items:center;font:900 150px Outfit;color:#fff">'+esc((BR.name||'?')[0])+'</div>');
   small('a',b.sub||'',820,60);fitTag(add('b','<div class="c W" style="top:900px;font-size:300px;background:linear-gradient(90deg,'+PAL.a1+','+PAL.a2+');-webkit-background-clip:text;background-clip:text;color:transparent">'+esc(b.text)+'</div>'),300);break;
  case 'cta':small('a',b.sub||'',600,52);add('btn','<div class="btn">'+esc(b.text)+'</div>');fitTag(b.el.btn,64).dataset.maxw=820;big('c',BR.phone||BR.website||'',1080,120);break;
  case 'grid':{add('g','<div class="grid"></div>');let h='<div>';for(let r=0;r<30;r++)for(let c=0;c<6;c++)if(rnd(r*7+c+i)>.45)h+='<div class="cell" data-k="'+(r*6+c)+'" style="left:'+(c*180)+'px;top:'+(r*64)+'px;width:176px;opacity:0"></div>';add('cells',h+'</div>');big('t',b.text,760,240);break}
  case 'footage':add('m',/\.(mp4|webm|mov)$/i.test(b.src||'')?'<video class="media" src="'+b.src+'" muted playsinline data-start="'+b.s+'"></video>':b.src?'<img class="media" src="'+b.src+'">':'<div class="media" style="background:linear-gradient(160deg,'+PAL.a2+','+PAL.bg+')"></div>');
   add('sh','<div class="shade"></div>');fitTag(add('t','<div class="c W" style="top:1250px;font-size:200px;color:#fff;text-shadow:0 8px 40px #000">'+rich(b.text,'dark')+'</div>'),200);break;
  case 'character':add('bub','<div class="bub">'+rich(b.text,'light')+'</div>');
   add('ch',b.src?'<div style="position:absolute;left:240px;top:760px;width:600px;height:600px;border-radius:50%;overflow:hidden;border:10px solid '+PAL.a1+';box-shadow:0 0 80px '+PAL.a1+'"><img class="media" src="'+b.src+'"></div>':BOT());break;
  case 'endcard':fitTag(add('b','<div class="c W" style="top:780px;font-size:330px;color:#f6f5f2">'+esc(BR.name.split(' ')[0])+'<span style="color:'+PAL.a1+'">.</span></div>'),330);small('w',BR.website||'',1300,46);break;
  default:{const toks=b.text.split(/\s+/).filter(Boolean);if(b.beat==='slam'&&toks.length>3){let k=0;const h=toks.map(x=>{const parts=x.split('|');return parts.map((p,j)=>(j?'<br>':'')+(p?'<span class="wd" data-k="'+(k++)+'" style="display:inline-block;margin:0 .12em">'+rich(p,tone)+'</span>':'')).join('')}).join(' ');b.many=k;fitTag(add('t','<div class="c W" style="top:700px;font-size:220px;line-height:1.05;white-space:normal;left:40px;right:40px;color:'+ink+'">'+h+'</div>'),220).dataset.maxw=1000}else big('t',L.join('|'),760,300)}
 }
 cam.appendChild(sc);b.sc=sc;
 // impacts + sound
 if(b.many)b.words.forEach(w=>IMP.push([w.s,0.35]));const hit={slam:1,slide:1,question:1.4,stamp:0,glitch:1,stretch:0,timer:0,cta:1,grid:0.6,footage:0.6,logo:0.6}[b.beat];if(hit)IMP.push([b.s,hit]);
 if(b.sfx)C(b.s,b.sfx.startsWith('assets/')?'file:'+b.sfx:b.sfx);else switch(b.beat){
  case 'slam':C(b.s,'impact');break;case 'slide':C(b.s,'glitch');C(b.s+0.05,'swoosh');break;
  case 'stack':b.words.slice(0,4).forEach(w=>{C(w.s,'pop');IMP.push([w.s,0.9])});break;case 'flip':b.words.forEach(w=>{C(w.s,'swoosh');IMP.push([w.s,0.8])});break;
  case 'stretch':C(b.words[b.words.length-1].s,'whoosh');break;case 'question':C(b.s,'impact');FL.push(b.s);break;
  case 'stamp':{const t=b.words[b.words.length-1].s;C(t,'impact');IMP.push([t,1.2]);break}case 'glitch':C(b.s,'glitch');break;
  case 'whisper':C(b.s,'swoosh');break;case 'prompt':C(b.s,'typing');C(b.s+b.d-0.05,'click');break;
  case 'checklist':(b.items||[]).forEach((x,k,a)=>C(b.s+0.15+k*(b.d-0.2)/a.length,'pop'));break;
  case 'timer':C(b.s,'swoosh');C(b.s+b.d-0.35,'impact');IMP.push([b.s+b.d-0.35,1.4]);break;
  case 'reveal':C(b.s-1.4,'riser');C(b.s,'sub_drop');C(b.s+0.1,'shimmer');IMP.push([b.s+0.05,1.6]);FL.push(b.s);break;
  case 'logo':C(b.s,'pop');break;case 'cta':C(b.s,'impact');FL.push(b.s);break;case 'grid':C(b.s,'typing');break;
  case 'footage':C(b.s,'whoosh');break;case 'character':C(b.s,'pop');break;case 'endcard':C(b.s+0.1,'chime');break;
 }
});
function BOT(){return '<svg id="bot" style="position:absolute;left:170px;top:700px;width:740px;height:940px" viewBox="0 0 300 380"><defs><linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="'+PAL.a1+'"/><stop offset="1" stop-color="'+PAL.a2+'"/></linearGradient></defs>'+
 '<g id="bbody"><rect x="70" y="250" width="160" height="120" rx="40" fill="url(#bg1)"/><g id="barmL"><rect x="40" y="262" width="34" height="90" rx="17" fill="url(#bg1)"/></g><g id="barmR" style="transform-origin:245px 268px"><rect x="226" y="262" width="34" height="90" rx="17" fill="url(#bg1)"/></g></g>'+
 '<g id="bhead"><line x1="150" y1="40" x2="150" y2="70" stroke="#fff" stroke-width="6"/><circle id="bant" cx="150" cy="34" r="12" fill="'+PAL.a1+'"/><rect x="45" y="68" width="210" height="180" rx="60" fill="url(#bg1)"/>'+
 '<rect x="70" y="100" width="160" height="110" rx="40" fill="#0b0b12"/><g id="beyes"><ellipse cx="118" cy="145" rx="16" ry="20" fill="#fff"/><ellipse cx="182" cy="145" rx="16" ry="20" fill="#fff"/></g>'+
 '<rect id="bmouth" x="125" y="182" width="50" height="8" rx="4" fill="'+PAL.a1+'"/></g></svg>'}
// ---------- fit text to width (layout px, ignores transforms)
let fitted=false;
function measure(e){const d=e.style.display,r=e.style.right,l=e.style.left;e.style.display='inline-block';e.style.right='auto';e.style.left='0';const w=e.offsetWidth;e.style.display=d;e.style.right=r;e.style.left=l;return w}
function fitAll(){B.forEach(b=>b.sc.style.display='block');document.querySelectorAll('[data-fit]').forEach(e=>{if(e.style.whiteSpace==='normal')return;const mx=+e.dataset.fit,mw=+(e.dataset.maxw||930);e.style.fontSize=mx+'px';const w=measure(e);if(w>mw)e.style.fontSize=Math.floor(mx*mw/w)+'px'});
 B.filter(b=>b.beat==='flip').forEach(b=>{const e=b.el.w;b.fs=b.words.map(w=>{e.textContent=w.w;e.style.fontSize='420px';const m=measure(e);return Math.min(420,Math.floor(420*930/m))});e.textContent=''});fitted=true}
// ---------- per-frame
window.onFrame=function(t){if(!fitted)fitAll();
 B.forEach((b,i)=>b.sc.style.display=t>=b.s-0.04&&t<end(i)?'block':'none');
 let sx=0,sy=0,sc=1,rot=0;IMP.forEach(([t0,a])=>{const d=t-t0;if(d>=0&&d<0.6){const f=a*Math.exp(-d*11);sx+=f*28*Math.sin(d*90+t0*7);sy+=f*22*Math.cos(d*77+t0*3);sc+=f*0.06*Math.exp(-d*6);rot+=f*0.6*Math.sin(d*60)}});
 sc+=0.015*Math.sin(t*0.9);cam.style.transform='translate('+sx.toFixed(1)+'px,'+sy.toFixed(1)+'px) scale('+sc.toFixed(4)+') rotate('+rot.toFixed(3)+'deg)';
 let fl=0;FL.forEach(t0=>{const d=t-t0;if(d>=0&&d<0.18)fl=Math.max(fl,0.85*(1-d/0.18))});$('flash').style.opacity=fl;
 B.forEach((b,i)=>{if(b.sc.style.display==='none')return;const lt=t-b.s,E=b.el,ink=INK[b.tone],W=k=>b.words[Math.min(k,b.words.length-1)]?.s??b.s;
  switch(b.beat){
   case 'slam':case 'glitch':case 'grid':default:{const e=E.t;if(!e)break;if(b.many){e.style.opacity=1;e.querySelectorAll('.wd').forEach(s=>{const k=+s.dataset.k,l=t-W(k),q=cl(l/0.22);s.style.opacity=l<0?0:1;s.style.transform='scale('+(1.5-0.5*oX(q)).toFixed(3)+') translateY('+(30*(1-oX(q))).toFixed(1)+'px)';s.style.filter=q<1?'blur('+(6*(1-q)).toFixed(1)+'px)':''});break}slam(e,lt-(b.beat==='grid'?0.12:0),b.beat==='glitch'?1.6:3,0.3);if(b.beat==='slam')smear(e,0,lt<0.2?-(1-lt/0.2)*9000:0,ink);
    if(b.beat==='glitch'){const a=lt<0.25?1:0.25,f=Math.floor(t*30);e.style.transform+=' translate('+((rnd(f)-.5)*40*a).toFixed(1)+'px,'+((rnd(f+9)-.5)*30*a).toFixed(1)+'px) skewX('+((rnd(f+4)-.5)*14*a).toFixed(1)+'deg)';rgb(e,lt<0.35?14:3)}
    if(b.beat==='grid'){b.sc.querySelectorAll('.cell').forEach(c=>c.style.opacity=lt>+c.dataset.k*0.004?1:0);E.g.style.transform='translateY('+(lt*60).toFixed(1)+'px)'}break}
   case 'slide':{const half=Math.max(1,Math.floor(b.words.length/2));slide(E.l0,lt,-1300,0,0.22,ink,' rotate(-4deg)');slide(E.l1,t-W(half),1300,0,0.22,HI[b.tone],' rotate(-4deg)');rgb(E.l0,lt<0.3?(1-lt/0.3)*22:0);break}
   case 'stack':{let cur=-1;b.words.slice(0,4).forEach((w,k)=>{if(t>=w.s)cur=k;slam(E['w'+k],t-w.s,2.6,0.22)});const tones=['light','accent','dark','light'];
    if(cur>=0){const tn=tones[cur];b.sc.style.background=BG[tn];b.words.slice(0,4).forEach((w,k)=>E['w'+k].style.color=k===cur?INK[tn]:HI[tn])}break}
   case 'flip':{let cur=-1;b.words.forEach((w,k)=>{if(t>=w.s)cur=k});if(cur<0)break;const tn=['light','accent','dark'][cur%3];b.sc.style.background=BG[tn];
    E.w.textContent=b.words[cur].w;E.w.style.fontSize=b.fs[cur]+'px';E.w.style.color=INK[tn];slam(E.w,t-b.words[cur].s,2.4,0.22);break}
   case 'stretch':{E.sub.style.opacity=lt>0?1:0;E.sub.style.transform='translateY('+(60*(1-oX(cl(lt/0.4)))).toFixed(1)+'px)';const l2=t-(b.sub?b.s+0.25:W(b.words.length-1)),k=cl(l2/0.3),e=oX(k);
    E.big.style.opacity=l2<0?0:1;E.big.style.transform='scaleX('+(1+3.5*(1-e)).toFixed(3)+') scaleY('+(1-0.5*(1-e)).toFixed(3)+')';E.big.style.filter=k<1?'blur('+(10*(1-e)).toFixed(1)+'px)':'';break}
   case 'question':{const k=cl(lt/0.4),e=oB(k);E.q.style.transform='translateX('+(900*(1-e)).toFixed(1)+'px) rotate('+(40*(1-e)+6*Math.sin(t*2)).toFixed(2)+'deg)';smear(E.q,k<0.8?-9000*(1-k):0,0,PAL.a1);slam(E.t,lt-0.05,2.4,0.3);break}
   case 'stamp':{slide(E.a,lt,0,-900,0.25,ink);const l=t-W(b.words.length-1),k=cl(l/0.18);E.b.style.opacity=l<0?0:1;E.b.style.transform='scale('+(2.6-1.6*oX(k)).toFixed(3)+')';break}
   case 'whisper':{const k=cl(lt/0.6);E.s.style.transform='scaleX('+oX(k).toFixed(3)+')';E.t.style.opacity=cl(lt/0.25);E.t.style.letterSpacing=(30+30*(1-oX(cl(lt/0.9))))+'px';E.t.style.transform='scale('+(1+lt*0.04).toFixed(4)+')';break}
   case 'prompt':{const k=cl(lt/0.3);E.box.style.transform='translateY('+(200*(1-oX(k))).toFixed(1)+'px) scale('+(0.9+0.1*oX(k)).toFixed(3)+')';E.box.style.opacity=k;
    const txt=b.value||b.text.replace(/[*|]/g,''),n=Math.floor(cl((lt-0.15)/(b.d*0.75))*txt.length);E.box.querySelector('.tx span').textContent=txt.slice(0,n);E.box.querySelector('.caret').style.opacity=Math.floor(t*4)%2?1:0.2;
    const tc=b.s+b.d-0.06,pk=cl((t-(tc-0.45))/0.45);E.p.style.left=(560+330*oX(pk)).toFixed(1)+'px';E.p.style.top=(1250-340*oX(pk)).toFixed(1)+'px';
    const rl=t-tc;E.r.style.left='880px';E.r.style.top='880px';E.r.style.opacity=rl>0&&rl<0.4?1-rl/0.4:0;E.r.style.transform='scale('+(1+Math.max(0,rl)*12)+')';break}
   case 'checklist':{E.sub.style.opacity=cl(lt/0.2);(b.items||[]).slice(0,4).forEach((x,k,a)=>{const l=lt-0.15-k*(b.d-0.2)/a.length,r=E['r'+k],kk=cl(l/0.3);r.style.opacity=l<0?0:1;r.style.transform='translateX('+(-500*(1-oX(kk))).toFixed(1)+'px)';
    const c=r.querySelector('.chk'),pk=cl((l-0.05)/0.35);c.style.transform='scale('+(l<0.05?0:oB(pk)).toFixed(3)+') rotate('+(-90*(1-oX(pk))).toFixed(1)+'deg)'});break}
   case 'timer':{const at=b.d-0.35,k=cl(lt/at),v=String(b.value||'100%'),m=/^(\d+):(\d+)$/.exec(v),num=parseFloat(v.replace(/[^\d.]/g,''))||100,suf=v.replace(/^[\d.:]+/,''),p=Math.pow(k,1.6);
    E.n.textContent=m?(()=>{const s=Math.round((+m[1]*60+ +m[2])*p);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')})():(/\//.test(v)&&k>=1?v:Math.round(num*p)+suf);
    E.bar.firstChild.style.width=(k*100).toFixed(1)+'%';E.n.style.color=k>=1?PAL.a1:ink;slam(E.d,lt-at,2.8,0.25);if(lt<at)E.d.style.opacity=0;break}
   case 'reveal':{E.s.style.transform='translateX('+(-1400+1400*oX(cl(lt/0.35))).toFixed(1)+'px)';E.s.style.opacity=1-cl((lt-0.9)/0.6)*0.6;const k=cl((lt-0.1)/0.45);
    E.b.style.clipPath='inset(0 '+(100-100*oX(k)).toFixed(1)+'% 0 0)';E.b.style.textShadow='0 0 '+(40+30*Math.sin(t*6)).toFixed(0)+'px '+PAL.a1+',0 0 120px '+PAL.a1+'88';E.a.style.opacity=cl((lt-0.25)/0.3);E.f.style.transform='scale('+(0.6+0.5*oX(cl(lt/0.8)))+')';break}
   case 'logo':{const k=cl(lt/0.4);E.m.style.transform='scale('+(lt<0?0:oB(k)).toFixed(3)+') rotate('+(-180*(1-oX(k))).toFixed(1)+'deg)';E.a.style.opacity=cl(lt/0.2);slam(E.b,lt-0.2,2.2,0.3);break}
   case 'cta':{slam(E.btn,lt,2.4,0.28);E.a.style.opacity=cl((lt-0.2)/0.3);slide(E.c,lt-0.35,0,300,0.3,ink);break}
   case 'footage':{const m=E.m;m.style.transform='scale('+(1.15-0.12*cl(lt/(b.d+0.5))).toFixed(4)+')';slam(E.t,lt-0.15,2.2,0.3);break}
   case 'character':{const a=amp(t),bob=Math.sin(t*5)*10,k=cl(lt/0.35);E.bub.style.transform='scale('+oB(k).toFixed(3)+')';E.bub.style.transformOrigin='50% 100%';E.bub.style.opacity=lt<0?0:1;
    if(b.src){E.ch.style.transform='translateY('+(bob*0.6).toFixed(1)+'px) scale('+(1+a*0.05).toFixed(3)+') rotate('+(Math.sin(t*3)*2).toFixed(2)+'deg)'}
    else{const bot=E.ch;bot.style.transform='translateY('+(bob+120*(1-oB(k))).toFixed(1)+'px)';bot.querySelector('#bmouth').setAttribute('height',(8+a*46).toFixed(1));bot.querySelector('#bmouth').setAttribute('y',(182-a*10).toFixed(1));
     const bl=(t%3.1)<0.12?0.1:1;bot.querySelector('#beyes').setAttribute('transform','translate(0,'+(145*(1-bl)).toFixed(1)+') scale(1,'+bl+')');
     bot.querySelector('#bhead').setAttribute('transform','rotate('+(Math.sin(t*2.2)*4+a*6).toFixed(2)+' 150 250)');bot.querySelector('#barmR').style.transform='rotate('+(-110-30*Math.sin(t*9)).toFixed(1)+'deg)';
     bot.querySelector('#bant').setAttribute('r',(12+a*8).toFixed(1))}break}
   case 'endcard':{slam(E.b,lt,1.4,0.5);E.b.style.transform+=' scale('+(1+0.03*Math.max(0,lt)).toFixed(4)+')';E.w.style.opacity=cl((lt-0.3)/0.4);break}
  }});
};`;

// ------------------------------------------------------------------ audio helpers (voice length + lip-sync envelope)
const b64bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/** 16-bit PCM from Gemini L16 or a WAV file; undefined for compressed audio. */
export function pcmOf(a: { b64: string; mime: string }): { pcm: Int16Array; rate: number; ch: number } | undefined {
  const u = b64bytes(a.b64);
  if (a.mime.includes("L16")) return { pcm: new Int16Array(u.buffer, 0, u.length >> 1), rate: Number(/rate=(\d+)/.exec(a.mime)?.[1] ?? 24000), ch: 1 };
  if (!a.mime.includes("wav")) return undefined;
  const v = new DataView(u.buffer); let p = 12, rate = 24000, ch = 1;
  while (p + 8 <= u.length) {
    const id = String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]); let size = v.getUint32(p + 4, true);
    if (id === "fmt ") { ch = v.getUint16(p + 10, true); rate = v.getUint32(p + 12, true); }
    if (id === "data") { if (!size || p + 8 + size > u.length) size = u.length - p - 8; return { pcm: new Int16Array(u.buffer.slice(p + 8, p + 8 + (size & ~1))), rate, ch }; }
    p += 8 + size + (size & 1);
  }
  return undefined;
}
export function audioSeconds(a: { b64: string; mime: string }) {
  const p = pcmOf(a); if (p) return p.pcm.length / p.ch / p.rate;
  return (a.b64.length * 0.75) / 16000; // mp3 at ~128 kbps
}
/** Writes a 30 fps 0..1 loudness envelope of a clip into env, starting at time t. */
export function addEnvelope(env: number[], a: { b64: string; mime: string }, t: number) {
  const p = pcmOf(a); if (!p) return;
  const per = Math.round(p.rate / 30) * p.ch;
  for (let f = 0; f * per < p.pcm.length; f++) {
    let s = 0; const end = Math.min(p.pcm.length, (f + 1) * per);
    for (let i = f * per; i < end; i++) s += p.pcm[i] * p.pcm[i];
    const k = Math.floor(t * 30) + f; env[k] = Math.max(env[k] ?? 0, Math.sqrt(s / Math.max(1, end - f * per)) / 32768);
  }
}
export function normaliseEnvelope(env: number[], n: number) {
  const out = Array.from({ length: n }, (_, i) => env[i] ?? 0); const mx = Math.max(0.02, ...out);
  let prev = 0; return out.map((x) => (prev = prev * 0.45 + Math.min(1, (x / mx) * 1.3) * 0.55));
}

/** Cut long lines into short beats (2-5 words) so the edit keeps moving. Special beats are kept whole. */
export function splitLong(lines: KLine[], max = 5): KLine[] {
  const keep = new Set(["checklist", "timer", "prompt", "reveal", "logo", "cta", "character", "flip", "stack", "endcard", "footage"]);
  const out: KLine[] = [];
  for (const l0 of lines) {
    const l = { ...l0, text: String(l0.text ?? "").replace(/\*([^*]+)\*/g, (_m, g: string) => g.trim().split(/\s+/).map((w) => `*${w}*`).join(" ")) };
    const n = l.text.replace(/\|/g, " ").split(/\s+/).filter(Boolean).length;
    if (keep.has(l.beat) || n <= max + 1 || l.say) { out.push(l); continue; }
    const parts = l.text.replace(/\|/g, " ").split(/(?<=[.!?,;:])\s+/).flatMap((p) => { const w = p.split(/\s+/).filter(Boolean), r: string[] = [];
      for (let i = 0; i < w.length; i += max) r.push(w.slice(i, i + max).join(" ")); return r; });
    parts.forEach((p, i) => out.push({ ...l, text: p, beat: i === 0 && p.split(/\s+/).length <= 3 ? l.beat : "slam", sfx: i === 0 ? l.sfx : undefined }));
  }
  return out;
}
