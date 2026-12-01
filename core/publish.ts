// Direct publishing: Facebook Page (Graph API) and TikTok (Content Posting API).
import type { PublishSettings } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

export async function publishFacebook(cfg: PublishSettings, bytes: Uint8Array, mime: string, caption: string): Promise<string> {
  if (!cfg.fbPageId || !cfg.fbToken) throw new Error("Add your Facebook Page ID and Page access token in Setup > Publishing");
  const isVideo = mime.startsWith("video/");
  const form = new FormData();
  form.append("access_token", cfg.fbToken);
  form.append(isVideo ? "description" : "caption", caption);
  form.append("source", new Blob([bytes as any], { type: mime }), isVideo ? "video.mp4" : "post.png");
  const url = isVideo ? `https://graph-video.facebook.com/v21.0/${cfg.fbPageId}/videos` : `${GRAPH}/${cfg.fbPageId}/photos`;
  const r = await fetch(url, { method: "POST", body: form });
  const b: any = await r.json().catch(() => ({}));
  if (!r.ok || b.error) throw new Error(`Facebook: ${b.error?.message ?? r.status}`);
  return `post id ${b.post_id ?? b.id}`;
}

export async function publishTikTok(cfg: PublishSettings, bytes: Uint8Array, mime: string, caption: string): Promise<string> {
  if (!cfg.tiktokToken) throw new Error("Add your TikTok access token in Setup > Publishing");
  if (!mime.startsWith("video/")) throw new Error("TikTok direct upload supports videos. Render a reel, or post photos from the TikTok app.");
  const headers = { Authorization: `Bearer ${cfg.tiktokToken}`, "Content-Type": "application/json; charset=UTF-8" };
  const init = await fetch("https://open.tiktokapis.com/v2/post/publish/video/init/", { method: "POST", headers, body: JSON.stringify({
    post_info: { title: caption.slice(0, 2200), privacy_level: cfg.tiktokPrivacy || "SELF_ONLY" },
    source_info: { source: "FILE_UPLOAD", video_size: bytes.length, chunk_size: bytes.length, total_chunk_count: 1 } }) });
  const ib: any = await init.json().catch(() => ({}));
  if (!init.ok || ib.error?.code && ib.error.code !== "ok") throw new Error(`TikTok: ${ib.error?.message ?? init.status}`);
  const up = await fetch(ib.data.upload_url, { method: "PUT", body: bytes as any,
    headers: { "Content-Type": "video/mp4", "Content-Range": `bytes 0-${bytes.length - 1}/${bytes.length}` } });
  if (!up.ok) throw new Error(`TikTok upload failed: ${up.status}`);
  return `publish id ${ib.data.publish_id}`;
}
