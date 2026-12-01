// Safe bridge between the UI and the engine in the main process.
import { contextBridge, ipcRenderer, webUtils } from "electron";

contextBridge.exposeInMainWorld("smartAgents", {
  call: (method: string, ...args: any[]) => ipcRenderer.invoke("core", method, args),
  on: (cb: (e: any) => void) => {
    const h = (_: unknown, e: any) => cb(e);
    ipcRenderer.on("core:event", h);
    return () => ipcRenderer.removeListener("core:event", h);
  },
  openWindow: (kind: "studio" | "meeting", id: string) => ipcRenderer.invoke("open-window", kind, id),
  saveRecording: (bytes: Uint8Array, name: string) => ipcRenderer.invoke("save-recording", bytes, name),
  showFile: (p: string) => ipcRenderer.invoke("show-file", p),
  openFile: (p: string) => ipcRenderer.invoke("open-file", p),
  pathForFile: (f: File) => { try { return webUtils.getPathForFile(f); } catch { return ""; } },
  platform: process.platform,
  desktop: true,
});
