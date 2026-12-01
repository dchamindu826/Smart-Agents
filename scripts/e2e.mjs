// Drives the real Electron app: splash, every page, a live team meeting, approvals.
import { _electron as electron } from "playwright-core";
import fs from "node:fs";
const out = process.argv[2] || "shots";
const userData = "/tmp/sa-e2e-data";
fs.rmSync(userData, { recursive: true, force: true });
const app = await electron.launch({ args: [".", "--no-sandbox", `--user-data-dir=${userData}`], env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: "1" } });
const errors = [];
const splash = await app.firstWindow();
await splash.waitForTimeout(2350);
await splash.screenshot({ path: `${out}/00-splash.png` }).catch(() => {});
// wait for the main window
let main;
for (let i = 0; i < 40 && !main; i++) { await new Promise((r) => setTimeout(r, 250)); main = app.windows().find((w) => w.url().includes("index.html")); }
main.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
main.on("pageerror", (e) => errors.push(String(e)));
await main.waitForSelector(".side", { timeout: 15000 });
await main.setViewportSize?.({ width: 1480, height: 920 });
await main.waitForTimeout(3200);
await main.screenshot({ path: `${out}/01-welcome.png` });
await main.fill(".modal input.input >> nth=0", "Kasun Perera");
await main.fill(".modal input.input >> nth=1", "Founder & CEO");
await main.click("text=Explore with the demo team");
await main.waitForTimeout(500);
await main.screenshot({ path: `${out}/02-office-idle.png` });
// start a team meeting from Home
await main.click("button:has-text('Meet')");
await main.waitForSelector(".composer textarea");
await main.fill(".composer textarea", "Plan our December social media campaign for the ICT class");
await main.click("button:has-text('Send')");
await main.waitForTimeout(400);
await main.click(".nav:has-text('Office')");
await main.waitForTimeout(2600);
await main.screenshot({ path: `${out}/03-office-meeting.png` });
await main.waitForTimeout(1500);
await main.screenshot({ path: `${out}/04-office-meeting-2.png` });
await main.click(".nav:has-text('Chat')");
await main.waitForTimeout(500);
await main.screenshot({ path: `${out}/05-chat-running.png` });
// pause + resume controls
if (await main.$("button:has-text('Pause')")) { await main.click("button:has-text('Pause')"); await main.waitForTimeout(300); await main.screenshot({ path: `${out}/06-chat-paused.png` }); await main.click("button:has-text('Resume')"); }
await main.waitForFunction(() => !document.querySelector("button:has(> svg) + button") || !document.body.innerText.includes("Stop"), null, { timeout: 60000 }).catch(() => {});
await main.waitForTimeout(9000);
await main.screenshot({ path: `${out}/07-chat-done.png` });
// correction -> memory
await main.fill(".composer textarea", "Nethmi, don't use red colours in our posts. Always use our brand blue and pink.");
await main.click("button:has-text('Send')");
await main.waitForTimeout(14000);
for (const [nav, file] of [["Approval Desk", "08-approvals"], ["Staff", "09-staff"], ["Teams", "10-teams"], ["Skills", "11-skills"], ["Business", "12-business"],
  ["Usage & Cost", "13-usage"], ["Setup", "14-setup"], ["Browser", "15-browser"], ["Account", "16-account"]]) {
  await main.click(`.nav:has-text('${nav}')`);
  await main.waitForTimeout(nav === "Browser" ? 2500 : 700);
  await main.screenshot({ path: `${out}/${file}.png` });
}
// approval detail
await main.click(".nav:has-text('Approval Desk')");
await main.waitForTimeout(400);
const card = await main.$(".kcard");
if (card) { await card.click(); await main.waitForTimeout(500); await main.screenshot({ path: `${out}/17-approval-detail.png` }); await main.keyboard.press("Escape"); }
// staff memory tab
await main.click(".nav:has-text('Staff')");
await main.click(".agent-card:has-text('Nethmi') button.right");
await main.click(".tabs button:has-text('Memory')");
await main.waitForTimeout(300);
await main.screenshot({ path: `${out}/18-staff-memory.png` });
await main.click(".tabs button:has-text('AI model')");
await main.screenshot({ path: `${out}/19-staff-model.png` });
await main.click(".modal header .icon-btn");
// light mode
await main.click(".nav:has-text('Office')");
await main.click("button[title='Toggle theme']");
await main.waitForTimeout(600);
await main.screenshot({ path: `${out}/20-office-light.png` });
await main.click(".nav:has-text('Usage & Cost')");
await main.waitForTimeout(600);
await main.screenshot({ path: `${out}/21-usage-light.png` });
const data = JSON.parse(fs.readFileSync(`${userData}/smart-agents-data.json`, "utf8"));
console.log(JSON.stringify({ errors, memories: data.memories.map((m) => [m.agentId, m.text]), approvals: data.approvals.length,
  usage: data.usage.length, msgs: data.conversations.map((c) => c.messages.length), user: data.user.name }, null, 1));
await app.close();
