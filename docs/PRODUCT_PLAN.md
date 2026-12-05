# ClaudeWrap / "AI Wrapped" — Product & Technical Research Plan

Status: **research & planning only** — nothing in this repo has been implemented. This document is the output of the research phase; implementation begins only after the open decisions in §12 are resolved with the founder.

---

## 1. Product Definition

**One sentence:** A website that turns a copy-pasted prompt (run inside the AI tool someone already uses) into a beautiful, Spotify-Wrapped-style recap of their year with AI — without exports, uploads, OAuth, or an account.

**Core loop:**
1. User picks their platform (or "universal") on our site.
2. Site hands them a prompt engineered for that platform's actual capabilities.
3. User runs it in ChatGPT/Claude/Cursor/etc. The AI investigates what it can really see, tells the user what it found and what it couldn't, and produces one JSON blob conforming to our schema.
4. User pastes that JSON back into our site.
5. We validate it client-side and render the Wrapped experience — entirely from that JSON, no server processing required.

**This is not novel as a concept** — see competitive analysis (§3). It *is* executable better than existing attempts, because most competitors either (a) require a raw export upload, (b) hand back unvalidated/unstructured AI prose instead of a schema, or (c) don't visually differentiate at all. Our edge is schema rigor + honesty about data limits + production-grade storytelling UI.

---

## 2. User Journey

```
Landing page
  → "Choose your AI" (ChatGPT / Claude / Claude Code / Gemini / Cursor / Copilot / Universal)
  → Platform-specific instructions page:
       - What this platform can and can't see (set expectations BEFORE they paste the prompt)
       - "Copy Prompt" button
       - Short reassurance on privacy (nothing uploaded, nothing stored unless they choose to save/share)
  → User leaves our site, pastes prompt into their AI tool
  → AI conducts a short interactive investigation (asks permission, checks what's available,
    may ask the user 1-3 clarifying questions), then emits one fenced JSON block
  → User returns, pastes JSON into a textarea on our site
  → Client-side validation (Ajv/Zod against versioned schema)
       - Valid → render Wrapped
       - Invalid/partial → tell them exactly what's wrong/missing, offer to render a
         "partial Wrapped" if core fields are present, never silently fabricate
  → Full-screen story-card experience (swipe/tap through sections, like Spotify Wrapped)
  → End card: shareable image export (canvas-rendered PNG, OG-image style) + optional
    shareable link (see §9 on what that link may/may not contain)
```

Friction points to solve explicitly:
- **Users will mess up the paste.** Need graceful partial-JSON handling, a "fix it for me" affordance (e.g., paste raw AI prose and we re-prompt them to ask the AI to reformat), and clear error messages that name the exact missing field.
- **Users won't trust that nothing is uploaded.** State it on-page, make it true, and let the network tab prove it (no POST on paste when using the no-login/no-save path).
- **The AI conversation itself is the main failure point**, not our website. Prompt engineering is therefore the highest-leverage, highest-risk part of this product — more important than the renderer.

---

## 3. Competitive Analysis

This space is already busy — this is not a greenfield idea, which changes the plan from "build the category" to "out-execute a crowded field."

| Product | Approach | Strengths | Weaknesses / opportunity for us |
|---|---|---|---|
| **OpenAI "Your Year with ChatGPT"** (official, Dec 2025) | Built into ChatGPT itself, native memory/data access | Official, no copy-paste needed, trusted data access | ChatGPT-only; no coding-tool coverage; we can't compete on "official" access but can be the cross-platform layer OpenAI has no incentive to build |
| **Superemotion / "paste a prompt, get a code" tools** | Same copy-paste-prompt mechanic we're proposing | Validates the mechanic works and spreads virally | Thin/no schema validation, no indication of rendering quality or data-limitation honesty; prompts reportedly produce "best guess" stats presented as fact |
| **wrapped.langchain.com** | Upload exported `conversations.json` | Likely more complete data (full export vs. in-chat recall) | Requires the export/upload step we're explicitly avoiding; server-side processing unclear from privacy standpoint |
| **aiwrapped.app, ai-wrapped.pages.dev, MemoryPlugin "AI Wrapped"** | Upload export, process **in-browser** | Good privacy stance (client-side only, nothing to server) — this is the bar to match or beat | Still requires downloading/uploading an export file; multi-platform but not coding-tool-aware |
| **GitHub Copilot / Cursor "Wrapped"-style tools** | N/A — none found with real traction | — | Open gap: nobody is doing a good coding-agent-specific Wrapped (Claude Code, Codex, Cursor, Copilot). This is a believable wedge for a developer-first audience, which also matches who would discover this via GitHub/Claude/dev Twitter |
| **khushalt10/ai-wrapped (GitHub, OSS)** | In-browser, multi-provider exports | Open source, privacy-first precedent | No visible distribution, not a polished consumer product |

