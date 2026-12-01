import { chat, listModels } from "../core/providers";
const calls: any[] = [];
const replies: Record<string, any> = {
  "api.openai.com/v1/models": { data: [{ id: "gpt-5" }, { id: "gpt-4o-mini" }, { id: "whisper-1" }, { id: "gpt-4o-realtime-preview" }, { id: "o3" }] },
  "api.anthropic.com/v1/models": { data: [{ id: "claude-opus-5-5" }, { id: "claude-sonnet-5-5" }] },
  "generativelanguage.googleapis.com/v1beta/models?": { models: [{ name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] }, { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] }] },
  "openrouter.ai/api/v1/models": { data: [{ id: "meta-llama/llama-4" }] },
  "api.openai.com/v1/chat/completions": { choices: [{ message: { content: "hi from gpt" } }], usage: { prompt_tokens: 11, completion_tokens: 3 } },
  "api.anthropic.com/v1/messages": { content: [{ type: "text", text: "hi from claude" }], usage: { input_tokens: 12, output_tokens: 4 } },
  ":generateContent": { candidates: [{ content: { parts: [{ text: "hi from gemini" }] } }], usageMetadata: { promptTokenCount: 13, candidatesTokenCount: 5 } },
};
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  calls.push({ url, init });
  const key = Object.keys(replies).find((k) => url.includes(k))!;
  return { ok: true, status: 200, text: async () => JSON.stringify(replies[key]) };
};
const ok = (c: any, m: string) => { if (!c) { console.error("FAIL", m); process.exit(1); } console.log("ok -", m); };
const img = "data:image/png;base64,AAAA";
(async () => {
  ok(JSON.stringify(await listModels({ id: "o", kind: "openai", name: "", apiKey: "sk-1", models: [], enabled: true })) === '["gpt-4o-mini","gpt-5","o3"]', "openai models filtered (no audio/realtime)");
  ok(calls.at(-1).init.headers.Authorization === "Bearer sk-1", "openai auth header");
  ok((await listModels({ id: "a", kind: "anthropic", name: "", apiKey: "ak", models: [], enabled: true })).length === 2, "anthropic models");
  ok(calls.at(-1).init.headers["x-api-key"] === "ak" && calls.at(-1).init.headers["anthropic-version"], "anthropic headers");
  ok(JSON.stringify(await listModels({ id: "g", kind: "gemini", name: "", apiKey: "gk", models: [], enabled: true })) === '["gemini-2.5-pro"]', "gemini models (generateContent only)");
  ok((await listModels({ id: "r", kind: "compatible", name: "", apiKey: "rk", baseUrl: "https://openrouter.ai/api/v1/", models: [], enabled: true }))[0] === "meta-llama/llama-4", "openai-compatible models");
  const msgs = [{ role: "user" as const, text: "hello", images: [img] }];
  let r = await chat({ id: "o", kind: "openai", name: "", apiKey: "sk", models: [], enabled: true }, { model: "gpt-5", system: "S", messages: msgs, temperature: 0.5 });
  let body = JSON.parse(calls.at(-1).init.body);
  ok(r.text === "hi from gpt" && r.input === 11 && r.output === 3, "openai chat + usage");
  ok(body.messages[0].role === "system" && body.messages[1].content[0].type === "image_url" && body.max_completion_tokens && body.temperature === undefined, "openai body (system, image, gpt-5 params)");
  r = await chat({ id: "a", kind: "anthropic", name: "", apiKey: "ak", models: [], enabled: true }, { model: "claude-opus-5-5", system: "S", messages: msgs });
  body = JSON.parse(calls.at(-1).init.body);
  ok(r.text === "hi from claude" && r.input === 12, "claude chat + usage");
  ok(body.system === "S" && body.messages[0].content[0].type === "image" && body.messages[0].content[0].source.media_type === "image/png", "claude body (system, image block)");
  r = await chat({ id: "g", kind: "gemini", name: "", apiKey: "gk", models: [], enabled: true }, { model: "gemini-2.5-pro", system: "S", messages: [...msgs, { role: "assistant", text: "a" }, { role: "user", text: "b" }], json: true });
  body = JSON.parse(calls.at(-1).init.body);
  ok(r.text === "hi from gemini" && r.output === 5, "gemini chat + usage");
  ok(body.systemInstruction.parts[0].text === "S" && body.contents[1].role === "model" && body.generationConfig.responseMimeType === "application/json" && body.contents[0].parts[0].inline_data, "gemini body (system, roles, json, image)");
  console.log("ALL PROVIDER TESTS PASSED");
})();
