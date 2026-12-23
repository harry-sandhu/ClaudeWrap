# How Spotify Wrapped actually works — research for ClaudeWrap

Sources: Spotify's own newsroom methodology post (Dec 2025), Wikipedia's
"Spotify Wrapped" article, and community/press coverage of accuracy
complaints. Spotify's own page is the only authoritative source here;
everything else is secondary reporting, flagged as such below.

## 1. The data window — and it's genuinely incomplete, on purpose

Spotify's own 2025 methodology page says Wrapped "captures your 2025
listening journey from **January until mid-November**, just a few weeks
prior to this year's launch on December 3." They call that "nearly a full
year," not a full year. Wikipedia's reporting on earlier years is less
consistent — some years cited an October 31 cutoff, with one Spotify
staffer attributing it to "logistical" (QA) reasons, and a 2023 tweet
claiming data collection continued past October 31 that year.

**Takeaway for ClaudeWrap:** Spotify — with a dedicated Hadoop/Kafka
pipeline and a fixed, predictable data source — *still* ships with
~6-8 weeks of the year missing, and says so plainly rather than
pretending it's complete. ClaudeWrap's `dataCoverage.coveragePercentOfYear`
honesty mechanism is the right instinct, not overcautious — even the
best-resourced version of this product in the world doesn't claim 100%.

## 2. Real thresholds and exclusions (official, from Spotify's own page)

| Category | Real rule |
|---|---|
| Top Songs | needs ≥30 tracks streamed |
| Top Albums | ≥70% of an album's tracks played; singles/EPs/compilations excluded |
| Top Podcasts | ≥60 minutes across ≥3 episodes on ≥3 different days |
| Audiobook "explored" | 70% completion OR ≥60 minutes |
| Top-5 Artist Sprint | a top-5 artist listened to over >2 months |
| Listening Age | DOB 1925+, plus 5 streams in a 5-year release band |
| Listening Archive | >20 days of "significant listening" |
| Minutes Listened | **actual listening time**, not content length (2x-speed podcasts count real time) |
| Private Mode / "exclude from Taste Profile" | counts toward total minutes, **excluded** from taste-based stories (top songs/artists/genres) |
| White noise | filtered from taste stories, still counts toward minutes |

Spotify's own words: *"Each story is made to be accurate, fair, and
reflective, while still keeping a sense of mystery and magic."*

**Takeaway for ClaudeWrap:** this is exactly the `confidence`/`estimated`
pattern we already use, just expressed as hard thresholds instead of a
qualitative flag. Worth adopting directly: e.g. don't show a "top
language" stat with 2 data points the same way as one with 200 — either
a minimum-evidence threshold per stat, or at least a lower confidence tier
below a certain count.

## 3. Ranking methodology (official)

- **Top Songs:** ranked by play frequency (count), not total time.
- **Top Albums:** play count *and* "how evenly you listened across all of
  them" (so binge-replaying one track ≠ a top album).
