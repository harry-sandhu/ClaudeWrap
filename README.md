# ClaudeWrap

Your year with AI, wrapped — like Spotify Wrapped, but for how you actually
used Claude Code (and, via the same schema, other AI tools too).

**Local-only. No account, no server, no upload.** This isn't a hosted site
you paste data into — you clone the repo, tell your own Claude Code to set
it up, and it builds your recap from your real local history. Nothing ever
leaves your machine unless you deliberately choose to share the exported
image.

This is deliberately a **roast**, not a neutral dashboard: how much code
you generated vs. actually shipped, which projects you abandoned, where the
slop went — all built from real, derived numbers, never invented ones.

## How it works

1. Clone this repo and tell your own Claude Code to follow
   [`SETUP_PROMPT.md`](SETUP_PROMPT.md).
2. It scans your real projects (via the bundled `tools/relict` indexer and
   real `git log` history) and investigates your own Claude Code session
   logs, merges everything into this project's schema (every stat is
   tagged with how confident it is — never fabricated), and writes the
   result to `public/my-wrapped.json` (gitignored, local-only).
3. It starts the dev server. The app has one page — it loads
   `public/my-wrapped.json` automatically and renders the full-screen,
   story-card recap.

See [`docs/PRODUCT_PLAN.md`](docs/PRODUCT_PLAN.md) for the full product and
technical plan, and [`docs/SPOTIFY_WRAPPED_RESEARCH.md`](docs/SPOTIFY_WRAPPED_RESEARCH.md)
for how the real Spotify Wrapped handles data and motion, which this
project borrows from deliberately.

## Run it on your own machine, with your own Claude Code

Clone this repo and ask your own Claude Code to follow
[`SETUP_PROMPT.md`](SETUP_PROMPT.md). It will initialize the `tools/relict`
submodule, scan your real projects with Relict (read-only, with your
approval), and derive real roast data from two sources instead of guessing:

- [`scripts/build_git_activity.py`](scripts/build_git_activity.py) — walks
  your real git repos and reads actual commit history. Chat logs expire
  (Claude Code's default retention is ~30 days), but git history doesn't,
  so this is **whole-year by construction**: real commit-month activity,
  "shipped" meaning the repo actually has a configured remote, and a real
  insertions-vs-kept ratio from `git log --shortstat` instead of an
  estimate. It also derives commit-hour/weekend patterns, streaks, your
  biggest single commit, and most-used commit words — and feeds all of
  that into a **deterministic, weighted archetype scorer** (see
  `score_archetypes()` in that script), so your developer archetype is a
  reproducible result of your real git history, not an AI picking one by
  feel. See [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) for exactly what
  each stat is and isn't evidence of.
- [`scripts/build_roast_profile.py`](scripts/build_roast_profile.py) —
  fills in anything git-based detection misses (non-git projects) from
  Relict's broader file-activity index.

Claude Code then does its own honest investigation of your session logs
for whatever only a chat log can tell you (topics, insights, archetype —
these genuinely are limited to whatever short window the logs still have),
merges everything with git history taking priority for project/commit
stats, writes the result to `public/my-wrapped.json`, and starts the dev
server. Open the page it prints and it loads automatically — no copy-paste
required. Sharing the exported image further past that is always a
deliberate, separate step, never automatic.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## `tools/relict`

[Relict](https://github.com/harry-sandhu/Relict) is a separate, local-first
project indexer included here as a **git submodule** (not vendored code) at
`tools/relict/` — a data source for the roast numbers. It never leaves your
machine; see `docs/PRODUCT_PLAN.md` §10b for how the two connect. It's a
submodule rather than copied-in code deliberately: Relict ships under its
own license (PolyForm Noncommercial), separate from this project's MIT
license, and keeping it as a submodule keeps that boundary clean instead of
mixing licenses in one tree.

Clone with `git clone --recurse-submodules <this repo>` to get it too, or
`git submodule update --init` after a normal clone.

## License

[MIT](LICENSE) for this project's own code. `tools/relict` is a separate
project under its own license (PolyForm Noncommercial) — see its own
`LICENSE` file.
