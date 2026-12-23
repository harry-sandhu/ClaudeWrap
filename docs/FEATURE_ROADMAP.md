# Feature Roadmap

Derived from the full enhancement mission. Grouped by what's actually
buildable without a new data source vs. what needs one, so scope decisions
are explicit rather than assumed. "This pass" = implemented alongside this
document; everything else is future work, intentionally deferred.

## This pass (no new data source needed)

- [x] `scripts/build_git_activity.py`: commit-hour histogram, night-owl vs.
  early-bird split, weekday vs. weekend split, longest commit-day streak,
  total active days, busiest month/day, avg commits per active day,
  biggest single commit (by changed lines), largest single addition and
  deletion, most-used commit-message words, most common commit prefixes
  (`feat:`, `fix:`, `wip`, etc.), first/last commit of the year, merge
  commit count, number of actively-maintained repos.
- [x] Deterministic archetype scoring engine (mission §6) fed by the stats
  above: weighted signals → primary archetype + optional secondary +
  confidence + evidence, instead of an AI picking one by vibes.
- [x] Schema extensions for both (`stats.activityPatterns`,
  `stats.commitAnalysis`, `insights.personalityArchetype.{tag,secondary,
  evidence,score}`), additive and backward-compatible.
- [x] `SETUP_PROMPT.md` updated to run the richer script and use its
  archetype output as the deterministic base, with the AI layering wit/
  copy on top of real evidence rather than picking the archetype itself.
- [ ] New UI card(s) surfacing the above (crime-scene-style activity
  breakdown, archetype evidence). Deferred past this pass — flagged below.

## Needs a new data source or integration (not started)

- **`stats.modelsUsed`** (§3A): needs real per-model usage data from
  Claude Code's own logs/metadata. Current session JSONL format would
  need to be inspected for a reliable model field before this can be
  anything but a guess — do not populate until that's verified.
- **AI conversation-log analytics** (§5): session counts, lengths, hour-of-
  day, topics-per-session, etc. Needs a real adapter over
  `~/.claude/projects/*.jsonl` (or `~/.claude/history.jsonl`) with defined
  parsing, not ad-hoc prompt investigation. Worth its own script,
  `scripts/build_claude_sessions.py`, mirroring the git-activity script's
  shape (deterministic, `--author`-style filtering, confidence-tagged
  output) — extensible to other tools (Cursor, Copilot) via the same
  adapter interface, per mission §5's "extensible adapter architecture"
  ask.
- **`roastProfile.spend`** (§3F): explicitly gated on real billing data
  (API export, subscription cost provided by the user). Do not implement
  until such a source exists — this matches the mission's own instruction.
- **`yearOverYear`** (§3G): needs a snapshot of a *previous* year's
  `my-wrapped.json` to diff against. Since the file is overwritten each
  run, this requires either (a) the user keeping dated copies
  (`public/my-wrapped-2025.json`), or (b) this tool starting to archive
  them itself. Worth deciding which before building the diff logic.
- **Technology age / industry comparisons** (§8): needs a small static
  dataset of language/framework release years and a documented source
  (e.g. a committed `data/tech-timeline.json` with citations) — doable
  without live external calls, but out of scope for this pass.
- **Biggest Ideas / Skills Learned / Unexpected Discoveries / Funny
  Patterns as *computed* insights** (§3B–§3E): today these are free text
  the setup-time AI writes from its own investigation. Making them
  genuinely derived (e.g. "3 repos all named some variant of 'wrapped'"
  as an actual duplicate-idea detector, not a one-off observation) is a
  real text/metadata-mining task, not a one-line script addition — needs
  its own design pass over repo names/READMEs/commit messages.

## Explicitly out of scope for now

- Full UI/storytelling overhaul (§11), 3D/shader treatments, new card
  art direction for every stat type. The existing StoryDeck/GSAP system
  works and the mission brief for this engagement didn't name a specific
  visual problem to fix — revisit only with a concrete design ask.
- Multi-platform adapter work for Cursor/Copilot/Codex beyond what
  `SETUP_PROMPT.md` already scopes to Claude Code as the v1 lead platform
  (confirmed in memory `project-roast-mode-direction`).
- Automated tests (§13's ask). Flagging as a real gap — `build_git_activity.py`
  has zero test coverage — but adding a test harness is its own task,
  not bundled silently into this pass.
