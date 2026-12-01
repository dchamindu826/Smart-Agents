// Style templates: professionally designed, LOCKED layouts. Agents only fill slots (text + images + palette),
// so every post/video keeps a designer-grade structure instead of a freestyle layout that drifts to "average".

export interface Palette { bg: string; bg2: string; ink: string; muted: string; a1: string; a2: string; onA: string }
export const PALETTES: Record<string, Palette> = {
  lumi:    { bg: "#0b0716", bg2: "#1a0f2e", ink: "#ffffff", muted: "#c9c2dc", a1: "#ec2d7a", a2: "#8e44a5", onA: "#ffffff" },
  ocean:   { bg: "#04101f", bg2: "#0b2343", ink: "#ffffff", muted: "#b8cbe4", a1: "#00aeef", a2: "#2e3192", onA: "#ffffff" },
  gold:    { bg: "#07130e", bg2: "#10261b", ink: "#fbf6e9", muted: "#c9c7b4", a1: "#d4a937", a2: "#f3dc8b", onA: "#14110a" },
  sunset:  { bg: "#0d0712", bg2: "#22101f", ink: "#ffffff", muted: "#e2c9d6", a1: "#ff8a3d", a2: "#c86bfa", onA: "#140a10" },
  mint:    { bg: "#03110f", bg2: "#06231f", ink: "#ffffff", muted: "#b6dcd3", a1: "#19f5a0", a2: "#00b4ff", onA: "#03110f" },
  crimson: { bg: "#0c0607", bg2: "#22090d", ink: "#ffffff", muted: "#e6c4c7", a1: "#ff2d4a", a2: "#ff9f1c", onA: "#ffffff" },
  ivory:   { bg: "#f5f1e8", bg2: "#e9e2d2", ink: "#141414", muted: "#5d584e", a1: "#1f3d2b", a2: "#b8892d", onA: "#f5f1e8" },
};

export interface Brand { name: string; logo?: string; phone?: string; website?: string }
export type Slots = Record<string, any>;
export interface SlotSpec { key: string; hint: string; max?: number; list?: number; optional?: boolean }
export interface ImageSpec { key: string; aspect: "1:1" | "4:5" | "9:16" | "16:9"; brief: string; transparent?: boolean; optional?: boolean }
export interface Template {
  id: string; kind: "post" | "video"; name: string; bestFor: string;
  width: number; height: number; duration?: number; mood?: string;
  slots: SlotSpec[]; images: ImageSpec[];
  build(s: Slots, img: Record<string, string>, p: Palette, b: Brand): string;
}

// ------------------------------------------------------------------ helpers
const SINHALA = /[඀-෿]/;
const esc = (t: any) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** *word* -> accent span; | -> line break */
const rich = (t: any) => esc(t).replace(/\*([^*]+)\*/g, '<span class="acc">$1</span>').replace(/\s*\|\s*/g, "<br>");
const plain = (t: any) => String(t ?? "").replace(/[*|]/g, " ").replace(/\s+/g, " ").trim();
const isSi = (...t: any[]) => t.some((x) => SINHALA.test(String(x ?? "")));
const list = (v: any, n: number) => (Array.isArray(v) ? v : String(v ?? "").split(/\n|;/)).map((x) => String(x).trim()).filter(Boolean).slice(0, n);

/** shared CSS: palette vars, auto-fit, accent, grain, brand row */
function base(p: Palette, extra = "") {
  return `<style>
:root{--bg:${p.bg};--bg2:${p.bg2};--ink:${p.ink};--muted:${p.muted};--a1:${p.a1};--a2:${p.a2};--onA:${p.onA}}
*{box-sizing:border-box;margin:0;padding:0}
#t{position:absolute;inset:0;overflow:hidden;background:var(--bg);color:var(--ink);font-family:Outfit,Poppins,sans-serif}
.acc{background:linear-gradient(90deg,var(--a1),var(--a2));-webkit-background-clip:text;background-clip:text;color:transparent}
.cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.grain{position:absolute;inset:0;pointer-events:none;opacity:.10;mix-blend-mode:overlay;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence baseFrequency='.9' numOctaves='2'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>")}
.vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 40%,transparent 55%,rgba(0,0,0,.55))}
.brand{display:flex;align-items:center;gap:16px;font:700 26px Outfit;letter-spacing:4px;text-transform:uppercase}
.brand img{height:56px;width:auto;border-radius:12px}
.btn{display:inline-flex;align-items:center;gap:14px;padding:22px 38px;border-radius:999px;font:700 32px Outfit;color:var(--onA);background:linear-gradient(90deg,var(--a1),var(--a2));box-shadow:0 18px 50px -12px var(--a1)}
.pill{display:inline-block;padding:10px 22px;border-radius:999px;font:700 24px Outfit;letter-spacing:3px;text-transform:uppercase;color:var(--a1);border:2px solid color-mix(in srgb,var(--a1) 70%,transparent);background:color-mix(in srgb,var(--a1) 14%,transparent)}
.art{position:absolute;inset:0;background:radial-gradient(60% 50% at 30% 30%,color-mix(in srgb,var(--a1) 55%,transparent),transparent 70%),radial-gradient(55% 45% at 75% 60%,color-mix(in srgb,var(--a2) 55%,transparent),transparent 70%),linear-gradient(160deg,var(--bg2),var(--bg))}
${extra}</style>`;
}
/** shrink [data-fit] text until it fits its box (runs after fonts load; kit waits for fonts too) */
const FIT = `<script>(function(){function fit(){document.querySelectorAll('[data-fit]').forEach(function(el){var mn=+(el.dataset.fit||40);var s=parseFloat(getComputedStyle(el).fontSize);
var box=el.parentElement.dataset.box?el.parentElement:el;var mh=+(el.dataset.maxh||0);
while(s>mn&&(el.scrollWidth>el.clientWidth+2||(mh&&el.scrollHeight>mh))){s-=2;el.style.fontSize=s+'px'}})}
fit();if(document.fonts)document.fonts.ready.then(fit)})()</script>`;
const brandRow = (b: Brand, cls = "brand") => `<div class="${cls}">${b.logo ? `<img src="${b.logo}">` : ""}<span>${esc(b.name)}</span></div>`;
const imgOr = (src: string | undefined, cls = "cover", style = "") => src ? `<img class="${cls}" src="${src}" style="${style}">` : `<div class="art" style="${style}"></div>`;
const contact = (b: Brand) => [b.phone, b.website].filter(Boolean).map(esc).join("  ·  ");
const headFont = (si: boolean, latin: string) => si ? `"Gemunu Libre"` : latin;

