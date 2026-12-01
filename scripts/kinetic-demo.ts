// Prototype: voice-synced kinetic typography (beat-per-phrase) rendered with a per-frame motion engine.
// Build: npx esbuild scripts/kinetic-demo.ts --bundle --platform=node --external:electron --external:ffmpeg-static --outfile=/tmp/rt/main.js
// Run:   xvfb-run -a npx electron /tmp/rt --no-sandbox <tts dir with am_michael.json + wavs>
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { renderVideo } from "../electron/render";
import { finishReel } from "../electron/audio";

const ttsDir = process.argv[process.argv.length - 1];
const voice = "am_michael";
const lines: { i: number; text: string; dur: number }[] = JSON.parse(fs.readFileSync(path.join(ttsDir, `${voice}.json`), "utf8"));
const GAP: Record<number, number> = { 1: 0.16, 3: 0.14, 7: 0.4, 10: 0.16, 14: 0.5, 17: 0.22 };
let t = 0.3;
const beats = lines.map((l) => {
  const words = l.text.split(/\s+/);
  const weights = words.map((w) => w.replace(/[^A-Za-z]/g, "").length + 1.5);
  const tot = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  const ws = words.map((w, k) => { const s = t + (acc / tot) * l.dur; acc += weights[k]; return { w, s: +s.toFixed(3) }; });
  const b = { i: l.i, s: +t.toFixed(3), d: l.dur, words: ws };
  t += l.dur + (GAP[l.i] ?? 0.1);
  return b;
});
const DUR = +(beats[beats.length - 1].s + beats[beats.length - 1].d + 1.8).toFixed(2);

