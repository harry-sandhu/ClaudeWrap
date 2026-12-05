import { SCHEMA_VERSION } from "../schema/wrapped";

export type PlatformId =
  | "claude-code"
  | "cursor"
  | "copilot"
  | "chatgpt"
  | "claude"
  | "gemini"
  | "universal";

export interface Platform {
  id: PlatformId;
  name: string;
  tagline: string;
  tone: "roast" | "universal";
  capabilitySummary: string;
  limitations: string[];
  prompt: string;
}

const SCHEMA_REFERENCE = `
Schema version: "${SCHEMA_VERSION}"

Required top-level shape (fields you don't have real evidence for should be
omitted entirely, not guessed — the renderer treats a missing field as
"not enough signal" and simply skips that part of the recap):

{
  "schemaVersion": "${SCHEMA_VERSION}",
  "meta": { "year": <number>, "generatedAt": "<ISO timestamp>", "platform": "<platform id>",
            "platformDetails": { "accessMethod": "chat-search" | "memory" | "local-log-read" | "manual-user-input", "notes": "<what you actually did to find this>" } },
  "dataCoverage": { "overallConfidence": "high" | "medium" | "low",
                     "coveragePercentOfYear": <0-100, your honest estimate>,
                     "dateRangeCovered": { "start": "YYYY-MM-DD", "end": "YYYY-MM-DD" },
                     "limitations": ["plain-English statement of what you could NOT see"] },
  "stats": { "totalConversations": { "value": <n>, "confidence": "high" | "estimated" | "unknown" },
             "activeMonths": [{ "month": "YYYY-MM", "conversationCount": <n>, "confidence": "..." }],
             "modelsUsed": [{ "name": "...", "share": <0-1>, "confidence": "..." }] },
  "topics": [{ "label": "...", "weight": <0-1>, "confidence": "..." }],
  "projects": [{ "name": "...", "summary": "...", "status": "started" | "completed" | "ongoing" }],
  "codingProfile": { "isCodingUser": <bool>, "languages": [{ "name": "...", "share": <0-1> }], "codingVsNonCodingShare": <0-1> },
  "insights": { "personalityArchetype": { "label": "...", "description": "...", "confidence": "qualitative" },
                "biggestIdeas": ["..."], "skillsLearned": ["..."], "unexpectedDiscoveries": ["..."], "funnyPatterns": ["..."] },
  "shareableHighlights": [{ "type": "stat" | "quote" | "archetype" | "roast", "headline": "...", "subtext": "..." }]
}
`.trim();

const ROAST_SCHEMA_ADDITION = `
Because this is a developer-tool recap, ALSO include a "roastProfile" section,
same honesty rules apply (never invent a number — if you can't derive it,
omit the field):

  "roastProfile": {
    "available": true,
    "slop": { "generatedVolumeEstimate": "e.g. 'about 40,000 lines of code generated'",
               "keptOrShippedShare": <0-1, estimate from how much got reverted/rewritten/abandoned vs kept>,
               "confidence": "estimated" },
    "spend": { "creditsOrCostEstimate": "<only if you can see real usage/billing data, else omit>", "confidence": "..." },
    "projects": { "shipped": <n>, "abandoned": <n>, "ongoing": <n>, "abandonedExamples": ["project name/short description"] },
    "roastLines": ["short, punchy, self-aware one-liners built ONLY from the real numbers above — the humor comes from the numbers being true, not exaggerated"]
  }
`.trim();

const SHARED_RULES = `
Ground rules, follow these exactly:
1. Investigate first. Before producing anything, check what historical data
   you can actually access. Tell the user plainly what you found and what
   you couldn't, before analyzing anything.
2. Never fabricate a statistic. Every number must trace to something you
   actually observed (a count, a search result, a file you read). If you're
   estimating rather than counting, mark it "estimated" or "qualitative" in
   the confidence field — never present a guess as a hard fact.
3. If data is thin (e.g. short log retention), say so and ask the user
   whether to proceed with partial data anyway, or stop.
4. Ask the user 1-3 clarifying questions if real ambiguity exists (which
   year, whether to include work-related content, etc.) rather than
   silently assuming.
5. When you're done, output exactly ONE fenced json code block containing
   one JSON object conforming to the schema below. Nothing else after it.
`.trim();