// ================================================================== POSTS (1080 x 1350)
const cinematic: Template = {
  id: "cinematic-hero", kind: "post", name: "Cinematic Hero", bestFor: "launches, premium services, a single strong visual",
  width: 1080, height: 1350,
  slots: [{ key: "kicker", hint: "small label", max: 32 }, { key: "headline", hint: "2 short lines, *accent* words, | for line break", max: 44 },
    { key: "sub", hint: "one supporting sentence", max: 110 }, { key: "cta", hint: "button text", max: 22 }],
  images: [{ key: "hero", aspect: "4:5", brief: "cinematic full-frame scene, main subject in the upper 55%, dark calm lower third for text, dramatic rim light, no text" }],
  build(s, img, p, b) {
    const si = isSi(s.headline);
    return base(p, `
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35) 0%,transparent 18%,transparent 40%,color-mix(in srgb,var(--bg) 88%,transparent) 66%,var(--bg) 84%)}
.top{position:absolute;left:72px;top:64px;right:72px}
.stack{position:absolute;left:72px;right:72px;bottom:72px;display:flex;flex-direction:column;gap:26px}
.h{font:400 ${si ? 118 : 124}px/0.95 ${headFont(si, "Anton")};text-transform:uppercase;letter-spacing:${si ? 0 : 1}px;white-space:nowrap;overflow:hidden}
.sub{font:400 34px/1.35 Outfit;color:var(--muted);max-width:880px}
.row{display:flex;align-items:center;justify-content:space-between;margin-top:14px}
.ct{font:600 28px Outfit;color:var(--muted);text-align:right;line-height:1.5}`) + `
<div id="t">${imgOr(img.hero, "cover", "object-position:center 30%")}<div class="shade"></div>
<div class="top">${brandRow(b)}</div>
<div class="stack"><div><span class="pill">${esc(s.kicker)}</span></div>
<div class="h" data-fit="70">${rich(s.headline)}</div>
<div class="sub">${esc(s.sub)}</div>
<div class="row"><span class="btn">${esc(s.cta || "Book a free demo")} →</span><span class="ct">${(b.phone ? esc(b.phone) + "<br>" : "") + esc(b.website ?? "")}</span></div></div>
<div class="grain"></div></div>${FIT}`;
  },
};

const editorial: Template = {
  id: "split-editorial", kind: "post", name: "Split Editorial", bestFor: "explaining a service with 3 benefits, B2B, trust",
  width: 1080, height: 1350,
  slots: [{ key: "kicker", hint: "small label", max: 30 }, { key: "headline", hint: "serif headline, *accent*, | line breaks", max: 48 },
    { key: "points", hint: "3 short benefits", list: 3, max: 40 }, { key: "cta", hint: "call to action", max: 26 }],
  images: [{ key: "hero", aspect: "9:16", brief: "tall editorial photo (person at work / product in use), natural light, shallow depth of field, no text" }],
  build(s, img, p, b) {
    const si = isSi(s.headline, ...(s.points ?? []));
    const pts = list(s.points, 3);
    return base(p, `
#t{background:linear-gradient(180deg,var(--bg2),var(--bg))}
.photo{position:absolute;left:600px;top:0;width:480px;height:1350px;clip-path:polygon(18% 0,100% 0,100% 100%,0 100%)}
.photo:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,var(--bg2) 0%,transparent 30%)}
.col{position:absolute;left:72px;top:72px;width:600px;bottom:72px;display:flex;flex-direction:column}
.h{margin-top:28px;font:800 ${si ? 108 : 116}px/1.0 ${headFont(si, '"Abhaya Libre"')};letter-spacing:-1px}
.k{font:700 26px Outfit;letter-spacing:4px;color:var(--a1);text-transform:uppercase}
ol{list-style:none;margin-top:auto;display:flex;flex-direction:column;gap:34px}
li{display:flex;gap:22px;align-items:baseline;font:500 38px/1.3 ${si ? '"Noto Sans Sinhala"' : "Outfit"}}
li b{font:400 52px Anton;color:var(--a1);min-width:60px}
.foot{margin-top:56px;padding-top:30px;border-top:2px solid color-mix(in srgb,var(--ink) 18%,transparent);display:flex;justify-content:space-between;align-items:center;width:900px}
.foot .c{font:700 32px Outfit}.foot .w{font:500 26px Outfit;color:var(--muted)}`) + `
<div id="t"><div class="photo">${imgOr(img.hero)}</div>
<div class="col">${brandRow(b)}<div class="k" style="margin-top:150px">${esc(s.kicker)}</div>
<div class="h" data-fit="60">${rich(s.headline)}</div>
<ol>${pts.map((x, i) => `<li><b>0${i + 1}</b><span>${esc(x)}</span></li>`).join("")}</ol>
<div class="foot"><span class="c acc">${esc(s.cta || "Talk to us")} →</span><span class="w">${contact(b)}</span></div></div>
<div class="grain"></div></div>${FIT}`;
  },
};

