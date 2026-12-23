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
     not something the AI estimates from chat alone. Its `totalLinesAdded`
     is the same real total insertions number, as a plain integer (used for
     the scale-of-output card, which reframes it against a fixed real
     reference figure for fun, not as another percentile claim).
   - `activityPatterns` and `commitAnalysis` — commit-hour histogram,
     midnight/weekend commit share, longest streak, busiest day/month,
     biggest single commit, top message words/prefixes, merge count, etc.
     Map these directly onto `stats.activityPatterns` / `stats.
     commitAnalysis` in the schema — they're already shaped to match.
   - `archetype` — a **deterministic** `{primary, secondary, confidence,
     slots}` result. The label is composed from up to three words (tempo
     modifier + behavior modifier + noun, e.g. "Scattered Sprinting
     Founder" or just "Debugger" for a thinner year) by `score_archetypes()`
     in the script — each word scored from the real stats above, with
     duplicate underlying signals excluded so the name never repeats
     itself. **Use `archetype.primary.archetype` as `insights.
     personalityArchetype.label` verbatim — do not invent a different
     archetype or rename it yourself.** Write `description` as real,
     specific copy built from `archetype.primary.evidence` (each element
     corresponds to one word in the label, in order), set `confidence`
     from `archetype.confidence`, and set `evidence` to that same array.
     If `archetype.secondary` is non-null, map it to `insights.
     personalityArchetype.secondary`. Invent a short `tag` (e.g.
     `MIDNIGHT-BUILDER`) and one-line `tagExplanation` that fits the
     primary archetype and its evidence — this is the one piece of the
     archetype card that's genuinely your own writing, everything else
     above it is computed. `archetype.slots` has the top 5 scored words
     per bank if you want more real detail to draw on for the description.
     Map `archetype.totalPossibleNames` verbatim to `insights.
     personalityArchetype.totalPossibleNames` — it's a real combinatorial
     fact (the size of the script's word banks), not a claim about other
     users, so it's safe to show as a "there are ~N possible names, this
     is yours" bonus line. Never turn this into a population percentile
     ("rarer than X% of users") — there's no real user population to
     compare against, and inventing one would break the project's
     never-fabricate-a-stat rule.

6. **Set `roastProfile.available: true`.** Roast mode is the default
   experience here, not an opt-in extra — only leave it `false` (or the
   whole `roastProfile` object out) if you genuinely found nothing
   roastable at all, which should be rare given steps 4/5 already produced
   real numbers to work with. **Do your own investigation** for whatever
   git history and Relict can't cover (topics, coding profile,
   `biggestIdeas`/`skillsLearned`/`unexpectedDiscoveries`/`funnyPatterns`,
   a few honest roast lines): look
   at your own session logs under `~/.claude/projects/` and `~/.claude/
   history.jsonl`, and honestly report what date range *those specifically*
   cover (short, usually) — that limitation applies to conversation-derived
   fields only, not to the git-derived ones from step 5, which already
   cover the whole year. Same never-fabricate-a-stat rule throughout: every
   number needs a `confidence` field, and anything you can't support with
   real evidence gets omitted, not guessed. Do **not** re-decide the
   personality archetype here — that's locked to step 5's deterministic
   score; this step only adds color commentary elsewhere.

   **Write the roast lines and archetype description with real wit, not a
   dashboard tone, and not an AI tone either.** This whole project exists
   because a flat "you had 40 abandoned projects" stat is boring; a
   punchline built on that same real number is what makes someone
   screenshot it. Reach for actual programmer/dev-culture references when
   they genuinely fit the specific finding — `git blame`, "works on my
   machine", merge conflicts, rubber duck debugging, "it's not a bug it's a
   feature", YOLO-merging to main, 2am commit energy, `rm -rf` and pray,
   `undefined is not a function`, vibe coding (and its inverse: Claude did
   the actual typing while the person supplied the vibes and the commit
   streak), LGTM-without-reading, the two hard problems in computer science
   — but only when the joke is actually *about* the number you found, never
   a generic one-liner bolted on. Examples of the bar to hit (invented
   numbers here, yours will be whatever you actually found):
   - 40 abandoned repos: "40 abandoned repos. Somewhere there's a `git log`
     that just says 'wip' forty times and means it."
   - 73% kept/shipped share: "73% of what you wrote survived contact with
     your own code review. The other 27% is probably still a TODO comment."
   - a "Focused Shipping Architect" archetype (step 5's scoring picked it
     because one repo was 80%+ of the year's commits): "Focused Shipping
     Architect. You found religion in a single `main` branch and never
     looked back." The label itself comes word-for-word from step 5's
     score, not from you; the joke is your phrasing of *why* that
     particular combination fit.
   This is still bound by the never-fabricate-a-stat rule above: the joke
   is a phrasing choice layered on a real number you actually found, never
   a new invented fact, and never funny at the cost of being wrong. If a
   finding is too thin to joke about honestly, write it straight instead of
   forcing a punchline.

   **Do not write like an AI.** No em dashes (—) anywhere in generated
   copy — use a period, a colon, or just start a new sentence instead. No
   "it's not just X, it's Y" constructions. No stacking three adjectives in
   a row. No eyebrow-label phrasing ("Here's the thing:", "Let's be real:").
   Write the way a sharp, slightly mean coworker would text a joke to
   another developer: short, specific, a little rude, never a tidy little
   AI-shaped bow on the end.

   **Go harder than feels comfortable. Roast mode should land below the
   belt, not pull punches.** A roast that's too gentle to sting isn't
   doing its job: lean into the real number instead of softening it. If
   someone abandoned 40 repos, don't say "a lot of unfinished ideas," say
   something that actually stings, built on that exact number. If their
   kept-share is 12%, don't round it up to sound kinder. Favor specific,
   personal-feeling phrasing ("you" and "your," not "one" or "developers
   like you") over generic distance. The one hard boundary: punch at the
   code, the habits, and the choices this person's own data shows, never
   at anything about who they are as a person (no insults about identity,
   appearance, intelligence as a trait, or anything not actually evidenced
   by their real data). Mean about the commit history, never cruel about
   the person.

   **Three specific habits make a roast line go soft. Avoid all three.**
   An independent review of an earlier draft of this project's own roast
   copy, from a real developer's perspective, named these as the exact
   reasons jokes failed to land:
   1. *The hedge.* "Either you're careful, or your bar has collapsed" —
      an "either X or Y" shrug refuses to commit to an actual claim. Pick
      one and say it.
   2. *The self-explaining joke.* Naming and then defining your own bit
      mid-sentence ("Classic inverse vibe coding: you supplied the vibes,
      Claude supplied the code...") kills it. If the joke needs a clause
      explaining what it means, cut that clause or rewrite the joke so it
      doesn't need one.
   3. *The recycled meme.* Reaching for the single most overused
      programmer line ("it's not a bug, it's a feature") without a twist,
      and especially using it more than once in the same deck, reads as
      lazy. Reference real dev culture, but put a specific spin on it tied
      to the actual number in front of you, not the bare meme on its own.
   A roast line should be one committed sentence, maybe two, that needs no
   explanation and doesn't repeat a bit already used elsewhere in the deck.

6a. **Optional: actively look for 2-3 real external comparisons, each
   sourced, never invented — don't stop after finding just one.**
   `insights.externalContext` is an array (max 4), because more than one
   honest angle can apply to the same person: a usage-share stat for their
   top language, a separate reputation-survey stat, and an ecosystem
   growth/decline stat (e.g. a package's download trend, a language's
   ranking movement year over year) are three different real things, not
   one. Check each angle independently before deciding none of the rest
   fit — this card type is one of the best at producing a genuine "huh, I
   didn't know that" moment, so it's worth the extra search passes rather
   than settling for a single entry. For each one you attempt, look at the
   person's top language (`codingProfile.languages[0]`) or `insights.
   oldestTech.repoName`'s tech, and the real date their git history shows
   they started using it. Use web search to find one genuine, dated,
   publicly published statistic (Stack Overflow's annual Developer Survey,
   GitHub's Octoverse report, a language's own official survey such as
   JetBrains' State of Kotlin or the Rust Foundation's State of Rust, the
   State of JS survey, etc.). If one actually lines up with their real data,
   push an entry: `subject` (the language/tool), `claim` (one sentence
   built on the real published number, referencing their own real data),
   `source` (the survey/report name, e.g. "Stack Overflow Developer Survey
   2022"), and `sourceUrl` if you have the exact page. Example, using real
   numbers: Stack Overflow's Developer Survey put Rust usage at roughly 9%
   of professional developers in 2022, rising to about 13% in 2023 and 18%
   by 2026. If someone's oldest Rust commit is from 2022, that supports a
   real claim like "You were shipping Rust back when only about 9% of
   developers were using it for real work, per Stack Overflow's 2022
   Developer Survey. Most of today's Rust crowd showed up after you did."
   If their top language is old and mainstream (Java, C, Python), an
   "early adopter" framing won't honestly fit. Reach instead for a plain
   usage-share stat ("Java still sits at ~30% of professional developers,
   per Stack Overflow's 2025 Developer Survey") or a reputation-survey
   stat. **Leave this array empty, or shorter, rather than force an entry
   that doesn't fit.** Never invent a percentage, never round a real figure
   into a vaguer or more flattering one, never state a percentile about
   "developers" in general from a survey of a different population (don't
   apply a professional-dev survey number to a hobbyist, or a US-only
   report as if it were global), and never stretch a stat to a year it
   doesn't cover. One honest sourced line beats a confident fabricated one.

6b. **Optional: real GitHub star/fork counts**, via `scripts/
   build_repo_stars.py --out /tmp/repo-stars.json`. Needs the `gh` CLI
   installed and authenticated (`gh auth status`); the script checks that
   itself and exits cleanly with nothing written if it isn't, rather than
   guessing a number. It asks the GitHub API directly for every repo under
   the authenticated account (`gh api user/repos --paginate`) — not just
   whatever happens to be cloned locally — so a repo that's merely a local
   clone of someone else's project, or one they made a single outside
   contribution to, can never get its stars misattributed to this person.
   Map a non-null result straight onto `insights.repoStars` (`repoName`,
   `stars`, `forks`, `totalStarsAcrossOwnedRepos`, `ownedRepoCount`,
   `confidence: "high"`). Skip the field entirely if the script found
   nothing (no `gh` auth, or the account owns no repos) — don't estimate a
   star count from anything else.

6c. **Optional: real GitHub contribution count for the year**, via
   `scripts/build_github_contributions.py --year <year> --out /tmp/
   gh-contributions.json`. Same `gh` CLI requirement as 6b. This calls
   GitHub's own GraphQL `contributionsCollection` for the authenticated
   account, the same first-party number behind their public contribution
   graph — it counts contributions GitHub credits them for anywhere,
   including repos never cloned to this machine. Map a non-null result
   onto `insights.githubActivity` (`contributionsThisYear`,
   `confidence: "high"`). Skip entirely if the script found nothing.

6d. **Optional: one real dependency download-count fact**, via `scripts/
   build_dependency_trivia.py --out /tmp/dep-trivia.json` (same `--root`
   as step 4/5 if auto-detection picked a non-default one). This reads
   real `package.json` files across their repos, takes the real dependency
   names found there (no guessing), and checks each one's real last-12-
   months download count against npm's own public download-stats API
   (no auth needed). Map a non-null result onto `insights.dependencyTrivia`
   (`packageName`, `ecosystem: "npm"`, `downloads`, `period`, `source`,
   `confidence: "high"`). Skip entirely if no `package.json` was found or
   every lookup failed. This only covers npm for now; a Python- or
   Rust-only person won't get a hit, which is correct, not a bug.

   (A fourth "real external data" card, a same-calendar-day match between a
   real dated tech-history event and this person's real first/last/oldest
   commit date, needs no setup step at all — it's computed automatically
   from data you already wrote in steps 5/6, straight in the frontend, and
   simply doesn't render if no honest match exists.)

7. **Merge**, in this priority order: git activity (step 5) first for
   `activeMonths`, `activityPatterns`, `commitAnalysis`,
   `insights.personalityArchetype` (label/confidence/evidence — locked to
   the script's score), `roastProfile.projects`, and `roastProfile.slop`;
   then Relict's `roast-projects.json` (step 4) to fill in anything step 5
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
   Open the URL it prints (typically `http://localhost:5173`) — the app is
   a single page that loads `public/my-wrapped.json` automatically (see
   `src/pages/WrappedView.tsx`).

10. **Sharing it further** is their choice, not automatic: the PNG export
   on the final card works the same as always, and if they want a hosted
   link instead of a local-only page, that's a real deploy (e.g.
   `vercel deploy` or similar) they'd do deliberately — not something this
   prompt does on its own.

Stop and ask before any step that isn't purely local and read-only (in
particular: never run `relict deploys`, and never deploy/host anything,
without the person explicitly asking for that specific step).
