# Product Audit — state as of 2026-12-05

Scope note: this audit covers the codebase as it exists on disk right now
(including the uncommitted changes in the working tree). It does not
attempt the full 15-section enhancement mission in one pass — see
`FEATURE_ROADMAP.md` for how that's broken down, and `DATA_SOURCES.md` for
what each metric is actually derived from.

## 1. What this product actually is

Not a hosted "paste your export, we process it" site (despite
`docs/PRODUCT_PLAN.md` describing that as the original concept). What's
actually built is a **local-only pipeline**:

1. `SETUP_PROMPT.md` is a prompt the *user's own* Claude Code follows.
2. That Claude Code runs `tools/relict` (a project indexer, git submodule)
   and two Python scripts (`scripts/build_git_activity.py`,
   `scripts/build_roast_profile.py`) against the user's real filesystem.
3. It also does a freeform investigation of the user's own
   `~/.claude/projects/*.jsonl` session logs for anything git can't see
   (topics, coding profile, archetype, roast lines).
4. It merges all of that, by hand, into one JSON matching
   `src/schema/wrapped.ts`, and writes it to `public/my-wrapped.json`
   (gitignored — never committed, never leaves the machine).
5. `npm run dev` serves a single-page React app (`src/pages/WrappedView.tsx`)
   that `fetch()`s that JSON, validates it with the Zod schema, and renders
   a full-screen horizontal story deck (`src/components/StoryDeck.tsx`,
   Spotify/IG-Stories style, GSAP-animated).

There is **no server-side code, no database, no account system**. The
"backend" is two Python scripts plus an AI agent doing ad-hoc investigation
and writing JSON by hand. This is a deliberate, confirmed product choice
(see memory `project-roast-mode-direction` and `PRODUCT_PLAN.md` §9 on
privacy), not an oversight — but it means every "integration" the mission
brief asks for (model-usage tracking, AI-conversation-log analytics,
year-over-year, billing) is bounded by whatever Claude Code's own session
logs and the local filesystem actually expose, not by an API we control.

## 2. Real vs. inferred vs. hardcoded vs. missing

| Field | Status | Source |
|---|---|---|
| `stats.activeMonths` | **Real** | `build_git_activity.py` — real `git log` commit-month histogram, filtered to `--author` |
| `roastProfile.projects` (shipped/ongoing/abandoned) | **Real**, with a simple heuristic | `build_git_activity.py` — shipped = has `git remote`, ongoing = commit within `--stale-days`, else abandoned. Deliberately a heuristic (see script's own docstring) — no release/tag/deploy evidence used. |
| `roastProfile.slop` (generated vs. kept) | **Real** | `git log --shortstat`, insertions vs. net-kept lines |
| `insights.oldestTech` | **Real** | first commit timestamp across all repos |
| `stats.totalConversations`, `topics`, `codingProfile`, `insights.personalityArchetype`, `insights.biggestIdeas/skillsLearned/unexpectedDiscoveries/funnyPatterns`, `roastProfile.roastLines` | **AI-written, not computed** | Step 6 of `SETUP_PROMPT.md` asks the user's Claude Code to freely investigate session logs and *write* these fields in prose. There is no scoring engine, no deterministic extraction — archetype selection, "unexpected discoveries," and roast lines are each a one-off judgment call by whichever model runs the setup, not reproducible logic. |
| `stats.modelsUsed` | **Missing** | Schema field exists (`wrapped.ts` line 140) but nothing populates it. Mission §3A. |
| `roastProfile.spend` | **Missing, correctly** | Schema field exists; `build_git_activity.py`/`build_roast_profile.py` never set it. Consistent with the mission's own instruction to leave this unavailable absent real billing data. |
| `yearOverYear` | **Missing, correctly** | Only one year of `my-wrapped.json` ever exists per machine (it's overwritten each run) — no snapshot history to compare against. |
| Commit-hour histogram, weekday/weekend split, streaks, biggest commit, message-word frequency, merge-commit count, etc. (mission §4) | **Missing** | `build_git_activity.py` currently computes only month-bucketed counts, insertions/deletions totals, and remote/staleness. None of the richer activity-pattern or commit-analysis stats exist yet. |
| Developer archetype **scoring** (mission §6) | **Missing** | The archetype a user gets today is whatever the setup-time AI decided to write; there's no weighted, evidence-based classifier, no confidence score, no secondary archetype, no custom identity tag. |
| Technology age / industry comparisons (mission §8) | **Missing** | No external data source wired in. |
| AI conversation log analytics beyond ad-hoc topics (mission §5) | **Partial** | Only exists as whatever the setup-time investigation chooses to report; no adapter architecture, no structured session-count/duration/hour-of-day stats. |

## 3. Architecture observations

- **Schema (`src/schema/wrapped.ts`)** is the real contract. It's
  reasonably forward-looking already — `modelsUsed`, `roastProfile.spend`,
  `yearOverYear`, `insights.*` arrays all have slots waiting to be filled.
  Extending it is additive and low-risk as long as new fields stay
  `.optional()`/`.default([])` (existing `my-wrapped.json` files must keep
  parsing).
- **`build_git_activity.py`** is the one genuinely reliable, deterministic
  data source in the whole pipeline (real `git log`, no AI guessing). It's
  also the cheapest place to add new real stats — it already walks every
  repo's commit history once; most of mission §4's asks are more `git log`
  format strings over data it's already iterating.
- **The archetype/insight/roast-line fields are entirely prompt-engineered,
  not computed.** This is the single biggest gap relative to mission §6
  ("Build a scoring and classification engine... Do not select an
  archetype randomly"). Today it effectively *is* randomish — a different
  Claude Code run could pick a different archetype from the same data with
  no way to audit why.
- **`WrappedView.tsx`** already has evidence thresholds (`src/lib/thresholds.ts`)
  that omit a card rather than show a weak stat — this discipline should
  carry into any new cards.
- Tests: none exist (`package.json` has no test script). Mission §13 asks
  for unit coverage of metric calculations; currently there is nothing to
  regress against.

## 4. Conclusion for scoping

The two most reliable places to extend *right now*, without adding any new
data source or integration risk:

1. **`build_git_activity.py`** — mission §4's activity-pattern and
   commit-analysis stats are all derivable from `git log` data the script
   already has open.
2. **A deterministic archetype-scoring function** fed by those same git
   stats — turns mission §6 from "AI vibes" into an auditable, reproducible
   classifier, which directly fixes the biggest gap found above.

Everything else in the mission brief (AI model-usage tracking, AI session
analytics, tech-age comparisons, year-over-year, spend, full UI
redesign) requires either a new data source that doesn't exist on this
machine, or a scope decision beyond this pass — tracked in
`FEATURE_ROADMAP.md`.