const bigStat: Template = {
  id: "big-stat", kind: "post", name: "Big Stat", bestFor: "a number that proves value (hours saved, % faster, customers)",
  width: 1080, height: 1350,
  slots: [{ key: "stat", hint: "the number, e.g. 90% or 24/7 or 3x (must be TRUE)", max: 6 }, { key: "stat_label", hint: "what the number means", max: 40 },
    { key: "headline", hint: "supporting headline, *accent*", max: 50 }, { key: "chips", hint: "3 short proof chips", list: 3, max: 22 }, { key: "cta", hint: "call to action", max: 22 }],
  images: [{ key: "hero", aspect: "4:5", brief: "moody abstract or industry scene, darker tones, lots of depth, no text", optional: true }],
  build(s, img, p, b) {
    const si = isSi(s.headline, s.stat_label);
    return base(p, `
.tint{position:absolute;inset:0;background:linear-gradient(180deg,color-mix(in srgb,var(--bg) 70%,transparent),var(--bg) 78%);}
.duo{position:absolute;inset:0;mix-blend-mode:color;background:var(--a2);opacity:.35}
.top{position:absolute;left:72px;top:64px;right:72px;display:flex;justify-content:space-between;align-items:center}
.stat{position:absolute;left:60px;right:60px;top:250px;font:400 360px/0.9 Anton;letter-spacing:-6px;white-space:nowrap;overflow:hidden;filter:drop-shadow(0 30px 60px color-mix(in srgb,var(--a1) 40%,transparent))}
.lab{position:absolute;left:72px;top:600px;font:700 40px ${si ? '"Noto Sans Sinhala"' : "Outfit"};letter-spacing:${si ? 0 : 3}px;text-transform:uppercase;color:var(--muted)}
.h{position:absolute;left:72px;right:72px;top:720px;font:700 ${si ? 80 : 76}px/1.05 ${headFont(si, "Outfit")};letter-spacing:-1px}
.chips{position:absolute;left:72px;right:72px;top:1010px;display:flex;gap:16px;flex-wrap:wrap}
.chips span{padding:14px 24px;border-radius:16px;font:600 28px Outfit;background:color-mix(in srgb,var(--ink) 8%,transparent);border:1px solid color-mix(in srgb,var(--ink) 16%,transparent)}
.bar{position:absolute;left:0;right:0;bottom:0;height:150px;display:flex;align-items:center;justify-content:space-between;padding:0 72px;background:linear-gradient(90deg,var(--a1),var(--a2));color:var(--onA)}
.bar b{font:800 40px Outfit}.bar span{font:600 28px Outfit}`) + `
<div id="t">${imgOr(img.hero)}<div class="duo"></div><div class="tint"></div>
<div class="top">${brandRow(b)}</div>
<div class="stat acc" data-fit="160">${esc(s.stat)}</div><div class="lab">${esc(s.stat_label)}</div>
<div class="h" data-fit="50" data-maxh="270">${rich(s.headline)}</div>
<div class="chips">${list(s.chips, 3).map((c) => `<span>✓ ${esc(c)}</span>`).join("")}</div>
<div class="bar"><b>${esc(s.cta || "Get started")} →</b><span>${contact(b)}</span></div>
<div class="grain"></div><div class="vig" style="opacity:.6"></div></div>${FIT}`;
  },
};

