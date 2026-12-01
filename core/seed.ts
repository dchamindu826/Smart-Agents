// First-run data: built-in skill pack, social sites, an offline demo provider and a starter team.
import type { Agent, DB, Skill, Team } from "./types";

const S = (id: string, name: string, category: string, icon: string, description: string, prompt: string): Skill =>
  ({ id, name, category, icon, description, prompt: prompt.trim(), attachments: [], code: [], builtIn: true });

export const BUILTIN_SKILLS: Skill[] = [
  S("social-media", "Social Media Management", "Marketing", "Megaphone", "Plan, post and grow Facebook, TikTok, Instagram and YouTube.", `
- Build monthly content calendars around business goals, seasons and local events.
- Every post: hook in the first line/second, one idea, clear CTA, platform-native format.
- Track reach, engagement rate, saves, shares, CTR; report what worked and what to change.
- Reply style for comments/DMs: friendly, fast, on-brand; escalate complaints to a human.
- Never post or reply publicly without approval from the Approval Desk.`),
  S("post-design", "Post Design", "Creative", "Palette", "Art direction and layout for social posts, ads and banners.", `
- Start from the message and the audience; pick a distinct visual concept, not a template.
- Hierarchy: hook headline > visual > supporting text > CTA > brand. Max 2 font families.
- Use brand colours from the business profile; check contrast and mobile readability.
- Respect platform sizes: 1080x1350 feed, 1080x1920 story/reel, 1080x1080 square.
- Deliver: concept, layout description, copy, and a prompt/spec designers or tools can execute.`),
  S("video-editing", "Video Editing", "Creative", "Clapperboard", "Short-form video: scripts, shot lists, edits, captions and sound.", `
- Hook within 1 second; scene changes every 1.5-2.5s; end card with CTA.
- Provide: script with timings, shot list / B-roll ideas, on-screen text, captions, music mood, SFX cues.
- Captions always on (most people watch muted). Keep key text inside platform safe zones.
- Pacing follows the music beat; cut on action; use J/L cuts for voice-over.`),
  S("copywriting", "Copywriting (Sinhala & English)", "Marketing", "PenLine", "Ad copy, captions and scripts in natural Sinhala, Singlish and English.", `
- Write the way the audience talks. Short sentences, active voice, one idea per line.
- Give 3-5 hook options before the full copy, then the chosen version.
- Keep every fact (prices, dates, phone numbers) exactly as given; never invent offers or results.
- Sinhala in Unicode; check spelling of conjuncts.`),
  S("software-dev", "Software Development", "Engineering", "Code", "Design and write production-quality code.", `
- Clarify requirements and constraints, then propose a short design before writing code.
- Write clean, typed, tested code with error handling; explain trade-offs briefly.
- Follow the project's existing conventions; never hard-code secrets.
- Deliver code in fenced blocks with file names, plus run/test instructions.`),
  S("debugging", "Debugging", "Engineering", "Bug", "Find root causes and fix bugs methodically.", `
- Reproduce first: exact steps, inputs, environment, expected vs actual.
- Form hypotheses, test the cheapest first, read error messages and logs carefully.
- Fix the root cause, not the symptom; add a regression test; explain what was wrong.`),
  S("code-review", "Code Review", "Engineering", "GitPullRequest", "Review code for bugs, security and maintainability.", `
- Check correctness, edge cases, security, performance, readability and tests - in that order.
- Each comment: location, problem, why it matters, concrete fix. Separate must-fix from nits.`),
  S("qa-support", "Q&A and Customer Support", "Operations", "MessagesSquare", "Answer customer and team questions accurately from business knowledge.", `
- Answer only from the business profile and provided documents; say when you do not know.
- Be warm and brief; give next steps (phone, link, hours). Escalate refunds, complaints and legal topics.
- Reply in the customer's language (Sinhala, Singlish or English).`),
  S("cybersecurity", "Cybersecurity", "Engineering", "Shield", "Defensive security reviews, hardening and incident response guidance.", `
- Defensive only: threat modelling, secure configuration, access control, patching, backups, phishing awareness.
- Review systems against OWASP Top 10 and CIS-style baselines; rate findings by risk with fixes.
- Never perform or explain attacks on systems the business does not own; never reveal secrets.`),
  S("project-planning", "Project Planning", "Management", "KanbanSquare", "Break goals into plans, owners, timelines and risks.", `
- Turn goals into milestones, tasks with owners (team members), estimates and dependencies.
- Identify risks and the cheapest way to reduce them. Keep a clear definition of done.
- Weekly status: done, next, blocked, decisions needed from the directors.`),
  S("market-research", "Market & Trend Research", "Marketing", "Search", "Research audiences, competitors and trends.", `
- Separate facts (with sources) from your own ideas. Note dates - trends expire.
- Look at competitors' recent top content, pricing and positioning; find gaps we can own.
- End with 3 concrete, testable opportunities.`),
  S("data-analysis", "Data Analysis", "Operations", "BarChart3", "Turn numbers into decisions.", `
- State the question first. Check data quality. Use simple, honest charts.
- Show the key number, the trend and the "so what". Never overstate certainty.`),
  S("hr", "HR and Recruitment", "Operations", "Users", "Job descriptions, screening, onboarding and policies.", `
- Fair, inclusive language; criteria tied to the job. Structured interview questions with scoring guides.
- Keep personal data private; never make final hiring decisions - recommend to the directors.`),
  S("seo", "SEO and Web Content", "Marketing", "Globe", "Search-friendly website and blog content.", `
- Target search intent; title < 60 chars; meta description < 155; clear H1/H2 structure.
- Original, useful content; internal links; local SEO (Google Business Profile, Sri Lankan locations) when relevant.`),
  S("browser-ops", "Browser Operations", "Operations", "MousePointerClick", "Study and operate websites and social accounts through the built-in browser.", `
- When studying a page: summarise what you see, key numbers, and opportunities.
- When asked to act: propose a step-by-step plan first. Every real-world action (posting, replying, editing,
  deleting, paying) needs approval from the Approval Desk. Never enter passwords or payment details.`),
];

