// Renders every style template with sample copy: posts -> PNG, videos -> MP4 (with sound). Usage:
//   npx esbuild scripts/template-preview.ts --bundle --platform=node --external:electron --external:ffmpeg-static --outfile=/tmp/tp.js
//   xvfb-run -a npx electron /tmp/tp.js <dir with assets/>
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { renderPoster, renderVideo } from "../electron/render";
import { finishReel } from "../electron/audio";
import { TEMPLATES, buildTemplate, checkSlots } from "../core/templates";

const dir = process.argv[process.argv.length - 1];
const brand = { name: "LUMI AI Solutions", phone: "072 288 2344", website: "lumi-automation.com" };
const S: Record<string, [any, Record<string, string>, string]> = {
  "cinematic-hero": [{ kicker: "Executive payroll automation", headline: "Precision payroll|*zero friction.*", sub: "Sri Lankan payroll, EPF, ETF and attendance - calculated automatically, every month.", cta: "Book a free demo" }, { hero: "assets/gold.jpg" }, "gold"],
  "split-editorial": [{ kicker: "Smart HR by LUMI", headline: "Your HR team,|*finally free.*", points: ["Payroll in minutes, not days", "EPF & ETF filed on time", "Attendance synced automatically"], cta: "See it live" }, { hero: "assets/dash.jpg" }, "ocean"],
  "big-stat": [{ stat: "0", stat_label: "manual payroll errors", headline: "Every rupee counted. *Every month.*", chips: ["EPF / ETF ready", "Bank file export", "Payslips by SMS"], cta: "Get a free demo" }, { hero: "assets/coin.jpg" }, "sunset"],
  "before-after": [{ before_label: "Paper & Excel", after_label: "Smart HR", headline: "කඩදාසි වැඩ අවසන්. *AI එකෙන් පඩි.*", cta: "Switch today" }, { before: "assets/paper.jpg", after: "assets/dash.jpg" }, "mint"],
  "offer-burst": [{ headline: "පඩි ගණන් *AI* එකට|භාර දෙන්න", sub: "EPF, ETF, Payroll සහ Attendance එකම තැනකින්", badge: "FREE DEMO", cta: "Call today" }, {}, "lumi"],
  "minimal-luxury": [{ kicker: "Private payroll suite", headline: "Engineered for|*modern enterprise.*", sub: "Payroll, EPF, ETF and attendance handled with absolute precision.", cta: "Private inquiries" }, { hero: "assets/gold.jpg" }, "gold"],
  "checklist": [{ kicker: "All in one place", headline: "Everything HR.|*One dashboard.*", points: ["Payroll & payslips", "EPF / ETF returns", "Leave & attendance", "WhatsApp alerts"], cta: "Book a demo" }, {}, "ocean"],
  "kinetic-promo": [{ hook: "Still|doing payroll|by hand?", problem: "Hours of Excel, late EPF, angry staff.", points: ["Payroll in 5 minutes", "EPF & ETF on time", "Payslips by SMS"], cta: "Book a free demo" }, { hero: "assets/coin.jpg" }, "sunset"],
  "stat-reel": [{ stat_to: "5", stat_suffix: " min", stat_label: "to run a full payroll", headline: "Smart HR does the *maths.*", cta: "Book a free demo" }, { hero: "assets/gold.jpg" }, "gold"],
  "before-after-reel": [{ before_line: "Files, Excel and late nights.", after_line: "One click. Payroll done.", headline: "Move to *Smart HR.*", cta: "Book a free demo" }, { before: "assets/paper.jpg", after: "assets/dash.jpg" }, "mint"],
};

app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  const outDir = path.join(dir, "out"); fs.mkdirSync(outDir, { recursive: true });
  for (const t of TEMPLATES) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(t.id)) continue;
    const [slots, imgs, pal] = S[t.id];
    const probs = checkSlots(t, slots); if (probs.length) console.log(t.id, "slot problems:", probs);
    const html = buildTemplate(t, slots, imgs, pal, brand);
    const t0 = Date.now();
    if (t.kind === "post") {
      const r = await renderPoster(html, t.width, t.height, path.join(outDir, `${t.id}.png`), dir, "facebook_feed");
      console.log(t.id, Date.now() - t0, "ms", r.issues.map((i: any) => i.problem));
    } else {
      const v = await renderVideo(html, t.width, t.height, t.duration!, path.join(dir, `${t.id}_silent.mp4`), dir);
      await finishReel(path.join(dir, `${t.id}_silent.mp4`), path.join(outDir, `${t.id}.mp4`), t.duration!, path.join(dir, "work_" + t.id), { mood: t.mood as any, cues: v.cues });
      console.log(t.id, Date.now() - t0, "ms cues", v.cues.length);
    }
  }
  app.quit();
});