const beforeAfter: Template = {
  id: "before-after", kind: "post", name: "Before / After", bestFor: "problem vs solution, old way vs automated way",
  width: 1080, height: 1350,
  slots: [{ key: "before_label", hint: "the old way, 2-4 words", max: 26 }, { key: "after_label", hint: "the new way, 2-4 words", max: 26 },
    { key: "headline", hint: "the transformation, *accent*", max: 46 }, { key: "cta", hint: "call to action", max: 24 }],
  images: [{ key: "before", aspect: "16:9", brief: "the painful old way (paper piles, stressed staff), warm dim light, no text" },
    { key: "after", aspect: "16:9", brief: "the same scene solved by technology, clean, bright, futuristic accents in brand colours, no text" }],
  build(s, img, p, b) {
    const si = isSi(s.headline, s.before_label, s.after_label);
    return base(p, `
.half{position:absolute;left:0;right:0;height:560px;overflow:hidden}
.b1{top:0}.b1 img,.b1 .art{filter:grayscale(1) contrast(1.1) brightness(.75)}
.b2{bottom:0}
.tag{position:absolute;left:72px;padding:12px 24px;border-radius:12px;font:800 28px ${si ? '"Noto Sans Sinhala"' : "Outfit"};letter-spacing:${si ? 0 : 2}px;text-transform:uppercase}
.t1{top:440px;background:#111;color:#ff6b6b;border:2px solid #ff6b6b}.t2{bottom:440px;background:linear-gradient(90deg,var(--a1),var(--a2));color:var(--onA)}
.band{position:absolute;left:-20px;right:-20px;top:520px;height:310px;background:var(--bg);transform:skewY(-4deg);box-shadow:0 0 80px rgba(0,0,0,.6)}
.h{position:absolute;left:72px;right:72px;top:560px;height:230px;display:flex;align-items:center;font:800 ${si ? 78 : 74}px/1.04 ${headFont(si, "Outfit")};letter-spacing:-1px}
.brandbox{position:absolute;right:56px;top:48px;padding:12px 20px;border-radius:16px;background:rgba(0,0,0,.55);backdrop-filter:blur(8px)}
.ctab{position:absolute;right:72px;bottom:72px;text-align:right}.ctab .btn{font-size:30px}.ctab div{margin-top:14px;font:600 26px Outfit;color:#fff;text-shadow:0 2px 12px #000}`) + `
<div id="t"><div class="half b1">${imgOr(img.before)}</div><div class="half b2">${imgOr(img.after)}</div>
<div class="band"></div><div class="tag t1">✕ ${esc(s.before_label)}</div><div class="tag t2">✓ ${esc(s.after_label)}</div>
<div class="h"><div data-fit="48" style="width:100%">${rich(s.headline)}</div></div>
<div class="brandbox">${brandRow(b)}</div>
<div class="ctab"><span class="btn">${esc(s.cta || "Switch today")} →</span><div>${contact(b)}</div></div>
<div class="grain"></div></div>${FIT}`;
  },
};

const offerBurst: Template = {
  id: "offer-burst", kind: "post", name: "Offer Burst", bestFor: "offers, discounts, bold Sinhala promos, events",
  width: 1080, height: 1350,
  slots: [{ key: "headline", hint: "BIG bold offer headline (Sinhala works great), | line breaks", max: 40 }, { key: "sub", hint: "one line detail", max: 70 },
    { key: "badge", hint: "badge text e.g. FREE DEMO / 30% OFF / NEW", max: 12 }, { key: "cta", hint: "call to action", max: 24 }],
  images: [{ key: "object", aspect: "1:1", brief: "single hero object or 3D icon representing the service, studio lit, isolated", transparent: true }],
  build(s, img, p, b) {
    const si = isSi(s.headline);
    return base(p, `
#t{background:radial-gradient(70% 55% at 50% 52%,var(--a2),var(--bg) 78%)}
.burst{position:absolute;left:50%;top:640px;width:2000px;height:2000px;margin:-1000px;background:repeating-conic-gradient(from 0deg,color-mix(in srgb,var(--a1) 22%,transparent) 0 6deg,transparent 6deg 15deg);-webkit-mask:radial-gradient(circle,#000 10%,transparent 48%);mask:radial-gradient(circle,#000 10%,transparent 48%)}
.top{position:absolute;left:0;right:0;top:60px;display:flex;justify-content:center}
.h{position:absolute;left:60px;right:60px;top:150px;text-align:center;font:800 ${si ? 120 : 132}px/0.98 ${headFont(si, '"Archivo Black"')};text-transform:uppercase;text-shadow:0 10px 0 color-mix(in srgb,var(--a1) 70%,#000),0 30px 60px rgba(0,0,0,.5)}
.obj{position:absolute;left:290px;top:520px;width:500px;height:500px;object-fit:contain;filter:drop-shadow(0 40px 60px rgba(0,0,0,.6)) drop-shadow(0 0 60px color-mix(in srgb,var(--a1) 50%,transparent))}
.objart{position:absolute;left:340px;top:560px;width:400px;height:400px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff8,transparent 40%),linear-gradient(135deg,var(--a1),var(--a2));box-shadow:0 0 120px var(--a1)}
.badge{position:absolute;right:80px;top:560px;width:230px;height:230px;border-radius:50%;display:grid;place-items:center;text-align:center;padding:20px;transform:rotate(12deg);background:#fff;color:var(--bg);font:900 46px/1 "Archivo Black";box-shadow:0 20px 50px rgba(0,0,0,.45)}
.sub{position:absolute;left:80px;right:80px;top:1050px;text-align:center;font:600 38px ${si ? '"Noto Sans Sinhala"' : "Outfit"}}
.strip{position:absolute;left:60px;right:60px;bottom:60px;height:130px;border-radius:28px;display:flex;align-items:center;justify-content:space-between;padding:0 40px;background:#fff;color:#0b0b0b}
.strip b{font:800 40px Outfit}.strip span{font:700 30px Outfit;color:var(--a2)}`) + `
<div id="t"><div class="burst"></div><div class="top">${brandRow(b)}</div>
<div class="h" data-fit="70" data-maxh="380">${rich(s.headline)}</div>
${img.object ? `<img class="obj" src="${img.object}">` : `<div class="objart"></div>`}
${s.badge ? `<div class="badge" data-fit="26">${esc(s.badge)}</div>` : ""}
<div class="sub">${esc(s.sub)}</div>
<div class="strip"><b>${esc(s.cta || "Call now")}</b><span>${contact(b)}</span></div>
<div class="grain"></div></div>${FIT}`;
  },
};

