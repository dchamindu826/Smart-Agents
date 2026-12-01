// Designs used by the offline demo provider, so the Studio pipeline can be shown without an API key.

export const DEMO_POST = `<style>
.bg{inset:0;background:radial-gradient(circle at 78% 18%,#3b1d6e 0%,transparent 45%),radial-gradient(circle at 12% 82%,#0b3b6e 0%,transparent 50%),linear-gradient(160deg,#0a0b1a,#0d1024 60%,#090a16)}
.orb{border-radius:50%;filter:blur(60px);opacity:.55}
.o1{left:640px;top:-120px;width:520px;height:520px;background:#ec2d7a}
.o2{left:-160px;top:820px;width:560px;height:560px;background:#00aeef;opacity:.35}
.net{left:520px;top:120px;width:560px;height:520px;opacity:.5}
.logo{left:70px;top:64px;height:64px}
.brand{left:150px;top:62px;font:800 30px/1 "Outfit";letter-spacing:3px;color:#fff}
.brand small{display:block;margin-top:6px;font:600 24px "Outfit";letter-spacing:3px;color:#9aa3c7}
.tag{left:70px;top:210px;padding:10px 22px;border-radius:99px;background:linear-gradient(90deg,#ec2d7a,#8e44a5);font:700 26px "Outfit";letter-spacing:2px;color:#fff}
.h1{left:66px;top:285px;width:950px;font:400 150px/0.92 "Anton";letter-spacing:1px;color:#fff;text-transform:uppercase}
.h1 em{font-style:normal;background:linear-gradient(90deg,#38c6ff,#7c8cff 50%,#ec2d7a);-webkit-background-clip:text;color:transparent}
.si{left:70px;top:600px;font-family:"Gemunu Libre";font-weight:800;font-size:72px;color:#cfd6ff}
.flow{left:70px;top:740px;width:940px;display:flex;gap:18px;align-items:center}
.node{flex:1;padding:26px 22px;border-radius:24px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(10px);
  font:700 26px/1.2 "Outfit";color:#fff}
.node small{display:block;font:500 24px "Outfit";color:#9aa3c7;margin-top:6px}
.node.hot{background:linear-gradient(135deg,rgba(0,174,239,.35),rgba(46,49,146,.55));border-color:#38c6ff;box-shadow:0 0 50px rgba(0,174,239,.35)}
.arrow{width:46px;height:4px;background:linear-gradient(90deg,#38c6ff,#ec2d7a);border-radius:4px;flex:none}
.list{left:70px;top:960px;display:flex;gap:14px}
.list span{padding:12px 20px;border-radius:14px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);font:600 26px "Outfit";color:#e7eaff}
.cta{left:70px;top:1120px;width:940px;height:140px;border-radius:30px;background:linear-gradient(100deg,#ec2d7a,#8e44a5 55%,#2e3192);display:flex;align-items:center;justify-content:space-between;padding:0 44px;
  box-shadow:0 30px 70px rgba(236,45,122,.35)}
.cta b{font:400 64px "Bebas Neue";letter-spacing:2px;color:#fff}
.cta div{text-align:right;font:700 26px/1.35 "Outfit";color:#fff}
.cta div small{display:block;font:500 24px "Outfit";opacity:.85}
</style>
<div class="abs bg"></div><div class="abs orb o1"></div><div class="abs orb o2"></div>
<div class="abs net" data-network="30,#7c8cff,5"></div>
<svg class="abs logo" viewBox="0 0 64 64" width="64" height="64"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ec2d7a"/><stop offset=".5" stop-color="#8e44a5"/><stop offset="1" stop-color="#00aeef"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#lg)"/><path d="M20 16v32h24" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="44" cy="20" r="5" fill="#fff"/></svg>
<div class="abs brand">LUMI AI<small>AUTOMATE · INNOVATE · ELEVATE</small></div>
<div class="abs tag">AI AUTOMATION FOR SRI LANKAN BUSINESS</div>
<div class="abs h1">Stop doing it<br><em>by hand.</em></div>
<div class="abs si">වැඩ ටික AI එකට දෙන්න.</div>
<div class="abs flow"><div class="node">Inquiries<small>FB · Web · WhatsApp</small></div><i class="arrow"></i>
  <div class="node hot">LUMI AI<small style="color:#cfeeff">replies · sorts · follows up</small></div><i class="arrow"></i>
  <div class="node">Your team<small>focuses on sales</small></div></div>
<div class="abs list"><span>Custom software</span><span>AI automations</span><span>Smart chatbots</span></div>
<div class="abs cta"><b>Book a free demo</b><div>072 288 2344<small>lumi-automation.com · Malabe</small></div></div>
<div class="abs vignette" style="inset:0;--vig:rgba(0,0,0,.35)"></div><div class="abs grain" style="inset:0;--grain:.06"></div>`;

