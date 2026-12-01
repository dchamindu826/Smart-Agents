import { Engine } from "../core/engine";
import { Store } from "../core/store";
let data: string | null = null;
const events: string[] = [];
const store = new Store({ read: () => data, write: (d) => { data = d; } });
const eng = new Engine(store, (e) => events.push(e.type));
const assert = (c: any, m: string) => { if (!c) { console.error("FAIL", m); process.exit(1); } else console.log("ok -", m); };
(async () => {
  const conv = eng.createConversation({ kind: "team", teamId: "social" });
  await eng.sendMessage(conv.id, "Plan our December posts for the ICT class");
  const agentMsgs = conv.messages.filter((m) => m.role === "agent");
  assert(agentMsgs.length >= 3, `team discussion produced ${agentMsgs.length} agent messages`);
  assert(agentMsgs[0].agentId === "ravindu", "lead opens the meeting");
  assert(agentMsgs[agentMsgs.length - 1].agentId === "ravindu", "lead wraps up");
  assert(eng.db.usage.length > agentMsgs.length, `usage recorded (${eng.db.usage.length} calls incl. router)`);
  // memory from feedback
  await eng.sendMessage(conv.id, "Nethmi, don't use red colours in our posts");
  await new Promise((r) => setTimeout(r, 2500));
  const mem = eng.db.memories;
  assert(mem.some((m) => m.agentId === "nethmi"), `memory saved for Nethmi: ${JSON.stringify(mem.map((m) => [m.agentId, m.text]))}`);
  assert(eng.systemPrompt(eng.agent("nethmi")!).includes("don't use red"), "memory injected into Nethmi's prompt");
  // approvals via protocol
  const before = eng.db.approvals.length;
  const d = eng.createConversation({ kind: "direct", agentId: "kasun" });
  (eng as any).processProtocol(eng.agent("kasun"), d, 'Here [[SUBMIT title="Reel script" type="video"]]Scene 1...[[/SUBMIT]] and [[REQUEST_ACCESS site="tiktok" goal="post the reel"]]');
  assert(eng.db.approvals.length === before + 2, "submit + access request created approvals");
  await new Promise((r) => setTimeout(r, 2500));
  const item = eng.db.approvals.find((a) => a.title === "Reel script")!;
  assert(item.managerReview?.by === "ravindu", "manager pre-reviewed the submission");
  await eng.decideApproval(eng.db.approvals.find((a) => a.kind === "access")!.id, "approve");
  assert(eng.hasAccess("kasun", "tiktok"), "access granted after approval");
  // stop mid-run
  const c2 = eng.createConversation({ kind: "team", teamId: "social" });
  const p = eng.sendMessage(c2.id, "Brainstorm 10 ideas");
  setTimeout(() => eng.stop(c2.id), 1200);
  await p;
  assert(c2.status === "idle" && c2.messages.some((m) => /stopped/.test(m.text)), "stop aborts the running meeting");
  // add/remove participant
  eng.removeParticipant(c2.id, "dinuk");
  assert(!c2.participantIds.includes("dinuk"), "remove member mid-conversation");
  eng.addParticipant(c2.id, "dinuk");
  assert(c2.participantIds.includes("dinuk"), "add member back");
  assert(eng.snapshot().providers.every((p) => !p.apiKey || p.apiKey.startsWith("••••")), "keys masked in snapshot");
  console.log("ALL ENGINE TESTS PASSED");
  process.exit(0);
})();