const luxury: Template = {
  id: "minimal-luxury", kind: "post", name: "Minimal Luxury", bestFor: "premium positioning, executive audience, elegant brand posts",
  width: 1080, height: 1350,
  slots: [{ key: "kicker", hint: "small spaced label", max: 30 }, { key: "headline", hint: "elegant serif headline, *accent*, | line breaks", max: 46 },
    { key: "sub", hint: "one refined sentence", max: 100 }, { key: "cta", hint: "e.g. Private inquiries", max: 24 }],
  images: [{ key: "hero", aspect: "4:5", brief: "luxury still life or abstract sculpture, soft studio light, rich materials (gold, glass, marble), no text" }],
  build(s, img, p, b) {
    const si = isSi(s.headline);
    return base(p, `
#t{background:radial-gradient(80% 60% at 50% 30%,var(--bg2),var(--bg))}
.arch{position:absolute;left:290px;top:150px;width:500px;height:600px;border-radius:250px 250px 24px 24px;overflow:hidden;box-shadow:0 40px 80px rgba(0,0,0,.5);outline:2px solid color-mix(in srgb,var(--a1) 60%,transparent);outline-offset:14px}
.line{position:absolute;left:72px;right:72px;height:1px;background:color-mix(in srgb,var(--a1) 50%,transparent)}
.top{position:absolute;left:0;right:0;top:60px;text-align:center;font:600 24px Outfit;letter-spacing:8px;text-transform:uppercase;color:var(--a1)}
.k{position:absolute;left:0;right:0;top:820px;text-align:center;font:600 24px Outfit;letter-spacing:7px;text-transform:uppercase;color:var(--muted)}
.h{position:absolute;left:80px;right:80px;top:870px;text-align:center;font:700 ${si ? 84 : 88}px/1.05 ${headFont(si, '"Abhaya Libre"')}}
.h .acc{font-style:italic}
.sub{position:absolute;left:150px;right:150px;top:1085px;text-align:center;font:400 30px/1.45 Outfit;color:var(--muted)}
.foot{position:absolute;left:72px;right:72px;bottom:56px;display:flex;justify-content:space-between;font:600 26px Outfit;letter-spacing:3px;text-transform:uppercase}
.foot b{color:var(--a1)}`) + `
<div id="t"><div class="top">${esc(b.name)}</div><div class="arch">${imgOr(img.hero)}</div>
<div class="k">${esc(s.kicker)}</div><div class="h" data-fit="54" data-maxh="210">${rich(s.headline)}</div><div class="sub">${esc(s.sub)}</div>
<div class="line" style="bottom:120px"></div>
<div class="foot"><b>${esc(s.cta || "Private inquiries")}</b><span>${contact(b)}</span></div>
<div class="grain"></div></div>${FIT}`;
  },
};

const checklist: Template = {
  id: "checklist", kind: "post", name: "Checklist", bestFor: "features list, 'everything in one place', comparisons",
  width: 1080, height: 1350,
  slots: [{ key: "kicker", hint: "small label", max: 30 }, { key: "headline", hint: "headline, *accent*, | line breaks", max: 50 },
    { key: "points", hint: "4 features", list: 4, max: 34 }, { key: "cta", hint: "call to action", max: 24 }],
  images: [{ key: "device", aspect: "1:1", brief: "laptop or phone showing a clean dashboard UI, 3/4 angle, isolated", transparent: true, optional: true }],
  build(s, img, p, b) {
    const si = isSi(s.headline, ...(s.points ?? []));
    return base(p, `
#t{background:linear-gradient(155deg,var(--bg2),var(--bg) 60%)}
.glow{position:absolute;right:-200px;bottom:120px;width:800px;height:800px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--a1) 45%,transparent),transparent 65%)}
.top{position:absolute;left:72px;top:64px;right:72px}
.k{position:absolute;left:72px;top:180px}
.h{position:absolute;left:72px;right:72px;top:250px;font:800 ${si ? 86 : 84}px/1.03 ${headFont(si, "Outfit")};letter-spacing:-1.5px}
.list{position:absolute;left:72px;top:560px;width:600px;display:flex;flex-direction:column;gap:26px}
.it{display:flex;align-items:center;gap:20px;padding:30px 30px;border-radius:24px;background:color-mix(in srgb,var(--ink) 7%,transparent);border:1px solid color-mix(in srgb,var(--ink) 14%,transparent);font:600 32px ${si ? '"Noto Sans Sinhala"' : "Outfit"}}
.it i{flex:none;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font:900 26px Outfit;font-style:normal;color:var(--onA);background:linear-gradient(135deg,var(--a1),var(--a2))}
.dev{position:absolute;right:-60px;top:560px;width:560px;height:560px;object-fit:contain;filter:drop-shadow(0 40px 50px rgba(0,0,0,.6))}
.foot{position:absolute;left:72px;right:72px;bottom:64px;display:flex;justify-content:space-between;align-items:center}.foot span{font:600 26px Outfit;color:var(--muted)}`) + `
<div id="t"><div class="glow"></div><div class="top">${brandRow(b)}</div><div class="k"><span class="pill">${esc(s.kicker)}</span></div>
<div class="h" data-fit="54" data-maxh="260">${rich(s.headline)}</div>
<div class="list">${list(s.points, 4).map((x) => `<div class="it"><i>✓</i><span>${esc(x)}</span></div>`).join("")}</div>
${img.device ? `<img class="dev" src="${img.device}">` : ""}
<div class="foot"><span class="btn">${esc(s.cta || "Book a demo")} →</span><span>${contact(b)}</span></div>
<div class="grain"></div></div>${FIT}`;
  },
};

