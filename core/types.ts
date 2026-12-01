// Shared data model for Smart Agents (main process, renderer and browser preview all use these).

export type ProviderKind = "openai" | "anthropic" | "gemini" | "compatible" | "demo";

export interface ProviderConfig {
  id: string;
  kind: ProviderKind;
  name: string;          // display name, e.g. "ChatGPT (OpenAI)"
  apiKey: string;        // stored locally only; masked when sent to the UI
  baseUrl?: string;      // for OpenAI-compatible providers (OpenRouter, Groq, DeepSeek, Ollama...)
  models: string[];      // fetched automatically after the key is saved
  defaultModel?: string;
  enabled: boolean;
  lastCheck?: { ok: boolean; message: string; ts: number };
}

export interface Price { input: number; output: number } // USD per 1M tokens, entered by the user

export interface Attachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  text?: string;     // extracted text for text/code files (given to the model)
  dataUrl?: string;  // images (shown to vision models) and small binaries; for renders a preview JPEG
  path?: string;     // full-resolution file on disk (renders, videos, downloads)
}

export interface CodeSnippet { id: string; title: string; language: string; code: string }

export interface Skill {
  id: string;
  name: string;
  category: string;
  icon?: string;
  description: string;
  prompt: string;
  attachments: Attachment[];
  code: CodeSnippet[];
  builtIn?: boolean;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  avatar?: string;       // data URL
  color: string;
  instructions: string;  // personality + how they work
  providerId: string;
  model: string;
  skillIds: string[];
  isManager: boolean;    // managers pre-review work on the approval desk and lead teams
  temperature: number;
  createdAt: number;
}

export interface Memory {
  id: string;
  agentId: string;
  text: string;
  kind: "correction" | "preference" | "fact" | "rule";
  source: "auto" | "manual" | "agent";
  ts: number;
}

export interface Team {
  id: string;
  name: string;
  description: string;
  logo?: string;
  memberIds: string[];
  leadId?: string;
  mode: "smart" | "round";  // smart = lead decides who speaks next; round = everyone once, lead sums up
  maxTurns: number;
}

export interface Message {
  id: string;
  role: "user" | "agent" | "system" | "tool";
  agentId?: string;
  text: string;
  attachments?: Attachment[];
  ts: number;
  tokens?: { input: number; output: number };
  status?: "ok" | "skipped" | "error" | "tool-call";
  tool?: string;            // for role "tool": which tool produced this result
  jobId?: string;           // studio job this message belongs to
}

export type ConvStatus = "idle" | "running" | "paused" | "stopping";

export interface Conversation {
  id: string;
  kind: "direct" | "team";
  title: string;
  agentId?: string;
  teamId?: string;
  participantIds: string[];
  messages: Message[];
  status: ConvStatus;
  createdAt: number;
  updatedAt: number;
}

export interface BusinessSection {
  id: string;
  category: string;     // Marketing, Social Media, Development, Project Planning, custom...
  title: string;
  content: string;
  attachments: Attachment[];
}

export interface Business {
  name: string;
  tagline: string;
  description: string;
  logo?: string;
  phones: string[];
  emails: string[];
  websites: string[];
  address: string;
  sections: BusinessSection[];
}

export interface Comment { id: string; by: string; text: string; ts: number } // by = "user" | agentId

export interface ApprovalItem {
  id: string;
  kind: "deliverable" | "access" | "action";
  type: string;              // post, video, code, document, plan, browser...
  title: string;
  content: string;
  attachments: Attachment[];
  requestedBy: string;       // agentId
  convId?: string;
  site?: string;             // access requests
  actions?: BrowserAction[]; // action plans
  status: "pending" | "changes" | "approved" | "rejected" | "published" | "done";
  studioJobId?: string;
  managerReview?: { by: string; verdict: "approve" | "changes"; text: string; ts: number };
  comments: Comment[];
  createdAt: number;
  updatedAt: number;
}

export interface BrowserAction {
  type: "navigate" | "click" | "type" | "scroll" | "wait";
  selector?: string;
  text?: string;
  url?: string;
  amount?: number;
  note?: string;
}