- **Top Podcasts:** ranked by minutes.
- **Top Artists:** "We count every play, giving the spotlight to the main
  artist... while featured artists... receive supporting credit" — then
  compared against global listeners as a percentile ("you're in the top
  X% of Y's fans").
- **Top Genres:** a calculated "genre score" per track, aggregated.

**Takeaway:** the percentile-vs-global-fans framing ("top X% of listeners")
is a cheap, high-impact device we don't currently have anywhere in
ClaudeWrap — it reframes a raw number into a social comparison, which is
a big part of why Wrapped stats feel significant. We have no population
to compare against (no central server, no other users' data), so this
specific mechanic isn't directly portable without inventing a number —
but it's worth noting as the single biggest "why Spotify's numbers feel
meaningful" lever, and a flag for why we must *never* fake a percentile
ourselves just to chase that feeling.

## 4. Card categories and order

Per Spotify's own page (categories listed, not confirmed in strict
display order): **Minutes Listened → Top Genres → Top Songs → Top Albums
→ Top Podcasts → Top Audiobook Genre → Top Artists → Fan Leaderboard →
Top 5 Artist Sprint → Clubs → Listening Age → Listening Archive.**

Per Wikipedia (older years, general pattern): a handful of core
"musicians, songs, genres" cards, with podcasts/quizzes/playlists added
in 2020, astrological sign and oldest song added in 2018, Premium badges
in 2020. Producers get a separate, more detailed internal version.

**Takeaway:** our current ordering (intro → totals → topics → coding
profile → roast stats → roast lines → archetype → share) roughly mirrors
Spotify's pattern of "broad summary stat first, specific rankings next,
more playful/gimmick cards in the middle, shareable highlight last." No
major restructuring needed, but the "Clubs"/"Fan Leaderboard" idea (a
light, gimmicky bonus card) is a reasonable candidate for a future
ClaudeWrap card — e.g. an "AI Archetype club" — without inventing fake
precision anywhere.

## 5. Presentation / UX (per Wikipedia + press, not Spotify's own page)

- "A series of sequential screens of information, with the last one
  containing the invitation to share." Explicitly modeled on social
  media Stories format starting 2019 — confirms the Instagram/Snapchat
  Stories lineage we already copied into `StoryDeck`.
- Sharing is core to the format from year one: Instagram, and in 2020 a
  TikTok hashtag challenge plus Snapchat/Instagram filters.
- No official detail found on animation library or exact per-card timing
  (a third-party blog claims Spotify used Rive for 2025's animations, but
  that's unconfirmed secondary reporting).

**Takeaway:** nothing here contradicts our current build (horizontal
Stories-style deck, auto-advance, tap zones, shareable end card). We're
structurally aligned with the format's own origin.

## 6. Accuracy complaints (important, and reassuring for our approach)

Widespread user complaints exist even for Spotify's resourced pipeline:
missing plays for daily-played songs, top artists appearing for only a
couple of months, shared-account skew (kids' listening polluting a
parent's Wrapped), inconsistent country/region switching effects, and a
general "black box" complaint about the ranking algorithm. A 2025 analysis
(KUOW) concludes the discrepancies come from "muddy data methodology,
timing, and psychology," not malice.

**Takeaway — this is the strongest validation of ClaudeWrap's whole
design premise:** even Spotify, with exclusive first-party access to
every stream, gets this wrong often enough to generate years of forum
complaints, specifically because it hides its methodology and presents
results as authoritative. ClaudeWrap's `dataCoverage`/`confidence` system
— showing *why* a number might be thin, rather than hiding it — is a real
differentiator, not just a hedge. Keep leaning into transparency as the
product's trust mechanism; it's solving a problem Spotify demonstrably has
never solved for its own users.

## Motion and animation

Research pass specifically on how Wrapped's story cards move, since
ClaudeWrap's first animation pass (one shared GSAP pop on the hero number,
flat CSS fades on lists) made every card feel the same.

- **Hybrid Lottie + native split.** Spotify's own 2024 engineering post on
  2023 Wrapped says they moved "Lottie-first whenever it made sense" for
  generic, non-personalized brand/intro animation (After Effects exports,
  one build shared across platforms), but kept **native** animation code
  for anything data-driven — Lottie's JSON keyframes can't parameterize
  off a specific user's numbers, and interactive bits like the card flip
  needed native code to respond to touch — [engineering.atspotify.com, Jan
  2024](https://engineering.atspotify.com/2024/01/exploring-the-animation-landscape-of-2023-wrapped).
  **Takeaway for ClaudeWrap:** the generic/brand moments (intro, share
  card chrome) can afford more decorative flourish since they don't carry
  per-user data; the data-bearing numbers (total conversations, slop
  stats, project counts) are exactly where the motion needs to be driven
  by the real value animating in, which is already what `useCountUp` and
  `HeroPop` do — this validates keeping that split rather than suggesting
  a rewrite.
- **Distinct per-card motion vocabulary, not one repeated effect.** A
  60fps.design breakdown of 2025 Wrapped's "highlights" transition
  describes high-contrast text that scales up to fill the screen,
  staggered grid reveals for lists of artists, and springy
  carousel-snapping physics — three different techniques for three
  different content shapes, not one fade reused everywhere —
  [60fps.design](https://60fps.design/shots/spotify-2025-wrapped-highlights-transition-text-animation).
  **Takeaway:** this is the direct justification for giving each
  ClaudeWrap card type (numeral, list, bar chart, archetype, final card)
  its own distinct entrance choreography instead of one shared `HeroPop`
  reused on every card — implemented below.
- **Typography on layered planes, title-sequence feel.** Active Theory's
  2018 technical case study on the original web Wrapped describes
  typography placed on different Z-depth planes with parallax-like motion
  so the story reads like a title sequence rather than a static slide —
  [medium.com/active-theory, 2018](https://medium.com/active-theory/spotify-wrapped-2018-technical-case-study-5b7cfb7e9d3a).
  Secondary/unofficial sources (not Spotify's own) describe the general
  "Wrapped style" as one big number per card with a short, punchy burst
  of motion rather than continuous ambient movement — entrance-weighted,
  not idle-looping — consistent with this project's existing
  "one orchestrated moment per card" principle; no official Spotify source
  was found confirming continuous background motion, so ClaudeWrap keeps
  motion concentrated on entrance (plus one restrained idle glow on the
  flame card specifically, since heat/pulse is the literal concept of
  that card) rather than adding looping motion everywhere.

## Concrete follow-ups worth doing in ClaudeWrap

1. [x] Add a minimum-evidence threshold (not just a confidence label) for
   specific stats — e.g. don't render a "top language" or "top topic"
   card at all below some count, matching Spotify's "≥30 tracks" pattern,
   rather than showing a technically-true but meaningless stat from 2
   data points. **Done:** `src/lib/thresholds.ts`, applied in
   `WrappedView.tsx` for totals/months/topics/languages.
2. [x] Consider one lightweight "bonus/gimmick" card in the deck (Spotify's
   "Clubs"/astrological-sign/Fan-Leaderboard equivalent) for delight,
   as long as it's built from real derived data, never invented. **Done:**
   the "1 of N possible archetypes" card right after the archetype reveal
   — N is the real size of `score_archetypes()`'s word-bank combination
   space (computed in `build_git_activity.py`, carried through
   `insights.personalityArchetype.totalPossibleNames`), not an invented
   number.
3. Do **not** attempt a population-percentile stat ("top X% of users")
   without a real population to compare against — flag this explicitly
   as a line we don't cross, since we have no backend/no other users'
   data to compare to honestly. The bonus card above is the deliberately
   safe version of this instinct: a real combinatorial fact about *our
   own scoring code*, framed explicitly as not a comparison to other
   users (see the card's own disclaimer line).