// ================================================================== VIDEOS (1080 x 1920, CSS keyframes + data-sfx)
const motionCss = `
@keyframes slam{0%{opacity:0;transform:scale(1.6)}60%{opacity:1;transform:scale(.96)}100%{opacity:1;transform:scale(1)}}
@keyframes up{0%{opacity:0;transform:translateY(80px)}100%{opacity:1;transform:none}}
@keyframes left{0%{opacity:0;transform:translateX(-120px)}100%{opacity:1;transform:none}}
@keyframes fadeOut{to{opacity:0;transform:translateY(-40px)}}
@keyframes wipe{0%{clip-path:inset(0 100% 0 0)}100%{clip-path:inset(0 0 0 0)}}
@keyframes kb{0%{transform:scale(1.18) translate(2%,2%)}100%{transform:scale(1) translate(0,0)}}
@keyframes pop{0%{opacity:0;transform:scale(.4)}70%{transform:scale(1.08)}100%{opacity:1;transform:scale(1)}}
@keyframes gray{0%{filter:grayscale(1) brightness(.6)}100%{filter:grayscale(0) brightness(1)}}
.a{animation-fill-mode:both}
.scene{position:absolute;inset:0}
.safe{position:absolute;left:80px;right:140px}`;
const at = (name: string, start: number, dur = .6, extra = "") => `style="animation:${name} ${dur}s cubic-bezier(.2,.8,.2,1) ${start}s both${extra ? "," + extra : ""}"`;
const out = (start: number) => `fadeOut .4s ease-in ${start}s forwards`;

const kinetic: Template = {
  id: "kinetic-promo", kind: "video", name: "Kinetic Promo", bestFor: "TikTok/Reels hook-problem-solution promo (12s)",
  width: 1080, height: 1920, duration: 12, mood: "hype",
  slots: [{ key: "hook", hint: "3-5 word hook question, | splits into slams", max: 34 }, { key: "problem", hint: "the pain in one line", max: 60 },
    { key: "points", hint: "3 benefits", list: 3, max: 30 }, { key: "cta", hint: "end card call to action", max: 24 }],
  images: [{ key: "hero", aspect: "9:16", brief: "vertical cinematic scene of the service in action, dramatic light, space at the bottom for text, no text" }],
  build(s, img, p, b) {
    const si = isSi(s.hook, s.problem, ...(s.points ?? []));
    const hook = String(s.hook ?? "").split("|").map((x) => x.trim()).filter(Boolean).slice(0, 3);
    const hf = headFont(si, "Anton");
    return base(p, motionCss + `
.hk{position:absolute;left:60px;right:60px;text-align:center;font:400 ${si ? 150 : 170}px/0.95 ${hf};text-transform:uppercase;text-shadow:0 20px 60px rgba(0,0,0,.6)}
.img{position:absolute;inset:0;overflow:hidden}.img .cover,.img .art{animation:kb 9s linear 2.4s both}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,transparent 30%,var(--bg) 85%)}
.pr{bottom:620px;font:700 ${si ? 70 : 72}px/1.08 ${si ? '"Gemunu Libre"' : "Outfit"}}
.pt{display:flex;align-items:center;gap:24px;margin-top:24px;padding:26px 32px;border-radius:26px;background:color-mix(in srgb,var(--bg) 70%,transparent);backdrop-filter:blur(10px);border:1px solid color-mix(in srgb,var(--ink) 18%,transparent);font:700 48px ${si ? '"Noto Sans Sinhala"' : "Outfit"}}
.pt b{font:400 56px Anton;color:var(--a1)}
.end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px;background:radial-gradient(70% 50% at 50% 45%,var(--bg2),var(--bg))}
.end .brand{font-size:54px}.end .brand img{height:140px}.end .c{font:600 46px Outfit;color:var(--muted)}`) + `
<div id="t">
<div class="scene" style="animation:${out(2.3)}">${hook.map((w, i) => `<div class="hk a ${i === hook.length - 1 ? "acc" : ""}" data-sfx="impact" style="top:${700 + (i - (hook.length - 1) / 2) * 190}px;animation:slam .5s cubic-bezier(.2,.8,.2,1) ${0.15 + i * 0.6}s both">${esc(w)}</div>`).join("")}</div>
<div class="img a" data-sfx="whoosh" ${at("wipe", 2.4, .8)}>${imgOr(img.hero)}<div class="shade"></div></div>
<div class="safe pr a" ${at("up", 3.0, .6, out(5.6))}>${rich(s.problem)}</div>
<div class="safe" style="bottom:420px">${list(s.points, 3).map((x, i) => `<div class="pt a" data-sfx="pop" ${at("left", 6.0 + i * 0.6, .5)}><b>0${i + 1}</b>${esc(x)}</div>`).join("")}</div>
<div class="end a" data-sfx="riser" ${at("up", 9.2, .6)}>
<div class="a" ${at("pop", 9.6, .6)}>${brandRow(b)}</div>
<div class="btn a" data-sfx="chime" style="font-size:60px;padding:38px 72px;animation:pop .6s cubic-bezier(.2,.8,.2,1) 10.1s both">${esc(s.cta || "Book a free demo")}</div>
<div class="c a" ${at("up", 10.5, .5)}>${contact(b)}</div></div>
<div class="grain"></div></div>${FIT}`;
  },
};