export interface Site { id: string; name: string; url: string; icon?: string }

export interface UsageRecord {
  id: string;
  ts: number;
  providerId: string;
  providerKind: ProviderKind;
  model: string;
  agentId?: string;
  convId?: string;
  purpose: "chat" | "router" | "memory" | "review" | "browser" | "test" | "image" | "voice" | "media";
  input: number;
  output: number;
  cost: number;
}

export interface UserProfile { name: string; role: string; description: string; avatar?: string }

export interface PublishSettings {
  fbPageId: string; fbToken: string;           // Facebook Page id + Page access token (pages_manage_posts)
  tiktokToken: string; tiktokPrivacy: string;  // TikTok Content Posting API user token; privacy level
}

export interface VoiceSettings { provider: "auto" | "gemini" | "openai"; gemini: string; openai: string; style: string }
export interface Settings {
  theme: "dark" | "light";
  voice: VoiceSettings;
  stock: { pexels: string };
  autoOpenStudio: boolean;      // open the live Studio window when an agent starts designing
  autoOpenMeeting: boolean;     // open the Meeting window when a team meeting starts
  maxToolSteps: number;         // tool calls an agent may make in one turn
  publish: PublishSettings;
  onboarded: boolean;
  autoLearn: boolean;           // extract lessons from feedback automatically
  aiPreReview: boolean;         // manager agents review submissions before humans
  accessMinutes: number;        // how long an approved browser access lasts
  prices: Record<string, Price>; // key: model id
}

// ---------------------------------------------------------------- studio
export interface StudioStep {
  id: string; ts: number; agentId?: string;
  type: "brief" | "search" | "read" | "image_search" | "download" | "generate" | "render" | "video" | "review" | "submit" | "note" | "error";
  text: string;
  image?: string;     // preview data URL
  versionId?: string;
}
export interface StudioVersion {
  id: string; n: number; agentId: string; ts: number;
  kind: "post" | "video";
  html: string; width: number; height: number; duration?: number; platform?: string;
  png?: string; preview?: string;   // file path + preview JPEG data URL
  mp4?: string; frames?: string[];  // video file + key frame data URLs
  cues?: { t: number; sfx: string }[]; music?: string; voice?: { t: number; text: string }[];
  issues: any[];
  outline: { tag: string; text: string; x: number; y: number; w: number; h: number }[];
  review?: { by: string; score?: number; verdict: string; notes: string[] };
}
export interface StudioAsset { id: string; name: string; rel: string; path: string; preview?: string; source: string; credit?: string }
export interface StudioJob {
  id: string; title: string; convId?: string; agentId: string;
  kind: "post" | "video";
  status: "working" | "review" | "submitted" | "approved" | "published";
  steps: StudioStep[]; versions: StudioVersion[]; assets: StudioAsset[];
  approvalId?: string; createdAt: number; updatedAt: number;
  template?: string;
  fontCss?: string;
}

export interface Activity { id: string; ts: number; agentId?: string; text: string; convId?: string }

export interface DB {
  version: number;
  user: UserProfile;
  settings: Settings;
  providers: ProviderConfig[];
  agents: Agent[];
  teams: Team[];
  skills: Skill[];
  memories: Memory[];
  conversations: Conversation[];
  business: Business;
  approvals: ApprovalItem[];
  sites: Site[];
  usage: UsageRecord[];
  activity: Activity[];
  access: { agentId: string; site: string; until: number }[];
  studio: StudioJob[];
}

export type OfficeState = "idle" | "thinking" | "talking" | "meeting" | "reviewing" | "waiting" | "browsing";
export interface OfficeStatus { state: OfficeState; convId?: string; text?: string; since: number }

export type CoreEvent =
  | { type: "db" }
  | { type: "office"; office: Record<string, OfficeStatus> }
  | { type: "activity"; activity: Activity }
  | { type: "execute-actions"; approvalId: string; site?: string; actions: BrowserAction[] }
  | { type: "toast"; level: "info" | "error" | "success"; text: string }
  | { type: "studio"; jobId: string; step?: StudioStep }
  | { type: "open-window"; kind: "studio" | "meeting"; id: string };

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
