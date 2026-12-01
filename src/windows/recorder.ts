// Record this window (Studio / Meeting) to a video file - for marketing clips of the agents at work.
import { useRef, useState } from "react";
import { api } from "../api";
import { useCore } from "../core";

export function useRecorder(name: string) {
  const { toast } = useCore();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<any>(null);

  const start = async () => {
    if (!api.desktop) { toast("Recording works in the desktop app", "error"); return; }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false });
      const chunks: Blob[] = [];
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
      const r = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const bytes = new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer());
        toast("Saving the recording...");
        const path = await api.saveRecording(bytes, `${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}`);
        toast(`Recording saved: ${path}`, "success");
      };
      r.start(1000);
      rec.current = r; setRecording(true); setSeconds(0);
      timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch (e: any) { toast(`Could not record: ${e.message}`, "error"); }
  };
  const stop = () => { rec.current?.stop(); rec.current = null; setRecording(false); clearInterval(timer.current); };
  return { recording, seconds, toggle: () => (recording ? stop() : start()) };
}
