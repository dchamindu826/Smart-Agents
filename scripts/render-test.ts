import { app } from "electron";
import fs from "node:fs";
import { renderPoster, renderVideo } from "../electron/render";
import { finishReel } from "../electron/audio";
app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  const dir = "/tmp/sa-render"; fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync("/home/claude/ai-agency/examples/edu/teacher_placeholder.svg", dir + "/teacher_placeholder.svg");
  const t0 = Date.now();
  const r = process.env.ONLY_VIDEO ? {issues:[],outline:[]} as any : await renderPoster(fs.readFileSync("/home/claude/ai-agency/examples/edu/poster.html", "utf8"), 1080, 1080, dir + "/poster.png", dir, "facebook_feed");
  console.log("poster", Date.now() - t0, "ms issues", r.issues.length, "outline", r.outline.length, r.outline.slice(0, 3));
  const t1 = Date.now();
  const v = await renderVideo(fs.readFileSync("/home/claude/ai-agency/examples/variety/kinetic_reel.html", "utf8"), 1080, 1920, 3, dir + "/reel.mp4", dir);
  console.log("video 3s", Date.now() - t1, "ms cues", v.cues.length);
  const t2 = Date.now();
  await finishReel(dir + "/reel.mp4", dir + "/reel_sound.mp4", 3, dir + "/work", { mood: "hype", cues: v.cues });
  console.log("sound", Date.now() - t2, "ms");
  app.quit();
});