**What to take from this:**
- The "paste a prompt, paste back a code" mechanic is proven to go viral (multiple independent tools converged on it), but no one has made it **rigorous** (validated schema, honest confidence/coverage reporting) or **visually excellent**. That's our differentiation, not the mechanic itself.
- In-browser/client-side processing is already the privacy bar in this category — we must at least match it, and our "no upload at all, just paste structured text" approach is a step beyond even that.
- **No one owns the developer-tool angle** (Claude Code, Cursor, Copilot, Codex) with real rigor about what's actually inspectable in each. This is our most defensible initial wedge, and matches the likely early-adopter audience (developers who'd discover this via GitHub/HN/dev Twitter) better than competing head-on for ChatGPT's much larger but already-served general consumer base.
- We should assume a 2026 edition of competing tools exists or will exist by the time we ship; this is not a window we can expect to have alone. Speed to a well-executed MVP matters more than exhaustive scope.

---

## 4. Platform-by-Platform Technical Feasibility

Legend: ✅ reliable, ⚠️ partial/conditional, ❌ not accessible → must fall back to user-reported/manual info, never fabricated stats.

### ChatGPT (web/app)
- ✅ **Memory "reference past chats"**: as of recent updates, ChatGPT can search/recall across past conversations (not just the current one), with a visible "Sources" panel. This is the single best native capability of any platform for this product.
- ⚠️ Memory is **selective and summarized**, not a full transcript index — it decides what's "relevant," so exact counts (total conversations, dates) are not reliably retrievable this way.
- ✅ **Data export** (Settings → Data controls → Export data) gives a full ZIP of conversation history, but takes up to 7 days to arrive and requires leaving the copy-paste flow — out of scope for MVP, but worth a "power user" opt-in path later for users who already have an export sitting around.
- **Prompt strategy:** ask ChatGPT to use its memory/past-chat search explicitly, be told what it found vs. inferred, and to flag when it's estimating rather than counting.

