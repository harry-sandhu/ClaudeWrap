# AI Wrapped

Your year with AI, wrapped — like Spotify Wrapped, but for how you actually
used ChatGPT, Claude, Claude Code, Cursor, Copilot, and Gemini.

**No account. No upload. No export file.** Pick your platform, copy a
prompt, paste it into the AI tool you already use, and paste the structured
result back here. Everything after that paste happens in your browser —
nothing is sent to a server.

For the developer-tool platforms (Claude Code, Cursor, Copilot) this is
deliberately a **roast**, not a neutral dashboard: how much code you
generated vs. actually shipped, which projects you abandoned, where the
slop went — all built from real, derived numbers, never invented ones.

## How it works

1. Pick a platform on the home page.
2. Copy its prompt, run it in that AI tool. The prompt instructs the AI to
   investigate what it can actually see, be honest about what it can't, and
   emit one JSON block matching this project's schema (never fabricated
   numbers — every stat is marked with how confident it is).
3. Paste that JSON back in. It's validated client-side (Zod) and rendered
   as a full-screen, story-card recap.

## Status

Early build. Core flow (platform picker → prompt → paste → validated
render) works end-to-end for all seven platforms with draft prompts.
Not yet done: shareable image export, Cursor/Copilot prompt verification
against current docs, and the `tools/relict` integration that will feed
real local project data (shipped vs. abandoned) into the roast instead of
relying on the AI's self-report alone.

See [`docs/PRODUCT_PLAN.md`](docs/PRODUCT_PLAN.md) for the full product and
technical plan.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## `tools/relict`

[Relict](https://github.com/harry-sandhu/Relict) is a separate, local-first
project indexer included here as a **git submodule** (not vendored code) at
`tools/relict/` — an optional data source for the roast numbers. It never
leaves your machine and is not required to use the core site; see
`docs/PRODUCT_PLAN.md` §10b for how the two connect. It's a submodule
rather than copied-in code deliberately: Relict ships under its own license
(PolyForm Noncommercial), separate from this project's MIT license, and
keeping it as a submodule keeps that boundary clean instead of mixing
licenses in one tree.

Clone with `git clone --recurse-submodules <this repo>` to get it too, or
`git submodule update --init` after a normal clone.

## License

[MIT](LICENSE) for this project's own code. `tools/relict` is a separate
project under its own license (PolyForm Noncommercial) — see its own
`LICENSE` file.