const HTML = String.raw`
<style>
*{margin:0;padding:0;box-sizing:border-box}
#st{position:absolute;inset:0;overflow:hidden;background:#07070a}
#cam{position:absolute;inset:-60px;transform-origin:50% 50%}
.bt{position:absolute;inset:60px;display:none;overflow:hidden}
.c{position:absolute;left:0;right:0;text-align:center;white-space:nowrap}
.W{font-family:"Archivo Black";text-transform:uppercase;letter-spacing:-2px;line-height:.92}
.T{font-family:Anton;text-transform:uppercase;line-height:.9}
.S{font-family:Outfit;font-weight:700;text-transform:uppercase;letter-spacing:6px}
.k{color:#07070a}.w{color:#f6f5f2}.p{color:#ec2d7a}.cy{color:#00aeef}
#flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
.grain{position:absolute;inset:0;pointer-events:none;opacity:.13;mix-blend-mode:overlay;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence baseFrequency='.85' numOctaves='2' seed='SEED'/></filter><rect width='220' height='220' filter='url(%23n)'/></svg>")}
.vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(110% 80% at 50% 50%,transparent 65%,rgba(0,0,0,.28))}
.grid{position:absolute;inset:0;background-image:linear-gradient(#0002 2px,transparent 2px),linear-gradient(90deg,#0002 2px,transparent 2px);background-size:180px 64px}
.cell{position:absolute;height:60px;background:#ec2d7a22;border:2px solid #ec2d7a55}
.box{position:absolute;left:110px;right:110px;top:820px;height:170px;border-radius:34px;background:linear-gradient(180deg,#1b1424,#0f0b16);border:2px solid #ec2d7a88;box-shadow:0 0 80px #ec2d7a44,inset 0 0 40px #ec2d7a22;display:flex;align-items:center;padding:0 46px;gap:24px}
.box .tx{font:600 64px Outfit;color:#fff}.caret{display:inline-block;width:6px;height:66px;background:#ec2d7a;vertical-align:middle;margin-left:6px}
.go{position:absolute;right:30px;top:30px;width:110px;height:110px;border-radius:26px;background:linear-gradient(135deg,#ec2d7a,#8e44a5);display:grid;place-items:center;font:900 54px Outfit;color:#fff}
.ptr{position:absolute;width:70px;height:70px}
.rip{position:absolute;width:40px;height:40px;border-radius:50%;border:5px solid #fff;opacity:0}
.row{position:absolute;left:110px;right:80px;height:190px;display:flex;align-items:center;gap:40px}
.chk{width:150px;height:150px;border-radius:50%;background:linear-gradient(135deg,#ec2d7a,#8e44a5);display:grid;place-items:center;font:900 90px Outfit;color:#fff;box-shadow:0 0 60px #ec2d7a88;flex:none}
.bar{position:absolute;left:140px;right:140px;height:26px;border-radius:13px;background:#ffffff18;overflow:hidden}.bar i{display:block;height:100%;background:linear-gradient(90deg,#ec2d7a,#00aeef)}
.streak{position:absolute;left:-200px;right:-200px;height:6px;background:linear-gradient(90deg,transparent,#ff6aa8 30%,#fff 50%,#ff6aa8 70%,transparent);box-shadow:0 0 40px 12px #ec2d7a,0 0 120px 30px #ec2d7a66}
.flare{position:absolute;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,#ec2d7a66,transparent 60%)}
.btn{position:absolute;left:90px;right:90px;top:780px;height:230px;border-radius:115px;background:#fff;display:grid;place-items:center;font:900 64px "Archivo Black";color:#ec2d7a;white-space:nowrap;text-transform:uppercase;letter-spacing:-1px;box-shadow:0 30px 80px #0006}
.mark{position:absolute;left:50%;width:220px;height:220px;margin-left:-110px}
</style>
<div id="st"><div id="cam">
<div class="bt" id="b0" style="background:#07070a"><div class="c W w" id="b0t" data-fit="300" style="top:760px;font-size:250px">OKAY<span class="p">.</span></div></div>
<div class="bt" id="b1" style="background:#f6f5f2"><div class="c W k" id="b1a" data-fit="420" style="top:620px;font-size:330px">NO</div><div class="c W p" id="b1b" data-fit="420" style="top:930px;font-size:330px">WAY.</div></div>
<div class="bt" id="b2" style="background:#ec2d7a"> <div class="c S k" id="b2a" data-fit="120" style="top:600px;font-size:64px;letter-spacing:10px">You're still doing</div><div class="c T w" id="b2b" data-fit="420" style="top:760px;font-size:330px">PAYROLL</div></div>
<div class="bt" id="b3" style="background:#07070a"><div class="c W p" id="b3q" style="top:300px;font-size:1250px;line-height:1;opacity:.95">?</div><div class="c W w" id="b3t" data-fit="300" style="top:780px;font-size:200px">BY HAND</div></div>
<div class="bt" id="b4" style="background:#f6f5f2"><div class="grid" id="b4g"></div><div id="b4cells"></div><div class="c W k" id="b4t" data-fit="240" style="top:760px;font-size:170px;line-height:1.02">EXCEL<br>SHEETS<span class="p">.</span></div></div>
<div class="bt" id="b5" style="background:#ec2d7a"><div class="c W w" id="b5a" data-fit="380" style="top:560px;font-size:290px">LATE</div><div class="c" id="b5b" style="top:900px"><span class="W" style="display:inline-block;font-size:250px;color:#ec2d7a;background:#07070a;padding:20px 50px 0;border-radius:24px;transform:rotate(-6deg)">EPF</span></div></div>
<div class="bt" id="b6" style="background:#07070a"><div class="c W w" id="b6t" data-fit="300" style="top:700px;font-size:220px;line-height:1">ANGRY<br><span class="p">STAFF.</span></div></div>
<div class="bt" id="b7" style="background:#07070a"><div class="c T" id="b7a" data-fit="370" style="top:390px;font-size:330px">EVERY.</div><div class="c T" id="b7b" data-fit="370" style="top:740px;font-size:330px">SINGLE.</div><div class="c T" id="b7c" data-fit="370" style="top:1090px;font-size:330px">MONTH.</div></div>
<div class="bt" id="b8" style="background:#07070a"><div class="streak" id="b8s" style="top:1000px"></div><div class="c S w" id="b8t" style="top:880px;font-size:110px;letter-spacing:30px">WHAT IF</div></div>
<div class="bt" id="b9" style="background:radial-gradient(80% 60% at 50% 50%,#1d0f24,#07070a)"><div class="c S" style="top:640px;font-size:34px;color:#ec2d7a;letter-spacing:12px">SMART HR · AI</div>
 <div class="box" id="b9box"><span class="tx"><span id="b9tx"></span><span class="caret" id="b9c"></span></span><div class="go">→</div></div>
 <svg class="ptr" id="b9p" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#000" stroke-width="1.2"/></svg><div class="rip" id="b9r"></div></div>
<div class="bt" id="b10" style="background:#f6f5f2"><div class="c W k" id="b10a" data-fit="340" style="top:620px;font-size:270px">DID ALL</div><div class="c W p" id="b10b" data-fit="340" style="top:900px;font-size:270px">OF IT?</div></div>
<div class="bt" id="b11" style="background:#07070a"><div class="c S" style="top:330px;font-size:40px;color:#ffffff88;letter-spacing:14px">AUTOMATICALLY</div>
 <div class="row" id="r0" style="top:560px"><div class="chk">✓</div><span class="W w" style="font-size:118px">PAYROLL</span></div>
 <div class="row" id="r1" style="top:820px"><div class="chk">✓</div><span class="W w" style="font-size:118px">EPF<span class="p">/</span>ETF</span></div>
 <div class="row" id="r2" style="top:1080px"><div class="chk">✓</div><span class="W w" style="font-size:96px">ATTENDANCE</span></div></div>
<div class="bt" id="b14" style="background:#07070a"><div class="c T w" id="b14n" style="top:560px;font-size:400px;font-variant-numeric:tabular-nums">00:00</div><div class="bar" style="top:1060px"><i id="b14b"></i></div>
 <div class="c W p" id="b14d" data-fit="330" style="top:1180px;font-size:250px">DONE.</div></div>
<div class="bt" id="b15" style="background:#050307"><div class="flare" id="b15f" style="left:90px;top:520px"></div><div class="streak" id="b15s" style="top:990px"></div>
 <div class="c S" id="b15a" style="top:740px;font-size:56px;color:#ffffffaa;letter-spacing:22px">THIS IS</div><div class="c W w" id="b15b" data-fit="300" style="top:830px;font-size:220px">SMART HR</div></div>
<div class="bt" id="b16" style="background:#050307"><svg class="mark" id="b16m" style="top:520px" viewBox="0 0 64 64"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ec2d7a"/><stop offset=".5" stop-color="#8e44a5"/><stop offset="1" stop-color="#00aeef"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#lg)"/><path d="M20 16v32h24" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="44" cy="20" r="5" fill="#fff"/></svg>
 <div class="c S w" style="top:820px;font-size:60px;letter-spacing:20px" id="b16a">BY</div><div class="c W" id="b16b" data-fit="360" style="top:900px;font-size:300px;background:linear-gradient(90deg,#ec2d7a,#8e44a5 60%,#00aeef);-webkit-background-clip:text;background-clip:text;color:transparent">LUMI</div></div>
<div class="bt" id="b17" style="background:#ec2d7a"><div class="c S w" style="top:600px;font-size:54px;letter-spacing:14px" id="b17a">LIMITED SLOTS</div><div class="btn" id="b17b">Book a free demo</div>
 <div class="c W w" id="b17c" data-fit="150" style="top:1080px;font-size:120px">072 288 2344</div></div>
<div class="bt" id="b18" style="background:#07070a"><div class="c W" id="b18w" style="top:760px;font-size:200px"></div>
 <div class="c S w" id="b18e" style="top:1330px;font-size:48px;letter-spacing:10px;opacity:0">LUMI-AUTOMATION.COM</div></div>
</div><div id="flash"></div><div class="grain"></div><div class="vig"></div></div>
<script>
const B=__BEATS__, DUR=__DUR__;
const $=id=>document.getElementById(id);
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const oX=x=>x>=1?1:1-Math.pow(2,-10*x);               // easeOutExpo
const oB=x=>{const c=2.2;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)}; // easeOutBack
const inC=x=>x*x*x;
const rnd=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const P=(i,at)=>{const b=B[i];return at - b.s};             // local time of beat i
const W=(i,k)=>B[i].words[k].s;                              // start time of word k
// motion-blur smear along a direction (text-shadow trail)
function smear(el,vx,vy,col){const L=Math.min(520,Math.hypot(vx,vy)*0.022);if(L<3){el.style.textShadow='';return}
 const n=10,ux=-vx/Math.hypot(vx,vy),uy=-vy/Math.hypot(vx,vy),out=[];
 for(let i=1;i<=n;i++){const d=L*i/n;out.push((ux*d).toFixed(1)+'px '+(uy*d).toFixed(1)+'px '+(i*1.5).toFixed(1)+'px '+col.replace('A',(0.42*(1-i/(n+1))).toFixed(3)))}
 el.style.textShadow=out.join(',')}
function rgb(el,amt){el.style.textShadow=amt>0.5?(-amt)+'px 0 #00e5ff,'+amt+'px 0 #ff2d7a':''}
function slice(el,t,amt,seed){if(amt<0.5){el.style.clipPath='';return}const y=rnd(Math.floor(t*30)+seed)*80;el.style.clipPath='inset('+y+'% 0 '+(100-y-rnd(seed+Math.floor(t*30))*40)+'% 0)'}
function slam(el,lt,from,dur,base){const k=cl(lt/dur);const s=from+(1-from)*oX(k);const v=(from-1)*10*Math.pow(2,-10*k);
 el.style.transform=(base||'')+' scale('+s.toFixed(4)+')';el.style.filter=v>0.4?'blur('+Math.min(14,v*3).toFixed(1)+'px)':'';el.style.opacity=lt<0?0:1}
function slide(el,lt,dx,dy,dur,col,extra){const k=cl(lt/dur);const e=oX(k);const x=dx*(1-e),y=dy*(1-e);
 const vx=dx*10*Math.log(2)*Math.pow(2,-10*k)/dur,vy=dy*10*Math.log(2)*Math.pow(2,-10*k)/dur;
 el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)'+(extra||'');el.style.opacity=lt<0?0:1;smear(el,k<1?vx:0,k<1?vy:0,col)}
// impacts drive camera shake + punch
const IMP=[];function imp(t,a){IMP.push([t,a])}
B.forEach((b,i)=>{if([0,1,3,5,6,10,14,17].includes(i))imp(b.s,i===3||i===14?1.4:1)});
B[7].words.forEach(w=>imp(w.s,0.9));B[18].words.forEach(w=>imp(w.s,0.8));imp(B[15].s+0.05,1.6);imp(W(5,1),1.2);
window.SFX_CUES=[];const C=(t,s)=>window.SFX_CUES.push({t:+t.toFixed(3),sfx:s});
C(B[0].s,'impact');C(B[1].s,'glitch');C(B[2].s,'swoosh');C(W(2,3),'whoosh');C(B[3].s,'impact');C(B[4].s,'typing');C(B[5].s,'impact');
C(B[6].s,'glitch');B[7].words.forEach(w=>C(w.s,'pop'));C(B[8].s-0.1,'riser');C(B[9].s,'typing');C(W(10,0)-0.05,'click');C(B[10].s,'whoosh');
C(B[11].s,'pop');C(B[12].s,'pop');C(B[13].s,'pop');C(B[14].s,'swoosh');C(B[14].s+B[14].d-0.35,'impact');C(B[15].s-1.4,'riser');C(B[15].s,'sub_drop');C(B[15].s+0.1,'shimmer');
C(B[16].s,'pop');C(B[17].s,'impact');B[18].words.forEach(w=>C(w.s,'swoosh'));C(B[18].s+B[18].d+0.2,'chime');
// which element shows when (beats 11-13 share one scene)
const SC=[[0,0],[1,1],[2,2],[3,3],[4,4],[5,5],[6,6],[7,7],[8,8],[9,9],[10,10],[11,11],[11,12],[11,13],[14,14],[15,15],[16,16],[17,17],[18,18]];
const start=i=>B[i].s-0.04, end=i=>i+1<B.length?B[i+1].s-0.04:DUR+1;
// spreadsheet cells
(function(){let h='';for(let r=0;r<28;r++)for(let c=0;c<6;c++)if(rnd(r*7+c)>.45)h+='<div class="cell" data-k="'+(r*6+c)+'" style="left:'+(c*180)+'px;top:'+(r*64)+'px;width:176px;opacity:0"></div>';$('b4cells').innerHTML=h})();
let fitted=false;const MAXW=930;
function measure(el){const d=el.style.display,r=el.style.right,l=el.style.left;el.style.display='inline-block';el.style.right='auto';el.style.left='0';const w=el.offsetWidth;el.style.display=d;el.style.right=r;el.style.left=l;return w}
function fitAll(){document.querySelectorAll('.bt').forEach(e=>e.style.display='block');
 document.querySelectorAll('[data-fit]').forEach(el=>{const mx=+el.dataset.fit;el.style.fontSize=mx+'px';const w=measure(el);if(w>MAXW)el.style.fontSize=Math.floor(mx*MAXW/w)+'px'});
 const pr=$('b18w');window.F18=[...B[18].words.map(w=>w.w.toUpperCase()),'LUMI.'].map(x=>{pr.textContent=x;pr.style.fontSize='420px';const w=measure(pr);return Math.min(420,Math.floor(420*MAXW/w))});pr.textContent='';fitted=true}
window.onFrame=function(t){if(!fitted)fitAll();
 // scene visibility
 const vis={};SC.forEach(([sc,i])=>{if(t>=start(i)&&t<end(i))vis[sc]=i});
 document.querySelectorAll('.bt').forEach(e=>{const sc=+e.id.slice(1);e.style.display=vis[sc]!==undefined?'block':'none'});
 // camera: shake + punch + slow drift
 let sx=0,sy=0,sc=1,rot=0;IMP.forEach(([t0,a])=>{const d=t-t0;if(d>=0&&d<0.6){const f=a*Math.exp(-d*11);sx+=f*28*Math.sin(d*90+t0*7);sy+=f*22*Math.cos(d*77+t0*3);sc+=f*0.06*Math.exp(-d*6);rot+=f*0.6*Math.sin(d*60)}});
 sc+=0.015*Math.sin(t*0.9);$('cam').style.transform='translate('+sx.toFixed(1)+'px,'+sy.toFixed(1)+'px) scale('+sc.toFixed(4)+') rotate('+rot.toFixed(3)+'deg)';
 // white flash on big moments
 let fl=0;[B[3].s,B[15].s,B[17].s].forEach(t0=>{const d=t-t0;if(d>=0&&d<0.18)fl=Math.max(fl,0.85*(1-d/0.18))});$('flash').style.opacity=fl;
 let lt;
 // 0 OKAY.
 lt=P(0,t);slam($('b0t'),lt,3.2,0.32);smear($('b0t'),0,lt<0.2?-(1-lt/0.2)*9000:0,'rgba(246,245,242,A)');
 // 1 NO WAY. (glitch entrance)
 lt=P(1,t);slide($('b1a'),lt,-1300,0,0.22,'rgba(7,7,10,A)',' rotate(-4deg)');slide($('b1b'),t-W(1,1),1300,0,0.22,'rgba(236,45,122,A)',' rotate(-4deg)');
 const g1=lt<0.3?(1-lt/0.3)*22:0;rgb($('b1a'),g1);slice($('b1b'),t,g1,3);
 // 2 YOU'RE STILL DOING / PAYROLL (stretch snap)
 lt=P(2,t);$('b2a').style.opacity=lt>0?1:0;$('b2a').style.transform='translateY('+(60*(1-oX(cl(lt/0.4)))).toFixed(1)+'px)';
 {const l2=t-W(2,3);const k=cl(l2/0.3);const e=oX(k);const el=$('b2b');el.style.opacity=l2<0?0:1;el.style.transform='scaleX('+(1+3.5*(1-e)).toFixed(3)+') scaleY('+(1-0.5*(1-e)).toFixed(3)+')';el.style.filter=k<1?'blur('+(10*(1-e)).toFixed(1)+'px)':''}
 // 3 BY HAND?  (giant ? swings in with smear)
 lt=P(3,t);{const el=$('b3q');const k=cl(lt/0.4);const e=oB(k);el.style.transform='translateX('+(900*(1-e)).toFixed(1)+'px) rotate('+(40*(1-e)+6*Math.sin(t*2)).toFixed(2)+'deg)';smear(el,k<0.8?-9000*(1-k):0,0,'rgba(236,45,122,A)')}
 slam($('b3t'),lt-0.05,2.4,0.3);
 // 4 EXCEL SHEETS (cells fill)
 lt=P(4,t);document.querySelectorAll('#b4cells .cell').forEach(c=>{const k=+c.dataset.k;c.style.opacity=lt>k*0.004?1:0});$('b4g').style.transform='translateY('+(-lt*60).toFixed(1)+'px)';
 slam($('b4t'),lt-0.12,2.2,0.3);
 // 5 LATE / EPF stamp
 lt=P(5,t);slide($('b5a'),lt,0,-900,0.25,'rgba(246,245,242,A)');{const l=t-W(5,1);const el=$('b5b');const k=cl(l/0.18);el.style.opacity=l<0?0:1;el.style.transform='scale('+(2.6-1.6*oX(k)).toFixed(3)+')'}
 // 6 ANGRY STAFF (violent shake + glitch)
 lt=P(6,t);{const el=$('b6t');const a=lt<0.25?1:0.25;el.style.transform='translate('+((rnd(Math.floor(t*30))-.5)*40*a).toFixed(1)+'px,'+((rnd(Math.floor(t*30)+9)-.5)*30*a).toFixed(1)+'px) skewX('+((rnd(Math.floor(t*30)+4)-.5)*14*a).toFixed(1)+'deg)';rgb(el,lt<0.35?14:3);slice(el,t,lt<0.2?1:0,11)}
 // 7 EVERY. SINGLE. MONTH. (colour flips per word)
 {const cols=[['#f6f5f2','#07070a'],['#ec2d7a','#f6f5f2'],['#07070a','#ec2d7a']];let cur=-1;['b7a','b7b','b7c'].forEach((id,k)=>{const l=t-W(7,k);if(l>=0)cur=k;const el=$(id);el.style.opacity=l<0?0:1;slam(el,l,2.6,0.22)});
  if(cur>=0){$('b7').style.background=cols[cur][0];['b7a','b7b','b7c'].forEach(id=>$(id).style.color=cols[cur][1])}}
 // 8 WHAT IF (light streak sweep, slow push)
 lt=P(8,t);{const s=$('b8s');const k=cl(lt/0.6);s.style.transform='scaleX('+oX(k).toFixed(3)+')';s.style.opacity=1-cl((lt-1.2)/0.4);
  const el=$('b8t');el.style.opacity=cl(lt/0.25);el.style.letterSpacing=(30+30*(1-oX(cl(lt/0.9))))+'px';el.style.transform='scale('+(1+lt*0.04).toFixed(4)+')'}
 // 9 prompt box typing + cursor click
 lt=P(9,t);{const box=$('b9box');const k=cl(lt/0.3);box.style.transform='translateY('+(200*(1-oX(k))).toFixed(1)+'px) scale('+(0.9+0.1*oX(k)).toFixed(3)+')';box.style.opacity=k;
  const txt='One click.';const n=Math.floor(cl((lt-0.15)/(B[9].d*0.8))*txt.length);$('b9tx').textContent=txt.slice(0,n);$('b9c').style.opacity=Math.floor(t*4)%2?1:0.2;
  const tc=W(10,0)-0.06;const pk=cl((t-(tc-0.45))/0.45);const p=$('b9p');p.style.left=(560+340*oX(pk)).toFixed(1)+'px';p.style.top=(1250-340*oX(pk)).toFixed(1)+'px';
  const r=$('b9r');const rl=t-tc;r.style.left='880px';r.style.top='880px';r.style.opacity=rl>0&&rl<0.4?1-rl/0.4:0;r.style.transform='scale('+(1+rl*12)+')';
  if(rl>0&&rl<0.12)box.style.boxShadow='0 0 160px #ec2d7a,inset 0 0 60px #ec2d7a66'}
 // 10 DID ALL / OF IT?
 lt=P(10,t);slide($('b10a'),lt,0,700,0.22,'rgba(7,7,10,A)');slide($('b10b'),t-W(10,2),0,700,0.22,'rgba(236,45,122,A)');
 // 11-13 checklist rows pop in on their words
 [11,12,13].forEach((bi,k)=>{const l=t-B[bi].s;const el=$('r'+k);const kk=cl(l/0.3);el.style.opacity=l<0?0:1;el.style.transform='translateX('+(-500*(1-oX(kk))).toFixed(1)+'px)';
  const c=el.querySelector('.chk');const pk=cl((l-0.05)/0.35);c.style.transform='scale('+(l<0.05?0:oB(pk)).toFixed(3)+') rotate('+(-90*(1-oX(pk))).toFixed(1)+'deg)'});
 // 14 timer to 05:00 then DONE.
 lt=P(14,t);{const doneAt=B[14].d-0.35;const k=cl(lt/doneAt);const secs=Math.round(300*Math.pow(k,1.6));$('b14n').textContent=String(Math.floor(secs/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0');
  $('b14b').style.width=(k*100).toFixed(1)+'%';$('b14n').style.color=k>=1?'#ec2d7a':'#f6f5f2';const d=$('b14d');slam(d,lt-doneAt,2.8,0.25);if(lt<doneAt)d.style.opacity=0}
 // 15 SMART HR reveal: streak sweep + glow
 lt=P(15,t);{const s=$('b15s');s.style.transform='translateX('+(-1400+1400*oX(cl(lt/0.35))).toFixed(1)+'px)';s.style.opacity=1-cl((lt-0.9)/0.6)*0.6;
  const b=$('b15b');const k=cl((lt-0.1)/0.45);b.style.clipPath='inset(0 '+(100-100*oX(k)).toFixed(1)+'% 0 0)';b.style.textShadow='0 0 '+(40+30*Math.sin(t*6)).toFixed(0)+'px #ec2d7a,0 0 120px #ec2d7a88';
  b.style.letterSpacing=(-2+5*(1-oX(cl(lt/1.2))))+'px';$('b15a').style.opacity=cl((lt-0.25)/0.3);$('b15f').style.transform='scale('+(0.6+0.5*oX(cl(lt/0.8)))+')';$('b15f').style.opacity=0.9}
 // 16 BY LUMI
 lt=P(16,t);{const m=$('b16m');const k=cl(lt/0.4);m.style.transform='scale('+(lt<0?0:oB(k)).toFixed(3)+') rotate('+(-180*(1-oX(k))).toFixed(1)+'deg)';$('b16a').style.opacity=cl(lt/0.2);slam($('b16b'),t-W(16,1),2.2,0.3)}
 // 17 CTA button
 lt=P(17,t);{slam($('b17b'),lt,2.4,0.28);$('b17a').style.opacity=cl((lt-0.2)/0.3);slide($('b17c'),lt-0.35,0,300,0.3,'rgba(246,245,242,A)')}
 // 18 AUTOMATE. INNOVATE. ELEVATE. flips then end card
 {let cur=-1;B[18].words.forEach((w,k)=>{if(t>=w.s)cur=k});const el=$('b18w');const pal=[['#f6f5f2','#07070a'],['#ec2d7a','#f6f5f2'],['#07070a','#ec2d7a']];
  if(cur>=0){el.textContent=B[18].words[cur].w.toUpperCase();el.style.fontSize=F18[cur]+'px';$('b18').style.background=pal[cur][0];el.style.color=pal[cur][1];slam(el,t-B[18].words[cur].s,2.4,0.22)}
  const endT=B[18].s+B[18].d+0.15;const e=t-endT;if(e>0){$('b18').style.background='#07070a';el.style.color='#f6f5f2';el.innerHTML='LUMI<span style="color:#ec2d7a">.</span>';el.style.fontSize=Math.min(330,F18[3])+'px';el.style.transform='scale('+(1+0.04*e)+')';el.style.filter='';$('b18e').style.opacity=cl(e/0.4)}}
};
</script>`;

app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  const out = "/home/claude/lumi-kinetic-demo.mp4";
  const work = "/tmp/kin"; fs.mkdirSync(work, { recursive: true });
  const html = HTML.replace("__BEATS__", JSON.stringify(beats)).replace("__DUR__", String(DUR)).replace("SEED", "3");
  fs.writeFileSync(path.join(work, "kinetic.html"), html);
  const t0 = Date.now();
  const v = await renderVideo(html, 1080, 1920, DUR, path.join(work, "silent.mp4"), work, { fps: 30 });
  console.log("frames", Date.now() - t0, "ms; cues", v.cues.length, "dur", DUR);
  await finishReel(path.join(work, "silent.mp4"), out, DUR, path.join(work, "mix"), {
    mood: "hype", cues: v.cues, voice: lines.map((l, k) => ({ t: beats[k].s, file: path.join(ttsDir, `${voice}_${String(l.i).padStart(2, "0")}.wav`) })) });
  console.log("done", out, Date.now() - t0, "ms");
  app.quit();
});