### Claude.ai (web/desktop/mobile)
- ✅ **Chat search** (Pro/Max/Team/Enterprise): Claude can search and reference past chats **when explicitly asked**, shown as a visible tool call.
- ⚠️ Narrower than ChatGPT's memory — described by Anthropic itself as not persistent background memory, more a per-query search tool. Works outside Projects across all chats; inside a Project, search is scoped to that Project only.
- ❌ Free tier: likely no past-chat search at all — must be explicitly handled as "no historical data available" case, not silently degraded.
- **Prompt strategy:** explicitly instruct Claude to invoke chat search repeatedly across topics/time ranges (since it won't proactively enumerate "everything"), and to clearly state Project-scoped vs. global results.

### Claude Code (CLI)
- ✅ **Best raw data of any platform**: full JSONL transcripts at `~/.claude/projects/<slug>/<uuid>.jsonl`, one line per event, plus `~/.claude/history.jsonl` for cross-project prompt history. This is local, inspectable, machine-readable — ideal for structured analysis.
- ⚠️ Default retention is only ~30 days (`cleanupPeriodDays`) — most users will **not** have a full year of logs sitting on disk. Must be stated plainly: Claude Code Wrapped will typically only cover the last month unless the user has changed retention settings.
- ⚠️ Files contain full tool output (file contents, command output) — potentially sensitive. The prompt must instruct Claude Code to extract only aggregate metadata (session counts, dates, languages/tools used, rough topics) and never quote raw file contents back into the JSON output.
- **Prompt strategy:** have Claude Code read its own log directory, aggregate programmatically (it can literally write and run a script to do this, which is a real feasibility advantage unique to this platform), and self-report the actual date range covered — never claim "your year" if only 30 days exist.

### OpenAI Codex (CLI/cloud agent)
- ⚠️ Expect a similar local-session-log pattern to Claude Code (needs direct verification against current Codex CLI docs at implementation time — not yet confirmed in this research pass).
- ❌ Cloud/async Codex runs may not be locally inspectable at all from the CLI's own vantage point.
- **Treat as a "verify before building" platform** — do not assume parity with Claude Code's transcript access without checking Codex's current docs when this prompt gets engineered.

### Gemini (app)
- ✅ Can reference past chats if "Keep Activity" + memory/personalization are on, personal Google accounts, 18+. Chats live in Gemini Apps Activity and can be asked about by topic/timeframe.
- ❌ Workspace/school accounts: activity is admin-controlled, may be undeletable or inaccessible to the user — must detect and branch to "ask your admin" / reduced-scope messaging.
- ❌ Temporary Chats are explicitly excluded from recall — expected and fine, not a bug to work around.
- **Prompt strategy:** ask Gemini to query its own Activity by time range across the target year, and self-report whether it's a personal or Workspace account context.

### Cursor
- ⚠️ Chat history is local SQLite (`state.vscdb`) per-workspace under `workspaceStorage` — **not** something the in-chat AI agent can necessarily introspect across all projects via conversation alone; this likely requires either (a) Cursor's agent running a local file/DB read if permitted, or (b) is out of reach for a pure copy-paste-prompt flow and needs a "manual/estimate" fallback.
- ⚠️ Known reliability problems reported by users (lost history across workspace changes, machine moves) — don't promise completeness even when the mechanism works.
- **This is the shakiest platform technically** — treat as "best effort" tier for MVP: a Cursor-specific prompt that tries workspace-scoped history, explicit about per-workspace fragmentation, and openly tells the user this will likely be incomplete.

### GitHub Copilot (VS Code)
- ⚠️ Local JSON session files per-workspace under `workspaceStorage/*/chatSessions/`, plus a **newer official cross-device sync to GitHub account** (`chat.sessionSync.enabled`), and a `chronicle`/session-history query feature in VS Code docs — this is more promising than Cursor's picture and worth re-checking against current VS Code docs at build time, since this area is actively changing.
- ❌ No general "export my whole year" button; per-workspace fragmentation is the core limitation, same as Cursor.
- **Prompt strategy:** similar best-effort framing to Cursor, but check whether `chronicle`/session-history queries can be driven conversationally — if so, Copilot may end up more capable than Cursor for this use case.

### Cross-cutting conclusions
- **No platform should ever be told to invent numbers.** Every platform prompt must include an explicit instruction: state confidence/coverage, cite what mechanism was used (memory recall vs. search tool call vs. local file read), and mark anything inferred rather than counted as `"estimated": true` in the schema.
- **Coding tools (Claude Code, Copilot, Cursor) are fundamentally a different data regime** (local files, short retention, fragmented by workspace) than consumer chat apps (hosted memory/search, full-year-capable). The schema and UI must support both "rich full-year data" and "thin 30-day snapshot" gracefully — this should be a first-class `dataCoverage` concept, not an edge case.
- **Reliability of Codex's and Copilot's exact current mechanisms is not yet confirmed** — explicitly re-verify current official docs for each before writing their production prompts; do not ship an assumption as fact.

---

## 5. Prompt-Engineering Strategy

Each platform gets its own prompt file, but all follow one template structure:

1. **Investigate first, narrate what you find.** "Before producing anything, check what historical data you can actually access on this platform. Tell the user explicitly what you found (e.g., 'I can search past chats but only when asked directly, covering X date range') before analyzing anything."
2. **Guide the user through gaps.** If data is thin (e.g., Claude Code's 30-day default retention), the AI should say so and ask the user whether they want to proceed with partial data, extend retention and come back later, or supply the missing year manually.
3. **Never fabricate.** Hard instruction: every statistic must trace to an actual observed count, a tool call result, or be explicitly flagged `estimated`/`qualitative` — guessing and presenting it as exact is the single biggest trust risk for this product.
4. **Ask, don't assume, when it matters.** Allow (and expect) the AI to ask the user 1–3 clarifying questions (e.g., "which year?", "should I include work-related chats?") rather than silently guessing scope.
5. **Emit exactly one fenced JSON block, schema-conformant.** Give the AI the schema (or a link/fenced copy of it) inline in the prompt, plus the current schema version string, so output is self-describing and we can version-check it on paste.
6. **Self-report coverage and confidence per section**, not just once globally — e.g., "topics" might be well-supported while "personality archetype" is necessarily more interpretive; the schema should let the AI mark different confidence per section (see §6).

Prompts are the highest-maintenance asset in this product — they will break as platforms change memory/search behavior (as the research above shows happened multiple times in 2025–2026 alone). Plan for a **prompt versioning and update process** from day one, not as an afterthought.

---

## 6. Unified JSON Schema (draft v1 shape)

Design principles: partial data must be representable without looking broken; every claim should be traceable to a coverage/confidence flag; schema is versioned so the renderer can reject or gracefully degrade on mismatch.

```jsonc
{
  "schemaVersion": "1.0.0",
  "meta": {
    "year": 2026,
    "generatedAt": "2026-12-05T00:00:00Z",
    "platform": "claude" | "chatgpt" | "claude-code" | "codex" | "gemini" | "cursor" | "copilot" | "universal",
    "platformDetails": { "accessMethod": "chat-search" | "memory" | "local-log-read" | "manual-user-input", "notes": "free-text self-report from the AI" }
  },
  "dataCoverage": {
    "overallConfidence": "high" | "medium" | "low",
    "coveragePercentOfYear": 0-100,
    "dateRangeCovered": { "start": "2026-01-01", "end": "2026-11-30" },
    "limitations": ["string, human-readable, e.g. 'Claude Code logs only retain 30 days by default'"]
  },
  "stats": {
    "totalConversations": { "value": 412, "confidence": "high" | "estimated" | "unknown" },
    "activeMonths": [{ "month": "2026-03", "conversationCount": 55, "confidence": "estimated" }],
    "modelsUsed": [{ "name": "Claude Sonnet 5.5", "share": 0.6, "confidence": "estimated" }]
  },
  "topics": [{ "label": "web development", "weight": 0.3, "confidence": "estimated" }],
  "projects": [{ "name": "string", "summary": "string", "status": "started"|"completed"|"ongoing" }],
  "codingProfile": {
    "isCodingUser": true,
    "languages": [{ "name": "TypeScript", "share": 0.4 }],
    "codingVsNonCodingShare": 0.7
  },
  "insights": {
    "personalityArchetype": { "label": "string", "description": "string", "confidence": "qualitative" },
    "biggestIdeas": ["string"],
    "skillsLearned": ["string"],
    "unexpectedDiscoveries": ["string"],
    "funnyPatterns": ["string"]
  },
  "yearOverYear": { "available": false, "previousYear": null },
  "shareableHighlights": [{ "type": "stat"|"quote"|"archetype", "headline": "string", "subtext": "string" }]
}
```

Every numeric/claim-bearing field carries its own `confidence`; every top-level section can be omitted entirely if genuinely unavailable (renderer must treat absence as "not enough signal" and skip that story card gracefully, never show a zero/blank as if it were a real zero).

---

## 7. System Architecture

```
┌─────────────────────────────┐
│  Static site (no backend     │   Platform picker, prompt pages, paste-in UI,
│  required for core flow)     │   client-side validation (Zod/Ajv), renderer
└──────────────┬────────────────┘
               │ (optional, only if user opts in to share/save)
               ▼
┌─────────────────────────────┐
│  Minimal API (serverless)    │   POST /wrapped  → validate → store blob keyed
│                                │   by random ID, TTL'd; GET /wrapped/:id → render
└──────────────┬────────────────┘
               ▼
┌─────────────────────────────┐
│  Storage (only for opt-in    │   Short-TTL KV/blob store, no accounts, no PII
│  sharing, not default path)  │   beyond what's in the user's own pasted JSON
└─────────────────────────────┘
```

Key decision: **the default path never touches our servers.** Validation and rendering happen entirely client-side from the pasted JSON. A server only gets involved if/when the user explicitly chooses "get a shareable link," at which point they're knowingly uploading their Wrapped JSON to us for that purpose — not before.

- **Prompt Engine**: static, versioned prompt templates (one per platform) served from the site; update independently of the renderer release cycle.
- **Validation Engine**: schema validation (Ajv or Zod) runs **in the browser**, before any data could leave the device; checks schema version compatibility, required-field presence, and sanitizes all strings before render (treat every field as untrusted — see §8).
- **Wrapped Renderer**: one engine, data-driven from the validated JSON; every "section" in the schema maps to a story-card component that can render in a reduced/placeholder state when its data is absent.

---

## 8. Privacy & Security Architecture

- **Default: zero server contact.** Paste → validate → render, entirely client-side. This is strictly better than every competitor found in research (who at best do in-browser processing of an *uploaded file*; we don't even require a file).
- **Treat pasted JSON as untrusted user-supplied content**, always — it was generated by a third-party LLM following our instructions, but we don't control that LLM's output. Concretely:
  - Schema-validate strictly (reject unknown/oversized fields, cap string lengths, cap array sizes).
  - Never render any field as raw HTML — text content only, escaped, even inside "insights" free-text fields.
  - No `eval`, no dynamic script construction from pasted content, no following of URLs/links the JSON might contain without explicit user action.
- **Opt-in sharing only.** If/when a shareable link feature ships: explicit "Create a shareable link" action, clear statement of what that uploads (the Wrapped JSON, nothing else), a random unguessable ID (not sequential), a sensible default TTL (e.g., 90 days) with user-triggered early deletion, and no account required to delete your own link (e.g., a deletion token returned at creation time).
- **No accounts for the core flow.** If accounts are added later for premium features, they must be additive, never gating the free core experience.
- **Minimize what the prompts ask the AI to collect.** Prompts should instruct the source AI to aggregate/summarize locally (in its own context) and never ask the user to paste raw conversation transcripts into our site — only the final structured JSON, which is already a step more private than most competitors' "upload your export" model.

---

## 9. Business & Distribution

- **Free core product.** No account, no paywall on the base Wrapped experience — matches the "no friction" product thesis and the fact that every direct competitor found is free.
- **Viral mechanics are the real distribution channel**: shareable, visually excellent end-card images (canvas-rendered PNG sized for Instagram Story / X) are more valuable than any paid acquisition for a seasonal product like this.
- **SEO**: platform-specific landing pages ("ChatGPT Wrapped," "Claude Code Wrapped," "Cursor Wrapped") can each rank independently, mirroring how competitors are already structuring their sites.
- **Plausible premium ideas, not for MVP**: saved/permanent shareable pages, year-over-year comparison once two years of data exist, a nicer PDF/video export, team/organization aggregate Wrapped (bigger privacy lift, bigger B2B opportunity) — explicitly defer all of this past MVP.
- **Seasonality is real**: this is a December-spiking product category (OpenAI's official version shipped Dec 2025; most competitor traffic will cluster there). Plan the MVP ship date around that window, not just "whenever ready."

---

## 10. Design Direction

- Reject generic AI-landing-page tropes: no blue/purple gradient hero, no generic "glowing orb," no stock SaaS dashboard look.
- Spotify Wrapped's playbook to borrow: bold oversized type, one idea per full-bleed screen, high-contrast flat color blocking per section (each story card can have its own palette), snap-scroll/swipe pacing, a consistent "end card" format built for screenshotting.
- Differentiate per platform subtly (e.g., Claude Code's Wrapped can lean into a more "terminal/monospace-meets-playful" visual register vs. a general ChatGPT Wrapped's more universal tone) without fragmenting the core design system.
- This is exactly the kind of visually distinctive, animation-heavy frontend work covered by this environment's creative-frontend-workflow guidance (design tokens first, then deliberate choice of CSS/Canvas vs. heavier tooling, GSAP/motion for story-card transitions) — but **that implementation work has not started**, per this phase's scope.

---

## 10b. "Roast Mode" — the Developer-Wedge Hook (confirmed direction)

The founder has confirmed the developer-tools wedge (§3, §4) as the lead, with a specific twist: for Claude Code / Cursor / Copilot, the Wrapped should not just be a neutral stats recap — it should **roast the user**, meme-style, the way dev Twitter roasts itself about AI-assisted coding. This is the hook that makes the developer edition distinct from the ChatGPT/Claude/Gemini "universal" tone (§10), not a reskin of the same cards.

**What it quantifies (all must be real/derived, never invented — same `confidence`/`estimated` discipline as the rest of the schema, §6):**
- **Slop ratio**: how much code/output was generated vs. how much actually shipped (kept, merged, still in the repo) vs. generated-and-discarded. Best derived from: file churn, revert/rewrite patterns, abandoned branches or sessions, repeated re-generation of the same thing.
- **Money/credit burn**: approximate spend or token/credit usage over the year, where the platform exposes it (e.g., usage/billing pages, API cost dashboards) — explicitly `estimated` unless the platform gives a real number; never guess a dollar figure out of thin air.
- **Projects shipped vs. abandoned**: count of distinct projects/repos touched, bucketed into shipped/ongoing/abandoned (e.g., no activity for N months, or explicit signs like a half-built scaffold never returned to).
- **Actual work done vs. churn**: sessions that produced a merged/kept change vs. sessions that produced nothing durable.

**Tone:** sarcastic, self-aware, meme-pun-friendly ("you generated 40,000 lines this year. You shipped 1,200 of them."), but still honest — the humor comes from truthful, slightly brutal numbers, not from fabricated ones. This is a tone difference, not a data-honesty exception; the "never fabricate" rule from §5 still applies, including to roast lines.

**Schema addition (extends §6's `codingProfile`):**

```jsonc
"roastProfile": {
  "available": true,
  "slop": {
    "generatedVolumeEstimate": "string, e.g. 'lines of code' or 'files created'",
    "keptOrShippedShare": 0.0-1.0,
    "confidence": "estimated" | "unknown"
  },
  "spend": {
    "creditsOrCostEstimate": "string, platform-reported if available, else null",
    "confidence": "high" | "estimated" | "unknown"
  },
  "projects": {
    "shipped": 0,
    "abandoned": 0,
    "ongoing": 0,
    "abandonedExamples": ["string, project name/short description"]
  },
  "roastLines": ["string — short, punchy, meme-style one-liners generated from the above, never from invented numbers"]
}
```

`roastProfile` is specific to the developer-tool platforms (Claude Code, Cursor, Copilot); ChatGPT/Claude/Gemini prompts omit it or set `available: false` unless the user was clearly doing dev work there too. The renderer needs a distinct "roast card" sequence/visual tone (punchier type, more irreverent copy, maybe a mock "report card" or "receipt" motif) that's deliberately different from the warmer, more universal story cards used for the consumer platforms — this is a design-direction fork, not just a data fork, and should be scoped into §10's visual system rather than bolted on separately.

### Data source for `roastProfile`: Relict integration

Rather than asking the source AI to *guess* which projects were shipped vs. abandoned (a weak signal from chat memory alone), the founder's own local project index tool, **Relict** (`github.com/harry-sandhu/Relict`), is vendored into this repo at `tools/relict/` and gives a much stronger, ground-truth signal:

- Relict scans the whole machine read-only into one local SQLite file (`tools/relict/data/relict.db`) and classifies everything into projects/tools/skills/agents, with a `scan_status` per record (`ok`/`missing`/etc.) and relationship edges (`depends_on`, `shares_component_with`).
- Its opt-in `relict deploys` command cross-references locally-scanned projects against the user's **live GitHub repos and Vercel deployments** (via their already-authenticated `gh`/`vercel` CLI sessions) — this is a real, verifiable "shipped" signal (deployed/pushed) vs. "abandoned" (indexed locally, never pushed or deployed, no recent activity), far stronger than an LLM's self-reported guess.
- **Division of responsibility:** Relict's own database stays local and private (same no-telemetry guarantee it already documents) — ClaudeWrap does not upload or transmit it anywhere. The integration is: run Relict locally → derive the `roastProfile.projects` counts (shipped/abandoned/ongoing) and examples from its local data → the *user* (or a script running on their own machine) folds those derived numbers into the JSON blob before pasting it into the ClaudeWrap site, exactly like every other field in the schema. ClaudeWrap's zero-server-contact principle (§8) is unaffected: Relict's database never leaves the machine, only the small set of aggregate numbers it derives do, same as everything else a user pastes in.
- **Status in this repo:** installed and scanned on 2026-12-05 (727 projects, 284,073 records indexed). `relict deploys` (the GitHub/Vercel cross-reference step) has **not** been run yet — it makes live calls to GitHub/Vercel and Relict's own design always asks for confirmation before that happens; this is deliberately left for the founder to trigger explicitly when ready, consistent with Relict's own opt-in safety model.
- **Not yet built:** the actual glue script that reads `relict.db` and emits a `roastProfile.projects` fragment in our schema's shape. That's implementation work, scoped for the build phase, not done in this planning pass.

---

## 11. MVP Feature Scope (recommended)

**In scope for v1:**
- Lead platform: **Claude Code**, built around the "Roast Mode" developer hook (§10b) — this is the most verified of the dev-tool platforms (full local JSONL transcripts) and the best fit for a confident v1 launch wedge. Cursor/Copilot roast support follows once their fragmented local-history access (§4) is actually verified against current docs, not assumed.
- Secondary/universal coverage: ChatGPT, Claude, Gemini (the 3 consumer platforms with verified, reasonably reliable native history/memory access), using the warmer "universal" tone from §10, not the roast tone.
- Paste-JSON validation + renderer covering the core schema sections (stats, topics, coding profile, insights, shareable highlights) with graceful partial-data handling.
- Client-side-only flow (no backend) for v1 — ship the zero-server-contact version first; it's simpler, safer, and is itself a marketing point.
- One polished shareable end-card image export (canvas → PNG download), no link-sharing backend yet.

**Explicitly deferred past MVP:**
- Cursor / Copilot / Codex support (shakier data access — ship once their prompts are properly verified and tested, not guessed at).
- Shareable hosted links (needs the minimal backend + TTL/deletion design from §7).
- Year-over-year comparisons (no prior-year data exists yet for a first launch).
- Any account system or premium tier.

---

## 12. Decisions Needing Founder Approval

1. **Initial platform set** — confirm ChatGPT/Claude/Claude Code/Gemini as v1, with Cursor/Copilot/Codex as fast-follow once verified (§4, §11).
2. **Ship-with-zero-backend for v1** vs. building the optional share-link backend from day one (§7, §11) — recommend zero-backend v1.
3. **Target ship window** — recommend aligning to the December seasonal spike (§9); confirm desired launch date.
4. **Tech stack** — not yet decided; needs a short follow-up discussion (framework, hosting, whether to use this Vercel-oriented environment's defaults — Next.js App Router — given no stack has been chosen yet).
5. **Brand name** — ~~open~~ **decided**: the founder confirmed "ClaudeWrap" as the name despite the multi-platform scope. The earlier concern (it reads Claude-specific) still applies as a known tradeoff, not a blocker — worth keeping in mind for how the universal/ChatGPT/Gemini pages frame themselves under this name, but not something to revisit without the founder raising it again.

---

## 13. Technical Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Platform memory/search behavior changes (already happened multiple times through 2025–2026 per research) | Version prompts independently of renderer; monitor each platform's help docs; build a lightweight internal process to re-validate prompts periodically |
| Users paste malformed/incomplete JSON | Strict but friendly client-side validation with field-level error messages; offer a "partial Wrapped" render path |
| Pasted JSON used as an XSS/injection vector | Strict schema validation, text-only rendering, no HTML interpretation of any field, size/length caps |
| Thin data (e.g., Claude Code's 30-day retention) undermines the "year in review" promise | `dataCoverage` is a first-class schema concept; renderer must visibly communicate partial coverage rather than hide it |
| Crowded competitive space reduces differentiation | Lean into schema rigor + honesty about limitations + production-grade design + developer-tool angle as the wedge (§3) |
| Codex/Copilot/Cursor capabilities not yet confirmed in this research pass | Treat as unverified; re-check official docs before writing their prompts, don't assume parity with Claude Code |

---

## 14. Recommended Technology Stack (proposed, not decided)

- **Frontend:** Next.js (App Router) or a plain static Vite/React site — given v1 needs no backend, a static-first approach is viable and simpler to reason about for privacy claims ("nothing is sent anywhere" is easiest to prove with no server in the loop at all).
- **Validation:** Zod (schema + runtime validation in one artifact, TypeScript-friendly).
- **Animation/story-card transitions:** CSS/Canvas-first per this environment's creative-frontend-workflow guidance; reach for GSAP only if scroll/transition choreography genuinely needs it — avoid defaulting to heavy 3D/WebGL tooling this product doesn't need.
- **Shareable image export:** HTML Canvas (e.g., `html-to-image` or hand-rolled Canvas drawing) for the end-card PNG.
- **Hosting:** static hosting (Vercel/Netlify/Cloudflare Pages all fit a no-backend v1 equally well) — confirm with founder before committing to a vendor.

---

## 15. Development Milestones (indicative, pending founder sign-off on scope)

1. Finalize schema v1 + validation rules.
2. Build renderer against hand-authored fixture JSON (no real AI involved yet) — proves the design and animation system.
3. Write and manually test the ChatGPT, Claude, Claude Code, Gemini prompts against real sessions; iterate until output reliably validates against the schema.
4. Wire paste-in flow + client-side validation + error states.
5. Build the shareable end-card export.
6. Platform-specific landing/instruction pages + SEO pass.
7. Cross-browser/mobile QA, accessibility pass, launch.
8. Post-launch: evaluate Cursor/Copilot/Codex support and the optional share-link backend as fast-follows.
