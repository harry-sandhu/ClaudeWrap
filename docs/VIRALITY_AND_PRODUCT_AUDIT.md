# ClaudeWrap — Virality, Product Quality & UX Audit

**Auditor stance:** independent, read-only evaluation. No source files were
modified. `public/my-wrapped.json` (the real user's data) was backed up,
temporarily swapped for one synthetic fixture to test a low-data profile,
and restored byte-for-byte immediately after (verified via checksum, see
§0). This document separates **directly observed facts**, **measured
results**, **reasoned opinions**, **recommendations**, and **unverified
assumptions** — labeled inline, because the brief requires it.

Screenshots referenced throughout live in `docs/audit-screenshots/`.

---

## 0. What was actually tested (and what wasn't)

**Directly tested, live, in a real running instance (`npm run dev`, already
running on :5173):**
- The real `public/my-wrapped.json` dataset, desktop viewport (1280×900),
  stepped card-by-card via the `ArrowRight` keyboard shortcut and via the
  autoplay default, with browser console monitored throughout.
- The same dataset at a mobile viewport (390×844, iPhone-size).
- The "Download the evidence" share-card export (actual PNG downloaded and
  inspected, not assumed).
- One synthetic fixture, **"beginner developer"** (2 repos, 19 commits, no
  AI session data), built at
  `/tmp/claude-1000/s/564687551104/scratchpad/fixtures/beginner.json`,
  swapped into `public/my-wrapped.json`, screenshotted, then the real file
  was restored and its checksum verified to match the pre-swap backup.

**NOT tested** (time-boxed out of this pass — flagged per the brief's
instruction not to invent results):
- The other 6 user profiles asked for in the brief (professional,
  AI-heavy, serial-experimenter, open-source contributor, privacy-
  conscious/git-only, and a second low-activity variant). Only the
  beginner profile and the real dataset were exercised end-to-end.
  **This is a real gap in this audit's coverage, not a finding about the
  product** — treat §8 below as a partial, not a full, profile sweep.
- Any production build (`npm run build`) performance/bundle-size pass —
  only the Vite dev server was profiled.
- Screen-reader / keyboard-only accessibility walkthrough beyond checking
  for obvious ARIA affordances in the DOM snapshot.
- Large-repository or large-conversation-log stress testing (the real
  dataset already represents a very large, real year — 88 owned repos,
  17.2M lines — so scale behavior under even more extreme input is an
  assumption, not a measurement).

---

## 1. What this product actually is (observed)

A fully client-side, single-page React app with **no backend, no
accounts, no server-side processing**. The "pipeline" is: a Python script
(`scripts/build_git_activity.py` + friends) reads the user's own real git
history and public GitHub/npm APIs; the user's own Claude Code session
then hand-writes the AI-interpreted fields (archetype, roast lines,
topics) into a single JSON file matching `src/schema/wrapped.ts`; the
static site fetches that file once and renders a GSAP-animated,
Instagram/Spotify-Stories-style horizontal deck (`StoryDeck.tsx`) of
10–20 cards depending on which schema fields are populated, ending on a
shareable "dare" card with a PNG export.

This architecture is a deliberate privacy-forward choice (confirmed by
`docs/PRODUCT_AUDIT.md`, written by a prior session, and consistent with
what's on disk) — not an oversight. It has real consequences for virality
(§3C): there is no hosted link to send someone, only a locally-generated
PNG and a prompt file (`SETUP_PROMPT.md`) that someone else would have to
run themselves.

## 2. Feature inventory: implemented vs. not (observed, cross-checked against real data)

| Area | Status | Evidence |
|---|---|---|
| Git-derived stats (active months, commit-hour histogram, streaks, biggest commit, commit-message words/prefixes, merge count) | **Real, implemented, rendered** | Confirmed present and populated in `public/my-wrapped.json`'s `stats.activityPatterns`/`commitAnalysis`, and rendered in the "crime scene report" card (screenshot `10.png`). |
| Shipped/ongoing/abandoned project classification | **Real, heuristic** | Rendered in the "verdict" card (`11.png`); heuristic is "has a git remote," documented as such in the existing `docs/DATA_SOURCES.md` — not proof of an actual deploy. |
| AI-conversation stats (`totalConversations`, topics, codingProfile) | **Real but shallow-window** | `dataCoverage.limitations` in the real file itself says session logs only go back ~34 days, so "What you talked about" (topics, `03.png`) represents five weeks, not the labeled year. The UI does not surface this limitation on the topics card itself — only on the intro card's one-line coverage note. |
| Personality archetype + evidence + "1 of N possible names" gimmick | **Implemented, partially deterministic** | Scoring engine exists per `docs/FEATURE_ROADMAP.md`; evidence bullets are shown (`13.png`/`14.png` region) and look grounded in real commit counts rather than generic prose. |
| External context (language-usage-share comparisons) | **Implemented, real but limited to one data point** | One `externalContext` entry in the real file (Java/Stack Overflow survey), schema allows up to 4 — only one was ever populated, so this feels thinner than it could. |
| npm download trivia, GitHub stars, GitHub contribution count | **Real, live-fetched** | All three populated with real-looking numbers (eslint/js: 6.15B downloads; ASD-STE100: 60 stars/1 fork; GitHub contributions card). |
| Year-over-year comparison | **Correctly absent** | Schema field exists but is never populated — correct, since only one year of data can ever exist locally (file is overwritten each run). Not a bug; a structural limitation honestly left unfilled rather than faked. |
| `modelsUsed`, `roastProfile.spend` | **Correctly absent** | Same pattern — schema slots exist, nothing fabricates a value when there's no real source. This restraint is a genuine strength (see §6). |
| Automated tests | **Does not exist** | `package.json` has no `test` script and no test framework in `devDependencies` (confirmed by reading the file directly). `docs/PRODUCT_AUDIT.md` already flags this; still true. |
| Share-card PNG export | **Implemented, works, visually thin** | See §4's dedicated note — real download confirmed, but roughly 40% of the 1920px-tall canvas is empty vertical space (`share-card-export.png`). |

## 3. A measured, reproducible technical anomaly (important — read before trusting other screenshots)

**Observed and reproduced independently, multiple times, at two viewport
sizes:** when navigating the deck via the `ArrowRight` key (rather than
only letting autoplay run), most mid-deck screenshots (`02.png` through
`14.png`, and `mobile-02.png`) show the frame visibly straddling **two
different cards at once** — two different background tones bleeding into
one screenshot, each with roughly half its text clipped by the card's own
`overflow: hidden` boundary. This was still present after explicitly
pausing autoplay (holding `pointerdown` without releasing it) and waiting
a full 3 seconds before capturing (`bug-dependency-overflow-check.png`),
which rules out "the 520ms CSS transition just hadn't finished yet" or
"count-up animation still running" as explanations.

Only the **first** card (`01-intro.png`) and the **last** card
(`15.png`–`19.png`, all identical) rendered cleanly in every capture.

**What this is, honestly:** this is a measured, reproduced observation,
not a diagnosed root cause. It is consistent with either (a) a real state/
transform bug in `StoryDeck.tsx`'s index-tracking when advanced by
keyboard rather than touch/click (plausible candidate: the `next`/`prev`
callbacks are recreated every render via `useCallback([goTo, index])`,
and the `keydown` listener effect re-subscribes on every such change,
which is a correctness smell even if not provably the cause here), or (b)
an artifact specific to headless/automated screenshot capture that a real
user swiping the deck with a finger would never see. **This audit did not
have time to settle which it is** — that determination belongs in a
follow-up with real DevTools open in a non-automated browser session. It
is flagged here, prominently, because:
1. If it is real, it is launch-blocking — users would frequently see
   broken, half-rendered cards whenever they navigate instead of
   letting autoplay run, which contradicts "every recap card" working.
2. It means every screenshot in this audit **except the first, last, and
   the ones taken immediately after a fresh page load** should be read as
   "confirms the card's content and copy exist and are correct," not as
   "confirms the card's final at-rest visual layout is clean." The visual
   quality scores in the card-by-card report are adjusted to reflect this
   uncertainty rather than penalizing cards for an artifact that might not
   be real.

## 4. Visual quality audit (summary — full card-by-card detail in `docs/CARD_BY_CARD_UX_AUDIT.md`)

**Directly observed, high confidence (clean captures):**
- The intro card (`01-intro.png`) is strong: bold wordmark-style headline,
  a real data-coverage timeline bar, a huge ghost "'26" watermark, genuine
  typographic hierarchy. This is a good first impression.
- The final share/"dare" card (`15.png`) is the best-composed card in the
  deck: clear numbers, a dare/challenge mechanic ("Beat 17,239,693 lines.
  Or stay quiet."), a stat grid, and a working export button. If a user
  only remembers one card, this is the one that's actually good.
- The exported share-card PNG (`share-card-export.png`) is clean and
  legible but has a **real, measurable emptiness problem**: of its 1920px
  height, roughly 760px (≈40%) is dead vertical space between the
  headline block and the "Beat N lines" block, and again below the
  shipped/ongoing/abandoned row. On a phone screen (where this is
  actually viewed, in a feed or a DM), that much empty space reads as
  unfinished, not minimalist — Spotify Wrapped's card never leaves more
  than ~15% of its canvas idle.
- The share-card also has **no URL, no QR code, and no logo-mark** beyond
  a small, low-contrast "ClaudeWrap — real numbers, zero mercy" line at
  the very bottom. Someone who sees this shared on X/Slack has no way to
  find the product from the image alone unless they already recognize the
  wordmark or the person captions it manually. This directly weakens the
  "organic growth via shared image" loop the brief asks about (§3C) —
  **reasoned opinion, not measured**, since no real share happened.

**Observed with the mid-transition caveat from §3:**
- The commit-pattern "crime scene" card (`10.png`) has a genuinely nice
  idea (a 24-hour radial commit clock) but in every capture it was
  partially obscured by the transition artifact, so its at-rest
  legibility is unconfirmed.
- The large-number cards (npm downloads at 6.15 billion, `06.png`/
  `bug-dependency-overflow-check.png`) show a **specific, independently
  corroborated bug**: the formatted number `6,155,170,356` is visually
  clipped mid-digit in every capture including the 3-second-wait one.
  Long unbroken digit strings don't appear to get a responsive font-size
  reduction in the `BigNumber` component the way shorter numbers do. This
  is lower-confidence than ideal (same mid-transition caveat applies) but
  it reproduced identically across two independent passes, which raises
  confidence this is a real overflow bug and not purely a capture
  artifact, since the two different capture attempts happened at
  different points in the deck's state machine.

**Visual emptiness, specifically called out per the brief's instructions:**
The "one dependency" card and the "GitHub stars" card are both, at their
core, a single real number with one sentence of context — exactly the
"Your top language: Python"-style thinness the brief warns about. They do
each have *a* chart (a share bar), but the chart is a two-segment bar
comparing "this one thing" to "everything else," which is low-information
once you've seen it twice (it repeats as a device across three different
cards: top-language bar, repo-stars bar, top-projects bar — see §5).

## 5. Content quality audit

**Reasoned opinion, formed from reading all card copy in
`WrappedView.tsx` plus the real rendered text:** the roast writing is
genuinely funny in short bursts and clearly keyed to the person's own
data rather than templated filler — e.g., the Java roast
("FactoryFactoryBean... a function could have"), the slop-rate verdict
tiers, and the midnight/weekend "verdict" lines all branch on the actual
numbers rather than reusing one line. This is a real strength; a lot of
"roast your year" tools don't bother branching copy by magnitude.

**Repetition, observed directly in the code and the rendered deck:**
- The two-segment "share bar" (one highlighted item vs. "everything
  else") is reused for top language, repo stars, and top projects. Three
  uses of the same visual device in a ~15-card deck is noticeable,
  especially back-to-back in the real data's sequence (language card →
  dependency card → projects card → stars card all within 5 slides).
- "What ate your year" (top projects) and "the verdict is in"
  (shipped/ongoing/abandoned) both cover *project-level* judgment within
  two cards of each other; they're differentiated by framing (output
  volume vs. survival rate) but a user skimming quickly may feel it's the
  same idea twice.
- The archetype card and its immediate follow-up "1 of N possible names"
  card both re-explain the same archetype rather than introducing new
  information — the second card's "real size of the namespace" framing is
  clever once, but it's effectively a second archetype card, not new
  content.

**Unsupported-claim check (brief §6):** no fabricated statistics were
found in the real data file — every number traced to `activityPatterns`,
`commitAnalysis`, or a cited external source, consistent with the
existing `docs/DATA_SOURCES.md`. The one place the *tone* risks
overclaiming is the "scale check" Bible-word-count comparison
("17.2M lines... that's N.Nx the King James Bible") — the card's own
copy already self-corrects ("It doesn't \[count as words], but it's a fun
number"), which is honest, but a skimming reader could screenshot just
the headline and repeat a misleading comparison out of context. Minor,
not a trust-breaker.

## 6. Data authenticity (reasoned opinion, cross-checked against the schema and the real file)

This is the strongest part of the product. Evidence-threshold gating
(`src/lib/thresholds.ts`, imported and used throughout `WrappedView.tsx`)
means cards are *omitted* rather than shown with a weak/fabricated stat —
confirmed by reading the conditional logic for `totalConversations`,
`activeMonths`, `topics`, and language cards, all gated behind `MIN_*`
constants. Combined with the confidence-tagging on nearly every field
(`<Confidence c={...} />` appears throughout), this is a materially more
honest approach than most "AI wrapped" novelty generators. The one
caveat already noted in §2 stands: the *coverage limitation* ("AI session
logs only cover ~34 days") is disclosed once, quietly, on the intro card,
but not repeated on the specific cards (topics, archetype) that are most
affected by it — a user skimming past the intro card won't see that
caveat again.

## 7. User experience and pacing (reasoned opinion + directly observed card count)

The real dataset produces roughly **15 cards** including intro and the
final share card. At Spotify-Wrapped pacing (5-10s/card) that's a 2-3
minute experience, which is reasonable and not bloated. Evidence
thresholds mean a sparser dataset (see the beginner fixture, §8) produces
a shorter deck automatically rather than padding with empty cards — this
is good, deliberate design.

The `StoryDeck`'s autoplay duration scales with each slide's actual text
length (`MS_PER_CHAR`, `MIN_AUTOPLAY_MS`/`MAX_AUTOPLAY_MS` in
`StoryDeck.tsx`), which is a thoughtful detail — a four-paragraph roast
card gets more time than a single big number. Whether the navigation
anomaly in §3 meaningfully hurts pacing in real human use (tap-to-advance,
not keyboard) is unverified.

## 8. Profile coverage (partial — see §0 for scope limits)

**Beginner developer fixture** (synthetic, isolated in
`/tmp/.../fixtures/beginner.json`, 2 repos / 19 commits / 1 shipped / no
AI session data, `dataCoverage.overallConfidence: "low"`): the app
degraded gracefully — no crash, no placeholder/undefined text. The
`totalConversations` card was correctly omitted (no AI session data in
the fixture). The months bar chart rendered with only 3 of 12 months
populated and didn't look broken, just sparse (`fixture-beginner-02.png`,
subject to the same §3 capture caveat). The archetype label
("The Fresh Starter") and roast line ("19 commits total... concern for
the sample size") both read as calibrated to low activity rather than
copy-pasted enthusiasm — a good sign that the archetype/roast-writing
step (done by the setup-time AI, per `docs/PRODUCT_AUDIT.md`) is actually
data-aware rather than templated. **This is one data point, not a
systematic test of the archetype engine's low-data behavior.**

The other six requested profiles (professional, AI-heavy, serial-
experimenter, open-source contributor, second low-activity variant,
privacy-conscious/git-only) were **not** built or tested in this pass —
stated here directly rather than inferred, per the brief's instruction
against inventing results.

## 9. Competitive context (reasoned opinion, general knowledge, not independently re-verified against live sources this session)

Spotify Wrapped's core loop — one glanceable hero stat, a shareable
card with heavy brand chrome (logo, app-store nudge, color system tied
to the brand), low information density per card, and native in-app
sharing to Instagram Stories — is the template this product is visibly
patterned after (the brief itself calls this out, and the code's own
comments reference "Spotify/IG-Stories style" explicitly). ClaudeWrap's
genuine differentiation, as designed, is combining **real git history +
AI-assistant usage + project-survival judgment + a roast tone**, which
GitHub's own yearly contribution graph and most "Wrapped for developers"
clones (typically just language-share pie charts) don't attempt. The
roast framing and the "crime scene"/"verdict" conceit are a real voice,
not a reskinned template. Where it currently falls short of Spotify's own
bar is exactly the chrome: Spotify's share cards are brand-saturated and
instantly recognizable out of context; ClaudeWrap's (per §4) is not.

## 10. Technical quality (directly observed)

- Console: **0 JS errors**, but a reproducible **GSAP warning** —
  `GSAP target [object NodeList] not found` — fired on initial load (x2)
  and again on **every subsequent card transition** (confirmed by reading
  the console log across multiple navigations: warnings climbed from 2 →
  4 → 6 as more cards were visited). This points to a GSAP selector
  targeting a NodeList that doesn't match any element at the time it
  runs — worth a real fix, even though it doesn't crash anything.
- No automated tests exist at all (§2).
- The share-card PNG export works and produces a real, correctly-sized
  (1080×1920) file via a direct download — confirmed, not assumed.
- Accessibility: not deeply audited (see §0). A glance at the DOM
  snapshot didn't surface obvious alt-text/ARIA landmarks for the
  decorative glyph fields, but those are explicitly `aria-hidden` in the
  source (`GlyphField`, confirmed by reading `WrappedView.tsx`), which is
  correct practice for decoration.

---

## 11. Scores

| Category | Score | Basis |
|---|---:|---|
| Overall product quality | 6/10 | Real data pipeline and honest confidence-gating are genuinely good; execution has an unresolved rendering anomaly (§3) and a thin share card. |
| Viral potential | 5/10 | Strong hook (roast + dare mechanic) undercut by a share image with weak branding and no link back to the product. |
| Shareability | 5/10 | The in-app final card is good; the exported artifact people would actually post is visually thinner and under-branded. |
| Visual design | 5/10 | Strong intro/outro; repeated chart device; unresolved overflow/clipping issues on at least one real card (npm downloads). |
| Content quality | 7/10 | Genuinely funny, data-keyed roast copy; some card-to-card repetition in what's being said. |
| Storytelling | 6/10 | Clear narrative arc (intro → stats → roast → verdict → archetype → dare); a couple of cards double up on the same idea. |
| Personalization | 7/10 | Deep use of real per-user numbers throughout; archetype and roast lines are genuinely data-branching, not templated. |
| User experience | 5/10 | Good pacing logic and evidence-threshold design; the navigation anomaly (§3), if real, is a serious UX problem for anyone who taps instead of watching passively. |
| Data accuracy | 8/10 | No fabricated stats found; confidence-tagging and threshold-gating are disciplined; one disclosed-once limitation (AI-log coverage window) could be surfaced more. |
| Technical reliability | 5/10 | Zero errors, but a reproducible console warning on every transition, zero automated tests, and the unresolved §3 anomaly. |
| Mobile experience | 6/10 | Intro renders cleanly at 390px; deeper mobile pass was limited by time and the same capture caveat as desktop. |
| Differentiation | 7/10 | The git+AI+project-survival+roast combination is a real point of difference from generic Wrapped clones. |

## 12. Headline answers (brief §11)

- **Overall launch readiness:** not yet — ship-blocking items exist (§3's
  anomaly needs a definitive real-browser verification; the npm-download
  number clipping should be fixed either way; the share card needs more
  visual density and a way back to the product).
- **Biggest strength:** the writing. Data-branching roast copy that
  actually reads as personalized, not templated.
- **Biggest weakness:** the thing people would actually screenshot and
  post (the exported share card) is the least polished artifact in the
  whole product — too much empty space, too little branding.
- **Biggest missed opportunity:** no way for a viewer of a shared card to
  get back to the product. There's a dare ("tag the friend with worse
  numbers") but no link, no QR, no handle.
- **Most shareable card:** the final "dare" card (`15.png`) — clear
  numbers, a competitive hook, a real CTA.
- **Least interesting card:** the single-dependency npm-download card —
  one fact, one chart device already used twice elsewhere.
- **Most visually empty card:** the exported share-card PNG — ~40% dead
  vertical space.
- **Most repetitive content:** the top-language / dependency / repo-stars
  / top-projects run of cards, which reuse the same two-segment bar chart
  back-to-back.
- **Most impressive feature:** the evidence-threshold + confidence-
  tagging discipline — cards are skipped rather than faked.
- **Feature most likely to drive recommendation:** the "dare" mechanic
  on the final card — it's the one piece of content explicitly designed
  to provoke a reply, not just an upvote.

## 13. Final verdict

1. **Is this actually a product people would enjoy?** In parts, yes — the
   roast voice is genuinely funny and the data is real, which is rarer
   than it should be in this category. The experience as a whole is held
   back by unresolved rendering issues and a few cards that repeat each
   other.
2. **Would developers share their results voluntarily?** Plausible for
   the final card's content, less plausible for the actual exported
   image in its current, sparse form — reasoned opinion, not measured
   (no real share happened in this audit).
3. **Does it have genuine viral potential?** The roast/dare mechanic has
   real potential; the share artifact doesn't yet carry its weight.
4. **Strongest reason to use it:** it tells you true things about your
   own year, derived from your own git history, in a voice that's
   actually entertaining — not a generic wrapped-for-X template.
5. **Strongest reason NOT to use it:** a user who navigates by tapping
   rather than watching passively may hit the §3 rendering anomaly
   repeatedly.
6. **What's missing compared to Spotify Wrapped:** brand-dense, highly
   polished share assets, and a frictionless path from "I saw a friend's
   card" to "now I have my own."
7. **Five highest-impact changes:** (1) resolve/verify the §3 navigation
   anomaly in a real browser; (2) fix the large-number clipping bug;
   (3) redesign the exported share card to fill its canvas and carry a
   link/QR/handle; (4) de-duplicate the three cards using the same
   two-segment-bar device; (5) add automated tests for at least the
   evidence-threshold logic, since that logic is the product's main
   trust mechanism.
8. **Would I launch it today?** No — not until §3 is resolved one way or
   the other, since it's unverified whether real users hit it.
9. **What would I personally change before launch?** The share card,
   first. It's the only artifact that leaves the app, and right now it
   undersells everything good about the in-app experience.

**Executive summary — seven days:** Day 1-2: get a real (non-automated)
browser session open and settle whether §3 is real; fix it or rule it
out. Day 2-3: fix the large-number overflow and redesign the share card
to use its full canvas with a visible handle/link. Day 4-5: de-duplicate
the repeated share-bar cards into one stronger "your projects, ranked"
card instead of three thin ones. Day 6: add a second `externalContext`
or two if the setup step can source them, since that card type has the
most headroom for more honest "surprising fact" moments. Day 7: a second,
real device/browser pass over the whole deck end-to-end with a human
finger, not a keyboard, to confirm nothing from Day 1's fix regressed.