export const DEMO_REEL = `<style>
.bg{inset:0;background:radial-gradient(circle at 50% 35%,#24124a 0%,#0a0b1a 60%)}
.orb{left:240px;top:420px;width:600px;height:600px;border-radius:50%;background:#ec2d7a;filter:blur(90px);opacity:.35;animation:pulse 3s ease-in-out infinite alternate}
.w{left:0;right:0;text-align:center;font:400 220px/0.9 "Anton";color:#fff;text-transform:uppercase}
.w1{top:640px;animation:inS .45s .15s cubic-bezier(.2,1.5,.4,1) both,out .3s 1.7s ease-in both}
.w2{top:640px;animation:inS .45s 2.0s cubic-bezier(.2,1.5,.4,1) both,out .3s 3.5s ease-in both}
.w2 em{font-style:normal;background:linear-gradient(90deg,#38c6ff,#ec2d7a);-webkit-background-clip:text;color:transparent}
.si{left:0;right:0;top:700px;text-align:center;font-family:"Gemunu Libre";font-weight:800;font-size:110px;color:#fff;animation:up .5s 3.8s cubic-bezier(.2,.9,.2,1) both,out .3s 5.4s ease-in both}
.card{left:140px;width:800px;padding:34px 40px;border-radius:32px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);font:700 54px "Outfit";color:#fff}
.c1{top:520px;animation:left .45s 5.7s cubic-bezier(.2,.9,.2,1) both,out .3s 7.9s ease-in both}
.c2{top:700px;animation:left .45s 6.1s cubic-bezier(.2,.9,.2,1) both,out .3s 7.9s ease-in both}
.c3{top:880px;animation:left .45s 6.5s cubic-bezier(.2,.9,.2,1) both,out .3s 7.9s ease-in both}
.card b{color:#38c6ff;margin-right:18px}
.end{left:0;right:0;top:640px;text-align:center;animation:up .5s 8.3s cubic-bezier(.2,.9,.2,1) both}
.end h2{margin:0;font:400 150px/0.9 "Bebas Neue";letter-spacing:4px;color:#fff}
.end p{margin:24px 0 0;font:700 52px "Outfit";color:#38c6ff}
.end span{display:inline-block;margin-top:40px;padding:18px 46px;border-radius:99px;background:linear-gradient(90deg,#ec2d7a,#8e44a5);font:800 44px "Outfit";color:#fff}
@keyframes inS{from{opacity:0;transform:scale(1.8);filter:blur(14px)}}
@keyframes up{from{opacity:0;transform:translateY(90px)}}
@keyframes left{from{opacity:0;transform:translateX(-200px)}}
@keyframes out{to{opacity:0;transform:translateY(-70px)}}
@keyframes pulse{to{transform:scale(1.25);opacity:.55}}
</style>
<div class="abs bg"></div><div class="abs orb"></div><div class="abs grid-bg" style="inset:0;--line:rgba(255,255,255,.04);--gap:80px"></div>
<div class="abs w w1" data-sfx="impact">Still typing</div>
<div class="abs w w2" data-sfx="whoosh">every <em>reply?</em></div>
<div class="abs si" data-sfx="swoosh">AI එකට දෙන්න.</div>
<div class="abs card c1" data-sfx="pop"><b>01</b>Auto replies 24/7</div>
<div class="abs card c2" data-sfx="pop"><b>02</b>Leads sorted for you</div>
<div class="abs card c3" data-sfx="pop riser" data-sfx-offset="0"><b>03</b>Follow-ups on time</div>
<div class="abs end" data-sfx="impact chime"><h2>LUMI AI</h2><p>072 288 2344</p><span>Book a free demo</span></div>
<div class="abs vignette" style="inset:0"></div><div class="abs grain" style="inset:0;--grain:.06"></div>`;
