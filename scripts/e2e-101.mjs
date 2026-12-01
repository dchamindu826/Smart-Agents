// v1.0.1 end-to-end: a team request opens the Meeting + Studio windows, the designer renders a real PNG and MP4.
import { _electron as electron } from "playwright-core";
import fs from "node:fs";
const out = process.argv[2] || "shots101";
fs.mkdirSync(out, { recursive: true });
const userData = "/tmp/sa-e2e-101";
fs.rmSync(userData, { recursive: true, force: true });
const app = await electron.launch({ args: [".", "--no-sandbox", `--user-data-dir=${userData}`], env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: "1" } });
const errors = [];
const watch = (w, tag) => { w.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: ${m.text()}`); }); w.on("pageerror", (e) => errors.push(`${tag}: ${e}`)); };
await app.firstWindow();
let main;
for (let i = 0; i < 60 && !main; i++) { await new Promise((r) => setTimeout(r, 250)); main = app.windows().find((w) => w.url().includes("index.html") && !w.url().includes("#/")); }
watch(main, "main");
await main.waitForSelector(".side", { timeout: 20000 });
await main.waitForTimeout(2500);
await main.fill(".modal input.input >> nth=0", "Chamindu Dilshan");
await main.fill(".modal input.input >> nth=1", "Founder & Director");
await main.click("text=Explore with the demo team");
await main.waitForTimeout(800);
await main.screenshot({ path: `${out}/01-home.png` });
await main.click("button:has-text('Meet')");
await main.waitForSelector(".composer textarea");
await main.fill(".composer textarea", "Make a Facebook boost post and a short reel for our AI automation service");
await main.click("button:has-text('Send')");
const find = (k) => app.windows().find((w) => w.url().includes(`#/${k}/`));
let meeting, studio;
for (let i = 0; i < 120 && !(meeting && studio); i++) { await new Promise((r) => setTimeout(r, 500)); meeting ??= find("meeting"); studio ??= find("studio"); }
console.log("meeting window:", !!meeting, "studio window:", !!studio);
if (meeting) { watch(meeting, "meeting"); await meeting.setViewportSize?.({ width: 1400, height: 860 }).catch(() => {}); await meeting.waitForTimeout(2500); await meeting.screenshot({ path: `${out}/02-meeting.png` }); }
if (studio) {
  watch(studio, "studio");
  await studio.waitForTimeout(1200); await studio.screenshot({ path: `${out}/03-studio-gathering.png` });
  await studio.waitForSelector(".st-art iframe", { timeout: 60000 }).catch(() => console.log("no artboard"));
  fs.mkdirSync(`${out}/frames`, { recursive: true });
  for (let i = 0; i < 110; i++) { await studio.screenshot({ path: `${out}/frames/f${String(i).padStart(4, "0")}.png` }); await studio.waitForTimeout(60); }
}
if (meeting) { await meeting.waitForTimeout(500); await meeting.screenshot({ path: `${out}/05-meeting-later.png` }); }
// wait for the run to finish
await main.waitForTimeout(70000);
await main.screenshot({ path: `${out}/06-chat.png` });
for (const w of app.windows().filter((w) => w.url().includes("#/studio/"))) { await w.setViewportSize?.({ width: 1560, height: 940 }).catch(() => {}); await w.waitForTimeout(1500); await w.screenshot({ path: `${out}/07-studio-${app.windows().indexOf(w)}.png` }).catch(() => {}); }
await main.click(".nav:has-text('Studio')"); await main.waitForTimeout(700); await main.screenshot({ path: `${out}/08-gallery.png` });
await main.click(".nav:has-text('Approval Desk')"); await main.waitForTimeout(600); await main.screenshot({ path: `${out}/09-approvals.png` });
const card = await main.$(".kcard"); if (card) { await card.click(); await main.waitForTimeout(900); await main.screenshot({ path: `${out}/10-approval-detail.png` }); await main.keyboard.press("Escape"); }
await main.click(".nav:has-text('Setup')"); await main.waitForTimeout(600); await main.screenshot({ path: `${out}/11-setup.png`, fullPage: true });
const db = await main.evaluate(() => window.smartAgents.call("snapshot"));
console.log("jobs:", db.studio.map((j) => `${j.kind}:${j.status}:${j.versions.length}v:${j.versions.map((v) => v.png || v.mp4).join(",")}`));
console.log("approvals:", db.approvals.map((a) => `${a.title}|${a.status}|${a.attachments.map((x) => x.mime + ":" + (x.path ? "file" : "data")).join(",")}`));
console.log("errors:", errors.slice(0, 12));
await app.close();
