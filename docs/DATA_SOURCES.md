# Data Sources

Every stat in `public/my-wrapped.json` must trace to one of these. If a
field can't cite one, it shouldn't be in the output (see
`src/schema/wrapped.ts`'s `confidence` discipline).

## 1. `scripts/build_git_activity.py` — real git history

**What it reads:** `git log`/`git remote` output, read directly off disk,
for every repo found by walking `--root` (default `$HOME`) up to
`--max-depth`, skipping known noise dirs (`node_modules`, `.venv`, `dist`,
etc.) and not descending into nested `.git` dirs. Commits are filtered to
`--author` (defaults to the machine's `git config user.email`/`user.name`)
so a cloned dependency's upstream history or a collaborator's commits in a
shared repo never get counted as the user's own.

**Why it's trustworthy:** it's the only source in this pipeline that is
fully deterministic and whole-year by construction — commit timestamps
don't expire the way Claude Code's session logs do (~30 day default
retention).

**What it produces** (as of this pass):
- `activeMonths` — commit-month histogram for the target year.
- `activityPatterns` — commit-hour histogram, midnight-commit share,
  weekend-commit share, longest consecutive active-day streak, total
  active days, busiest single day, busiest month, average commits per
  active day.
- `commitAnalysis` — biggest single commit (changed lines), largest
  single addition, largest single deletion, most-used commit-message
  words (stopwords filtered), most common commit-message prefixes
  (`feat`, `fix`, `wip`, etc., from the first word/token), first and last
  commit of the year, merge-commit count, count of actively-maintained
  repos (commit within `--stale-days`).
- `topProjects` — top 5 repos by lines added this year.
- `oldestTech` — earliest first-commit timestamp across all repos.
- `projects` (shipped/ongoing/abandoned) — heuristic: shipped = has a
  configured `git remote`; ongoing = no remote but committed within
  `--stale-days`; abandoned = neither. **This is a heuristic, not proof of
  shipping** — a repo can have a remote and never be deployed, or be
  genuinely done with no remote. Documented as such in the script's own
  `notes` output field.
- `slop` — real insertions vs. net-kept lines (`insertions - deletions`,
  floored at 0) from `git log --shortstat` across the year's commits.
  **Caveats carried over from the mission brief and enforced in code:**
  lines changed is not lines of code "written" (refactors, generated
  files, and reformatting all show up as large insertions/deletions);
  amended commits and force-pushed history are invisible to `git log`
  without reflog access, which this script does not use, so it never
  claims to detect those.
- `archetype` — deterministic scoring result (see §3 below).

**Known limitations:** author/committer timestamp can differ from when
code was actually written (rebases, backdating); a repo moved/renamed on
disk breaks continuity with its own history before the move; multiple
local clones or worktrees of the same repo would double-count if both are
under `--root` (not currently deduplicated — flagged as a real gap, not
silently handled).

## 2. `scripts/build_roast_profile.py` — Relict index

**What it reads:** `tools/relict`'s local SQLite index (`relict.db`),
built by the user running `relict scan` over their own filesystem.
Fills in shipped/ongoing/abandoned signal for non-git projects that
`build_git_activity.py` can't see. `confidence` is `"estimated"` unless
the user has separately run `relict deploys` (live GitHub/Vercel calls —
never run automatically, requires explicit user action per
`SETUP_PROMPT.md`).

## 3. Archetype scoring (new, this pass)

**What it reads:** the `activityPatterns`/`commitAnalysis`/`projects`
output already computed in step 1 above — no separate data collection.

**Method:** combinatorial, not a fixed list. Three independently-scored
word banks (~16 words each) in `score_archetypes()`:
- **tempo** modifier (e.g. Midnight, Weekend, Feral, Methodical, Scattered, Focused, Solitary, Chaotic)
- **behavior** modifier (e.g. Debugging, Refactoring, Shipping, Founding, Deploying, Sprinting)
- **noun**, always present (e.g. Architect, Founder, Debugger, Wizard, Nomad, Sprinter, Ghost)

Every word has a scoring function over the real git signals above and a
`concept` tag (e.g. "night", "burst", "founder") naming which underlying
signal it represents. The noun is picked unconditionally (highest-scoring
noun always wins); each modifier is only included if its best word clears
a threshold *and* its concept isn't already used by a word chosen
elsewhere in the name — this is what stops "Founding Founder" or
"Debugging Debugger" (same signal, two words) from happening. The result
is anywhere from one word ("Debugger") to three ("Scattered Sprinting
Founder"), and with ~16 words per slot the space of possible names is in
the thousands, not a fixed handful. `secondary` is the full name built
the same way but anchored on the second-best noun, kept only if it
actually differs from `primary`. Every chosen word carries the literal
evidence string that produced its score — see `archetype.slots` in the
script's output (top 5 per bank) for the full, auditable ranking, not
just the winners.

**Why this replaces the old approach:** previously, `SETUP_PROMPT.md` step
6 asked the setup-time AI to pick an archetype "by feel" from its own
investigation, with no way to reproduce or audit the choice. This function
is deterministic: same git history in, same archetype out.

**What it explicitly does not do:** use session-log data (not available
deterministically — see roadmap), or claim certainty beyond what the
underlying git stats support (a user with very few commits gets a low-
confidence or omitted archetype rather than a forced guess).

## 4. Claude Code session logs (`~/.claude/projects/*.jsonl`, `~/.claude/history.jsonl`)

**What it is today:** read ad hoc by whichever Claude Code instance runs
`SETUP_PROMPT.md` step 6, for `topics`, `codingProfile`, `stats.
totalConversations`, `insights.biggestIdeas/skillsLearned/
unexpectedDiscoveries/funnyPatterns`, and roast-line copy. **Not
deterministic** — this is prose written by a model reading logs in that
moment, not a script output. `dataCoverage.limitations` must state the
actual date range those specific logs cover (typically short, since
default retention is ~30 days) — this limitation applies only to
log-derived fields, not to the git-derived ones above.

**Not yet built:** a real adapter script (`scripts/build_claude_sessions.py`,
proposed in the roadmap) that would make session-count/length/hour-of-day
stats deterministic the same way git activity already is. Until that
exists, treat every session-log-derived field in `my-wrapped.json` as
AI-written, not computed, and keep its `confidence` honest.

## 5. Things deliberately left empty

- `stats.modelsUsed` — no verified reliable per-model field in local logs
  yet; populate only after that's confirmed, never guessed.
- `roastProfile.spend` — no real billing data source wired in; stays
  `available: false` until the user supplies one.
- `yearOverYear` — no multi-year snapshot mechanism exists; stays absent
  until one does.
