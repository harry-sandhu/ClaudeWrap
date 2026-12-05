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

5. **Do your own investigation**, exactly like the Claude Code prompt this
   site hands out at `/platform/claude-code` (see `src/data/platforms.ts`
   for the exact text if you want to read it first): look at your own
   session logs under `~/.claude/projects/` and `~/.claude/history.jsonl`,
   honestly report what date range they actually cover (default retention
   is ~30 days), and build the rest of the schema — stats, topics, coding
   profile, insights, a few honest roast lines — following the same
   never-fabricate-a-stat rule: every number needs a `confidence` field,
   and anything you can't support with real evidence gets omitted, not
   guessed.

6. **Merge** the `roastProfile.projects` fragment from step 4 into the
   `roastProfile` object you're building in step 5 (it takes priority over
   any self-guessed project count, since it's backed by real file-activity
   data, not inference from chat logs). The full schema shape is in
   `src/schema/wrapped.ts`.

7. **Write the finished JSON** to `public/my-wrapped.json` in this repo
   (this path is gitignored — it's local-only, never committed or
   uploaded).

8. **Start the app and show them their Wrapped**:
   ```bash
   npm install
   npm run dev
   ```
   Open the URL it prints (typically `http://localhost:5173`). Go to
   `/wrapped?local=1` — this loads `public/my-wrapped.json` automatically
   instead of requiring a manual paste (see `src/pages/WrappedView.tsx`).

9. **Sharing it further** is their choice, not automatic: the PNG export
   on the final card works the same as always, and if they want a hosted
   link instead of a local-only page, that's a real deploy (e.g.
   `vercel deploy` or similar) they'd do deliberately — not something this
   prompt does on its own.

Stop and ask before any step that isn't purely local and read-only (in
particular: never run `relict deploys`, and never deploy/host anything,
without the person explicitly asking for that specific step).