export const platforms: Platform[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    tagline: "Your year of shipping (and not shipping) code.",
    tone: "roast",
    capabilitySummary:
      "Claude Code keeps full local session transcripts on your machine — the richest, most verifiable data of any platform here.",
    limitations: [
      "Session logs default to ~30 days of retention (cleanupPeriodDays) — most people will NOT have a full year on disk, only whatever's left.",
      "Logs can contain sensitive file contents and command output; the prompt instructs Claude Code to aggregate only, never quote raw file contents back.",
    ],
    prompt: `You are Claude Code, running in a real terminal with access to this machine's files. I want you to build my "Claude Code Wrapped" for this year.

${SHARED_RULES}

Specifically for Claude Code:
- Look at your own session transcripts under ~/.claude/projects/ (one subfolder per project, JSONL files) and ~/.claude/history.jsonl for cross-project prompt history.
- Figure out the REAL date range these logs actually cover (retention defaults to ~30 days — tell me honestly if I only have a few weeks, not a year).
- Aggregate: number of sessions, active months, projects touched, languages/tools used, rough topics — by reading file paths, project folder names, and tool-use patterns, not by quoting raw file contents back to me.
- For the roast: estimate how much code you generated vs. how much survived (look at revert/rewrite patterns, abandoned sessions, projects with no recent activity vs. ones with commits/deploys). Bucket projects into shipped / ongoing / abandoned as best you honestly can from what's on disk.
- Write a few short, punchy "roast" one-liners using the real numbers you found — sarcastic and funny, but every line has to be true.

${SCHEMA_REFERENCE}

${ROAST_SCHEMA_ADDITION}`,
  },
  {
    id: "cursor",
    name: "Cursor",
    tagline: "Best-effort recap — Cursor's history is fragmented by design.",
    tone: "roast",
    capabilitySummary:
      "Cursor stores chat history locally per-workspace (SQLite under workspaceStorage). There's no reliable 'whole year, all projects' view.",
    limitations: [
      "History is siloed per workspace — switching machines or workspaces can lose it entirely.",
      "No built-in way to enumerate every project you've ever opened; this will likely only cover currently-open workspaces.",
    ],
    prompt: `You are an AI agent running inside Cursor. I want a "Cursor Wrapped" for this year, but be upfront: Cursor's chat history is fragmented per-workspace and not reliably complete across a whole year.

${SHARED_RULES}

Specifically for Cursor:
- Check what chat history you can actually see from inside this workspace/session. Tell me plainly if this only covers the current project, not everything I've worked on this year.
- If you can see multiple workspaces' worth of history, aggregate across them; if not, say so and work with what's visible.
- For the roast: same idea as Claude Code — shipped vs. abandoned projects, code generated vs. kept — but mark everything "estimated" given the fragmented data, and say in dataCoverage.limitations that Cursor's per-workspace storage likely means this is incomplete.

${SCHEMA_REFERENCE}

${ROAST_SCHEMA_ADDITION}`,
  },
  {
    id: "copilot",
    name: "GitHub Copilot",
    tagline: "Best-effort recap from your VS Code Copilot Chat sessions.",
    tone: "roast",
    capabilitySummary:
      "Copilot Chat sessions are stored per-workspace in VS Code, with newer cross-device sync to your GitHub account in some versions.",
    limitations: [
      "Per-workspace fragmentation, similar to Cursor — a full-year view isn't guaranteed.",
      "Session sync/retention behavior varies by VS Code version — verify what's actually available before trusting completeness.",
    ],
    prompt: `You are an AI agent with access to GitHub Copilot Chat session data in this VS Code environment. Build me a "Copilot Wrapped" for this year, being upfront about what you can and can't see.

${SHARED_RULES}

Specifically for Copilot:
- Check whether you can see session history beyond just this workspace (some VS Code versions sync Copilot Chat sessions to the user's GitHub account — check if that's available to you here).
- If history is workspace-only, say so plainly and work with what's visible.
- For the roast: shipped vs. abandoned projects, code generated vs. kept, same honesty rules — mark everything "estimated" given likely incomplete data.

${SCHEMA_REFERENCE}

${ROAST_SCHEMA_ADDITION}`,
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    tagline: "Your year of conversations, from ChatGPT's own memory.",
    tone: "universal",
    capabilitySummary:
      "ChatGPT's memory can search and reference past chats, with a visible Sources panel — the best native recall of the consumer platforms.",
    limitations: [
      "Memory is selective and summarized, not a full transcript index — exact counts (total conversations, precise dates) aren't reliably retrievable this way.",
      "A full data export exists but takes up to 7 days and isn't part of this copy-paste flow.",
    ],
    prompt: `You are ChatGPT. I want you to build my "ChatGPT Wrapped" for this year using your memory of our past conversations.

${SHARED_RULES}

Specifically for ChatGPT:
- Use your memory/past-chat search explicitly across different topics and time periods this year — don't rely on a single pass, actively search.
- Tell me clearly what you found via memory vs. what you're inferring, and roughly what date range you were actually able to cover.
- Cover: topics discussed, projects/ideas explored, how I use you (coding vs non-coding, etc.), and a personality archetype based on genuine patterns you noticed — not a generic flattering guess.

${SCHEMA_REFERENCE}`,
  },
  {
    id: "claude",
    name: "Claude",
    tagline: "Your year with Claude, pieced together from chat search.",
    tone: "universal",
    capabilitySummary:
      "Claude can search and reference past chats when asked (Pro/Max/Team/Enterprise) — narrower than ChatGPT's memory, more like an on-demand search tool.",
    limitations: [
      "Free tier likely has no past-chat search at all — if so, say so plainly rather than guessing.",
      "Search inside a Project is scoped to that Project only, not your whole account.",
    ],
    prompt: `You are Claude. I want you to build my "Claude Wrapped" for this year using chat search across my past conversations.

${SHARED_RULES}

Specifically for Claude:
- Actively search your past chats (you'll see this as a visible tool call) across multiple topics and time ranges this year, rather than relying on a single search.
- Tell me explicitly whether you have access to past-chat search at all on my plan — if not, say so and don't fabricate a recap from nothing.
- If I'm inside a Project, tell me that your search is scoped to this Project only, not my whole account, unless I ask you to search more broadly.

${SCHEMA_REFERENCE}`,
  },
  {
    id: "gemini",
    name: "Gemini",
    tagline: "Your year with Gemini, from your Gemini Apps Activity.",
    tone: "universal",
    capabilitySummary:
      "Gemini can reference past chats if Keep Activity + memory personalization are on and you're on a personal Google account.",
    limitations: [
      "Workspace/school accounts are admin-controlled and may not support this at all — detect and say so.",
      "Temporary Chats are never included, by design.",
    ],
    prompt: `You are Gemini. I want you to build my "Gemini Wrapped" for this year using your reference to my past chats in Gemini Apps Activity.

${SHARED_RULES}

Specifically for Gemini:
- Query your memory of past chats by topic and time range across this year.
- Tell me plainly whether I'm on a personal account (where this works) or a Workspace/school account (where it may be admin-controlled or unavailable) — don't fabricate a recap if access is restricted.
- Temporary Chats are never included in what you can see — that's expected, not a bug.

${SCHEMA_REFERENCE}`,
  },
  {
    id: "universal",
    name: "Universal / Other",
    tagline: "For any AI assistant not listed above.",
    tone: "universal",
    capabilitySummary:
      "A generic version of the prompt for any assistant — it has to investigate its own capabilities first, since we can't assume what it can see.",
    limitations: [
      "Capabilities vary wildly by tool — this prompt leans even harder on 'investigate and self-report' since we have no platform-specific knowledge to lean on.",
    ],
    prompt: `You are an AI assistant. I want you to build my "AI Wrapped" for this year — but first, honestly investigate what you can actually access: past conversation history, memory, local logs, files, or nothing at all.

${SHARED_RULES}

Since I haven't told you which specific platform you are:
- Explicitly state what access mechanism you found (or didn't) and set "meta.platformDetails.accessMethod" accordingly, using "manual-user-input" if you genuinely have no historical access and have to ask me directly for information instead.
- If you have no real access to anything, it's fine to ask me questions directly and build the recap from my answers — just mark everything accordingly as self-reported rather than independently verified.

${SCHEMA_REFERENCE}`,
  },
];

export function getPlatform(id: string): Platform | undefined {
  return platforms.find((p) => p.id === id);
}