const statReel: Template = {
  id: "stat-reel", kind: "video", name: "Stat Reveal Reel", bestFor: "one impressive TRUE number with proof (10s)",
  width: 1080, height: 1920, duration: 10, mood: "inspire",
  slots: [{ key: "stat_to", hint: "the number only, e.g. 90", max: 6 }, { key: "stat_suffix", hint: "e.g. % or + or x or hrs", max: 4 },
    { key: "stat_label", hint: "what it means", max: 40 }, { key: "headline", hint: "headline, *accent*", max: 50 }, { key: "cta", hint: "call to action", max: 24 }],
  images: [{ key: "hero", aspect: "9:16", brief: "vertical moody scene related to the stat, deep shadows, no text" }],
  build(s, img, p, b) {
    const si = isSi(s.stat_label, s.headline);
    const to = Number(String(s.stat_to).replace(/[^\d.]/g, "")) || 90;
    return base(p, motionCss + `
.img{position:absolute;inset:0}.img .cover,.img .art{animation:kb 10s linear 0s both}
.tint{position:absolute;inset:0;background:linear-gradient(180deg,color-mix(in srgb,var(--bg) 55%,transparent),var(--bg) 80%)}
.n{position:absolute;left:0;right:0;top:520px;text-align:center;font:400 380px/1 Anton;letter-spacing:-8px}
.lab{top:930px;text-align:center;font:700 58px ${si ? '"Noto Sans Sinhala"' : "Outfit"};letter-spacing:${si ? 0 : 4}px;text-transform:uppercase;color:var(--muted)}
.h{top:1080px;text-align:center;font:800 104px/1.04 ${headFont(si, "Outfit")}}
.cta{position:absolute;left:0;right:0;bottom:330px;display:flex;flex-direction:column;align-items:center;gap:28px}.cta .c{font:600 44px Outfit;color:var(--muted)}
.top{position:absolute;left:0;right:0;top:200px;display:flex;justify-content:center}.top .brand{font-size:40px}`) + `
<div id="t"><div class="img">${imgOr(img.hero)}</div><div class="tint"></div>
<div class="top a" ${at("up", .2, .6)}>${brandRow(b)}</div>
<div class="n a acc" data-sfx="riser" ${at("pop", .8, .7)}><span data-counter="0,${to},0.9,2.2">0</span>${esc(s.stat_suffix)}</div>
<div class="safe lab a" data-sfx="impact" style="left:80px;right:80px;animation:up .6s cubic-bezier(.2,.8,.2,1) 3.2s both">${esc(s.stat_label)}</div>
<div class="safe h a" data-sfx="whoosh" style="left:80px;right:80px;animation:up .6s cubic-bezier(.2,.8,.2,1) 4.2s both" data-fit="56">${rich(s.headline)}</div>
<div class="cta"><div class="btn a" data-sfx="chime" style="font-size:60px;padding:38px 72px;animation:pop .6s cubic-bezier(.2,.8,.2,1) 6.6s both">${esc(s.cta || "Book a free demo")}</div>
<div class="c a" ${at("up", 7.1, .5)}>${contact(b)}</div></div>
<div class="grain"></div><div class="vig"></div></div>${FIT}`;
  },
};