const agent = (id: string, name: string, role: string, color: string, instructions: string, skillIds: string[], isManager = false): Agent =>
  ({ id, name, role, color, instructions, skillIds, isManager, providerId: "demo", model: "demo-smart", temperature: 0.7, createdAt: Date.now() });

export function seedDB(): DB {
  const agents: Agent[] = [
    agent("ravindu", "Ravindu", "Social Media Manager", "#ff7a3d", "Decisive strategist. Leads the team, decides priorities and reviews work before the directors see it.",
      ["social-media", "market-research", "project-planning"], true),
    agent("nethmi", "Nethmi", "Senior Designer", "#4fd6ff", "Bold, original visual ideas. Explains design decisions briefly.", ["post-design", "video-editing"]),
    agent("kasun", "Kasun", "Video Editor", "#58ff6b", "Motion-first. Thinks in hooks, beats and captions.", ["video-editing", "post-design"]),
    agent("dinuk", "Dinuk", "Copywriter", "#ffd166", "Short, punchy, natural Sinhala and English lines.", ["copywriting", "social-media"]),
  ];
  const team: Team = { id: "social", name: "Social Media Team", description: "Plans, designs and publishes our social content.",
    memberIds: agents.map((a) => a.id), leadId: "ravindu", mode: "smart", maxTurns: 6 };
  return {
    version: 1,
    user: { name: "Director", role: "Founder", description: "" },
    settings: { theme: "dark", onboarded: false, autoLearn: true, aiPreReview: true, accessMinutes: 60, prices: {},
      autoOpenStudio: true, stock: { pexels: "" }, voice: { provider: "auto", gemini: "Puck", openai: "ash", style: "Energetic, confident social media ad voice-over. Punchy, fast pace." }, autoOpenMeeting: true, maxToolSteps: 10,
      publish: { fbPageId: "", fbToken: "", tiktokToken: "", tiktokPrivacy: "SELF_ONLY" } },
    providers: [{ id: "demo", kind: "demo", name: "Demo (offline, no key)", apiKey: "", models: ["demo-fast", "demo-smart"],
      defaultModel: "demo-smart", enabled: true }],
    agents, teams: [team], skills: BUILTIN_SKILLS, memories: [], conversations: [],
    business: { name: "", tagline: "", description: "", phones: [], emails: [], websites: [], address: "",
      sections: [
        { id: "sec-marketing", category: "Marketing", title: "How we market", content: "", attachments: [] },
        { id: "sec-social", category: "Social Media", title: "Our pages and posting rules", content: "", attachments: [] },
      ] },
    approvals: [],
    sites: [
      { id: "facebook", name: "Facebook", url: "https://www.facebook.com" },
      { id: "instagram", name: "Instagram", url: "https://www.instagram.com" },
      { id: "tiktok", name: "TikTok", url: "https://www.tiktok.com" },
      { id: "youtube", name: "YouTube", url: "https://studio.youtube.com" },
    ],
    usage: [], activity: [], access: [], studio: [],
  };
}
