# ClaudeWrap — local setup prompt

Paste this whole file to Claude Code after cloning this repo (or just say
"follow SETUP_PROMPT.md"). It builds **your own** ClaudeWrap locally, using
**your own** Claude Code history and **your own** machine's project index —
nothing here is copied from the original developer's machine, and nothing
you generate is uploaded anywhere unless you later choose to deploy it.

## What you're about to do, step by step

1. **Initialize the Relict submodule** (a separate, local-first project
   indexer used here as a real data source for "projects shipped vs.
   abandoned", instead of guessing):
   ```bash
   git submodule update --init --recursive
   ```

2. **Set up Relict** in its own virtualenv:
   ```bash
   cd tools/relict
   python3 -m venv .venv && source .venv/bin/activate && pip install -e .
   relict doctor
   ```

3. **Preview the scan, then run it** (read-only — see `tools/relict/README.md`
   for its safety guarantees, with automated tests backing every one of them):
   ```bash
   relict scan --dry-run   # writes nothing, just shows what would be indexed
   relict scan             # commit it, builds tools/relict/data/relict.db
   ```

4. **Derive real shipped/ongoing/abandoned numbers** from that database:
   ```bash
   cd ../..   # back to the ClaudeWrap repo root
   python3 scripts/build_roast_profile.py --out /tmp/roast-projects.json
   ```
   No need to ask which folder holds their real projects — the script
   auto-detects it from Relict's own data (whichever home subfolder has
   the most indexed projects, after excluding known noise like `go`,
   `node_modules`, `.cache`, game-engine/tool install dirs, etc.) and
   reports what it picked in the output's `detectedRoots` field. Only
   pass `--root` yourself if that field looks wrong.
   Read `/tmp/roast-projects.json`. Its `confidence` field will say
   `"estimated"` unless they've also run `relict deploys` themselves inside
   `tools/relict` (which makes live calls to their GitHub/Vercel accounts —
   never run that yourself without asking first, it isn't part of this
   script).

5. **Prefer real git history over all of the above, when it's there.**
   Claude Code's own session logs expire (~30 days by default) — that's a
   hard limit on how far back *that* data can go. Git history does not
   expire. Run:
   ```bash
   python3 scripts/build_git_activity.py --out /tmp/git-activity.json
   ```
   (same auto-detected root as step 4; pass `--year` if it isn't the
   current year.) This is **whole-year, not 30-day**, because it reads
   real commit timestamps straight off disk, not a log that gets cleaned
   up. It gives you three things that are strictly better than guesses:
   - `activeMonths` — real commit-month histogram for the whole year,
     to use directly as `stats.activeMonths` instead of whatever (thinner)
     picture the chat logs alone would give.
   - `projects` (shipped/ongoing/abandoned) — "shipped" here means the
     repo has a configured git remote (actually pushed somewhere), a
     stronger signal than file-recency alone. Prefer this over step 4's
     `roast-projects.json` for any project that's a real git repo; fall
     back to step 4's data only for non-git projects it also found.
   - `slop` — real insertions/deletions from `git log --shortstat` across
     the year, so "lines generated vs. kept" is an actual measured ratio,
     not something the AI estimates from chat alone.

6. **Do your own investigation** for whatever git history and Relict can't
   cover (topics, coding profile, insights, personality archetype, a few
   honest roast lines), exactly like the Claude Code prompt this site
   hands out at `/platform/claude-code` (see `src/data/platforms.ts` for
   the exact text if you want to read it first): look at your own session
   logs under `~/.claude/projects/` and `~/.claude/history.jsonl`, and
   honestly report what date range *those specifically* cover (short,
   usually) — that limitation applies to conversation-derived fields only,
   not to the git-derived ones from step 5. Same never-fabricate-a-stat
   rule throughout: every number needs a `confidence` field, and anything
   you can't support with real evidence gets omitted, not guessed.

7. **Merge**, in this priority order: git activity (step 5) first for
   `activeMonths`, `roastProfile.projects`, and `roastProfile.slop`; then
   Relict's `roast-projects.json` (step 4) to fill in anything step 5
   didn't cover (non-git projects); then your own investigation (step 6)
   for everything else. The full schema shape is in `src/schema/wrapped.ts`.
   Set `dataCoverage.coveragePercentOfYear` honestly per section if
   coverage differs between the git-derived parts (likely near 100% of
   the year) and the chat-log-derived parts (likely much less) — don't
   let one strong number imply the whole recap is full-year when only
   part of it is.

8. **Write the finished JSON** to `public/my-wrapped.json` in this repo
   (this path is gitignored — it's local-only, never committed or
   uploaded).

9. **Start the app and show them their Wrapped**:
   ```bash
   npm install
   npm run dev
   ```
   Open the URL it prints (typically `http://localhost:5173`). Go to
   `/wrapped?local=1` — this loads `public/my-wrapped.json` automatically
   instead of requiring a manual paste (see `src/pages/WrappedView.tsx`).

10. **Sharing it further** is their choice, not automatic: the PNG export
   on the final card works the same as always, and if they want a hosted
   link instead of a local-only page, that's a real deploy (e.g.
   `vercel deploy` or similar) they'd do deliberately — not something this
   prompt does on its own.

Stop and ask before any step that isn't purely local and read-only (in
particular: never run `relict deploys`, and never deploy/host anything,
without the person explicitly asking for that specific step).