const baReel: Template = {
  id: "before-after-reel", kind: "video", name: "Before / After Reel", bestFor: "transformation story with a swipe reveal (12s)",
  width: 1080, height: 1920, duration: 12, mood: "upbeat",
  slots: [{ key: "before_line", hint: "the old pain, one line", max: 44 }, { key: "after_line", hint: "the new way, one line", max: 44 },
    { key: "headline", hint: "end headline, *accent*", max: 44 }, { key: "cta", hint: "call to action", max: 24 }],
  images: [{ key: "before", aspect: "9:16", brief: "vertical: the stressful old way (paper, manual work), dim warm light, no text" },
    { key: "after", aspect: "9:16", brief: "vertical: the same scene automated, bright, futuristic UI glow in brand colours, no text" }],
  build(s, img, p, b) {
    const si = isSi(s.before_line, s.after_line, s.headline);
    return base(p, motionCss + `
.ph{position:absolute;inset:0;overflow:hidden}.ph .cover,.ph .art{animation:kb 7s linear both}
.b .cover,.b .art{filter:grayscale(1) brightness(.6)}
.lbl{position:absolute;left:80px;top:260px;padding:14px 28px;border-radius:14px;font:800 40px Outfit;letter-spacing:3px}
.l1{background:#111;color:#ff6b6b;border:3px solid #ff6b6b}.l2{background:linear-gradient(90deg,var(--a1),var(--a2));color:var(--onA)}
.ln{bottom:560px;font:800 ${si ? 78 : 80}px/1.06 ${headFont(si, "Outfit")};text-shadow:0 6px 30px rgba(0,0,0,.8)}
.bar{position:absolute;top:0;bottom:0;width:18px;background:#fff;box-shadow:0 0 60px var(--a1);animation:sweep 1s cubic-bezier(.7,0,.3,1) 4.6s both}
@keyframes sweep{0%{left:-20px;opacity:1}99%{left:1080px;opacity:1}100%{left:1080px;opacity:0}}
.end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:40px;padding:0 80px;text-align:center;background:radial-gradient(70% 50% at 50% 45%,var(--bg2),var(--bg))}
.end .h{font:800 118px/1.02 ${headFont(si, "Outfit")}}.end .c{font:600 46px Outfit;color:var(--muted)}.end .brand{font-size:48px}`) + `
<div id="t">
<div class="ph b">${imgOr(img.before)}</div>
<div class="lbl l1 a" data-sfx="impact" ${at("pop", .3, .5)}>✕ BEFORE</div>
<div class="safe ln a" ${at("up", .8, .6)}>${esc(s.before_line)}</div>
<div class="ph a" data-sfx="whoosh" style="animation:wipe 1s cubic-bezier(.7,0,.3,1) 4.6s both">${imgOr(img.after)}
<div class="lbl l2 a" data-sfx="pop" ${at("pop", 5.7, .5)}>✓ AFTER</div>
<div class="safe ln a" ${at("up", 6.0, .6)}>${esc(s.after_line)}</div></div>
<div class="bar"></div>
<div class="end a" data-sfx="riser" ${at("up", 8.8, .6)}>${brandRow(b)}
<div class="h a" ${at("up", 9.2, .6)}>${rich(s.headline)}</div>
<div class="btn a" data-sfx="chime" style="font-size:60px;padding:38px 72px;animation:pop .6s cubic-bezier(.2,.8,.2,1) 9.8s both">${esc(s.cta || "Book a free demo")}</div>
<div class="c a" ${at("up", 10.2, .5)}>${contact(b)}</div></div>
<div class="grain"></div></div>${FIT}`;
  },
};

export const TEMPLATES: Template[] = [cinematic, editorial, bigStat, beforeAfter, offerBurst, luxury, checklist, kinetic, statReel, baReel];
export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);

/** Fill a template. Missing images fall back to brand-coloured art so the layout never breaks. */
export function buildTemplate(t: Template, slots: Slots, images: Record<string, string>, palette: string | Partial<Palette> | undefined, brand: Brand) {
  const p = typeof palette === "object" && palette ? { ...PALETTES.lumi, ...palette } : PALETTES[String(palette || "lumi")] ?? PALETTES.lumi;
  const clean: Slots = {};
  for (const s of t.slots) clean[s.key] = s.list ? list(slots[s.key], s.list) : slots[s.key] ?? "";
  return t.build(clean, images, p, brand);
}

/** Checks the slots and returns problems the agent must fix (too long, missing). */
export function checkSlots(t: Template, slots: Slots): string[] {
  const out: string[] = [];
  for (const s of t.slots) {
    const v = slots[s.key];
    if (s.list) {
      const l = list(v, 99);
      if (l.length < s.list) out.push(`"${s.key}" needs ${s.list} items (got ${l.length})`);
      l.forEach((x, i) => { if (s.max && plain(x).length > s.max) out.push(`"${s.key}" item ${i + 1} is ${plain(x).length} chars - max ${s.max}`); });
    } else if (!v && !s.optional) out.push(`"${s.key}" is missing`);
    else if (s.max && plain(v).length > s.max) out.push(`"${s.key}" is ${plain(v).length} chars - max ${s.max}. Shorten it.`);
  }
  return out;
}

export function templateGuide() {
  const line = (t: Template) => `- ${t.id} (${t.kind}, ${t.width}x${t.height}${t.duration ? `, ${t.duration}s` : ""}) - ${t.bestFor}\n    slots: ${t.slots.map((s) => `${s.key}${s.list ? `[${s.list}]` : ""}${s.max ? `<=${s.max}` : ""}`).join(", ")}` +
    `\n    images: ${t.images.map((i) => `${i.key} (${i.aspect}${i.transparent ? ", transparent" : ""}${i.optional ? ", optional" : ""}: ${i.brief})`).join("; ")}`;
  return `STYLE TEMPLATES (designer-made, locked layouts - this is how you get agency-level results):
${TEMPLATES.map(line).join("\n")}
Palettes: ${Object.keys(PALETTES).join(", ")} (or {"a1":"#hex","a2":"#hex"} for custom accents).
How to use: 1) pick the template that fits the message (NOT the one used last time), 2) create each image with generate_image using
the template's brief + the topic (correct aspect; transparent when stated), 3) call use_template, 4) look at the render and fix copy if needed.
Copy rules: short and punchy, respect the max lengths, *word* marks the accent word, | is a line break. Contact details and logo are added automatically.`;
}
