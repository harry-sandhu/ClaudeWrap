# Card-by-Card UX Audit

Companion to `docs/VIRALITY_AND_PRODUCT_AUDIT.md`. Read that document's
§3 first — most screenshots below (all except the intro and final cards)
were captured during a reproducible mid-transition/clipping state whose
root cause (real bug vs. automation artifact) was not conclusively
determined in this pass. Scores below are adjusted to credit confirmed
*content* while treating final at-rest *layout* as unconfirmed where that
caveat applies — this is noted per card.

Screenshots: `docs/audit-screenshots/`. Cards are listed in the order
they appeared for the real dataset (`public/my-wrapped.json`, year 2026,
roast mode on).

---

### 1. Intro — "Time to git blame yourself."
**Screenshot:** `01-intro.png` (clean, full capture, no caveat).
**Score: 8/10**
- **Works:** Bold two-line wordmark headline, real data-coverage line
  ("medium confidence · ~100% of the year"), an actual coverage timeline
  bar, a huge decorative "'26" ghost numeral, scattered glyphs tied to the
  intro's own vocabulary (branch symbol, arrows). Strong first impression.
- **Doesn't:** The scattered glyphs are purely decorative and slightly
  generic (a circle, a slash) — fine, not a flaw, just not best-in-deck.
- **Why it feels complete:** single clear headline + one supporting data
  point, nothing competing for attention.
- **Recommendation:** none needed — this is the strongest template in the
  deck; other cards should borrow its restraint.

### 2. Total conversations — "You said 'hi claude' this many times: 555"
**Screenshot:** `02.png`, `mobile-02.png` (both under the §3 caveat).
**Score: 6/10** (content confirmed, final layout unconfirmed)
- **Works:** Count-up number, a mini sparkline across months, a specific
  joke ("Stack Overflow would've closed half of these as a duplicate")
  that's keyed to the number's register, not generic.
- **Doesn't:** Depends entirely on one number plus one sparkline; no
  comparison or ranking context (e.g., which month drove it).
- **Recommendation:** fold in a "busiest week" or "longest single
  conversation" detail if the underlying session-log data supports it —
  currently this is one step short of the "don't just show Python" bar
  the brief sets.

### 3. Active months bar chart — "Your commitment issues, visualized"
**Screenshot:** `03.png` (§3 caveat applies).
**Score: 7/10**
- **Works:** Real per-month bar chart, a 3-stat footer row (total / avg /
  peak month), and a roast line that branches on the actual peak-to-
  average ratio (confirmed in code: three distinct joke tiers depending
  on `peakRatio`).
- **Doesn't:** Visually this is the same "bar chart + stat row" shape
  that recurs later for the npm-download and star cards — differentiated
  by subject, not by form.
- **Recommendation:** none urgent; this is a legitimately strong data
  card.

### 4. Topics cloud — "What you spiraled about at 2am"
**Screenshot:** `04.png` (§3 caveat).
**Score: 6/10**
- **Works:** Ranked list with numbered rank bars (01, 02...), real topic
  labels from the actual dataset ("Four separate Minecraft mods at
  once", "A fintech app (AdGrow Paisa)") — genuinely specific and funny.
- **Doesn't:** Only 2 of 7 topics were visible in frame before the card's
  content was cut off by the §3 artifact — can't confirm whether all 7
  render cleanly without overlap at rest.
- **Recommendation:** verify all `MIN_TOPICS`-or-more entries actually
  fit in the card without truncation on a real device.

### 5. Coding profile — "How much of this was actually code: 93%"
**Screenshot:** `05.png` (clean enough to read fully despite caveat).
**Score: 7/10**
- **Works:** Ring stat + top language + a language-specific roast line +
  a real "Java turned 31 this year" trivia fact + a stacked language bar
  with a legend. This is one of the more information-dense, well-
  justified cards — closest to what the brief asks for instead of "your
  top language: Python."
- **Doesn't:** Visually busy — ring stat, big language name, roast line,
  trivia fact, bar, legend all stacked vertically in one column; it's the
  single densest card in the deck and borders on too much at once.
- **Recommendation:** consider splitting the trivia fact into its own
  (very short) beat, or demoting it to a hover/footnote treatment.

### 6. External context — language usage-share comparison
**Screenshot:** (visible as the pink half of `bug-dependency-overflow-check.png` and the earlier `05.png`/`06.png` transition pair).
**Score: 6/10**
- **Works:** A real, cited claim ("roughly 30% of professional
  developers... per Stack Overflow's 2025 Developer Survey") with a ring
  stat visualizing the percentage pulled directly out of the claim text.
- **Doesn't:** Only one `externalContext` entry exists in the real data
  even though the schema supports up to 4 — this card type has headroom
  that isn't being used.
- **Recommendation:** source 1-2 more external comparisons per run where
  possible; this is the card type best positioned to deliver the brief's
  "surprising statistic" ask, and it's currently underfilled.

### 7. Dependency trivia — "@eslint/js, 6.15B downloads"
**Screenshot:** `06.png`, `bug-dependency-overflow-check.png`.
**Score: 4/10** — **confirmed bug, not just a caveat.**
- **Works:** Real npm registry number, a good deadpan joke ("It has never
  once pushed back on your pull request").
- **Doesn't:** The formatted number `6,155,170,356` is **clipped mid-
  digit** in two independent captures, including one taken 3 full seconds
  after navigation with autoplay explicitly held paused — this specific
  overflow reproduced consistently enough to treat as a real, not
  artifact-only, bug (see main audit §3/§4).
- **Recommendation:** cap `BigNumber`'s font-size (or switch to a
  compact "6.2B" formatting) for values beyond ~8-9 digits so they never
  rely on viewport-dependent wrapping.

### 8. Top projects — "What actually ate your year"
**Screenshot:** `07.png`–`08.png` region (§3 caveat).
**Score: 6/10**
- **Works:** #1 project called out large, then a ranked bar list for the
  rest, then a share-bar summarizing "share of lines shipped, top 5
  repos." Clear hierarchy.
- **Doesn't:** Uses the same two-segment/multi-segment share-bar device
  as the repo-stars and top-language cards — third appearance of the same
  chart type in a 15-card deck.
- **Recommendation:** vary the chart type for at least one of these three
  (e.g., a simple ranked list without the bar, or a treemap-style block)
  so the deck doesn't feel like the same component reskinned three times.

### 9. GitHub stars — "Your most socially-validated repo: ASD-STE100"
**Screenshot:** `08.png`–`09.png` region.
**Score: 5/10**
- **Works:** Real star/fork counts, a magnitude-aware roast ("60 strangers
  starred it. None of them opened an issue."), a share-bar vs. the rest
  of the account's stars.
- **Doesn't:** Another one-number-plus-bar card; least differentiated
  card in the deck alongside the dependency card.
- **Recommendation:** this is a reasonable candidate to merge with the
  GitHub-contributions card (#11) into one "your GitHub, by the numbers"
  card rather than two separate single-stat cards back to back.

### 10. Oldest commit — origin story
**Screenshot:** `09.png` region.
**Score: 7/10**
- **Works:** Real date, weekday computed from it, days-ago count, and —
  when it exists — a matched project's status/commits/lines in a small
  stat grid. Good use of a genuinely interesting anchor fact (your very
  first commit).
- **Recommendation:** none significant.

### 11. "Same calendar day" tech-history coincidence
**Not captured as a standalone clean screenshot** (fell inside the §3
transition run; content confirmed only via source-code reading of the
real data's matched date, not a clean visual capture).
**Score: 6/10** (content-only assessment)
- **Works:** A genuinely clever, honestly-caveated device — it only
  appears when a real calendar-day match exists between one of the
  person's own commit dates and a fixed, sourced tech-history event, and
  says explicitly "unrelated, obviously, but the calendar didn't have to
  do that." This is exactly the kind of "surprising but not fabricated"
  hook the brief asks for under viral hooks.
- **Recommendation:** none on content; recommend a clean manual
  screenshot before launch since this one was never confirmed visually.

### 12. "Case file: the commit history" — activity clock
**Screenshot:** `10.png` (§3 caveat; the radial clock itself was
partially visible and readable in frame despite the overlap).
**Score: 7/10** (visual idea is strong; at-rest cleanliness unconfirmed)
- **Works:** A 24-hour radial commit clock is a genuinely distinctive
  visual (not another bar chart), plus an evidence list (streak, biggest
  commit, top prefix, merges, active repos, commit span) and a verdict
  line that branches by midnight/weekend share.
- **Recommendation:** confirm this renders cleanly at rest — if it does,
  it's one of the best cards in the deck and deserves to be *earlier* in
  the sequence, not buried past several thinner stat cards.

### 13. "Scale check" — lines vs. King James Bible word count
**Not independently screenshotted this pass** (confirmed via source
reading only).
**Score: 6/10** (content-only)
- **Works:** A genuinely Spotify-Wrapped-style playful comparison, self-
  aware about its own inexactness ("It doesn't \[count as words], but
  it's a fun number").
- **Risk:** see main audit §5 — a screenshot of just the headline,
  stripped of the self-correcting caveat beneath it, could read as a
  straight-faced false claim. Low risk, worth a one-word hedge in the
  headline itself (e.g., "lines (≈ words, for fun)").

### 14. GitHub contributions + month heatmap
**Screenshot:** region near `10.png`-`11.png` transition.
**Score: 6/10**
- **Works:** Real, first-party GitHub number plus a month heatmap reusing
  the already-collected `activeMonths` data in a different visual form
  (heatmap vs. the earlier bar chart) — a good example of reusing real
  data without re-explaining it identically.
- **Recommendation:** none significant.

### 15. "The crime scene report" — slop/kept-share
**Screenshot:** `11.png` region.
**Score: 7/10**
- **Works:** Ring stat for kept-share, a volume-estimate headline, and a
  roast verdict that branches across four tiers by kept percentage —
  confirmed in source as four genuinely different sentences, not one
  template with a number swapped in.
- **Recommendation:** none significant.

### 16. "The verdict is in" — shipped/ongoing/abandoned
**Screenshot:** `11.png` (clean enough to read fully).
**Score: 7/10**
- **Works:** Three labeled progress bars, a share-bar summary, and a
  "rest in /dev/null" chip list of named abandoned projects — genuinely
  fun, specific, and visual (the skull-emoji chips are a nice touch).
- **Doesn't:** Thematically close to card #8 (top projects) — see main
  audit §5 on project-level cards doubling up.
- **Recommendation:** keep this one, since it's more visually distinct
  (chips + three-way split) than #8; consider trimming #8 instead if one
  has to go.

### 17. "The roast" — terminal-styled roast lines
**Screenshot:** `12.png`.
**Score: 8/10**
- **Works:** A genuinely good visual conceit — a fake terminal window
  chrome (traffic-light dots, `git log --roast` prompt) framing the
  punchiest, most specific roast line in the deck ("89 repos... higher
  hit rate... entire career"). This is a card someone would actually
  screenshot on its own.
- **Recommendation:** none; this is close to the deck's ceiling for
  "content as the whole visual."

### 18. Archetype reveal — "The Serial Shipper"
**Screenshot:** `13.png` (§3 caveat, large badge partially cut).
**Score: 7/10** (content strong; layout unconfirmed at rest)
- **Works:** A specific, estimated-confidence description grounded in
  real counts ("85 of your 89 repos... four separate Minecraft mods...
  a fintech app... a captcha-bypass tool"), not generic archetype prose.
- **Recommendation:** confirm the badge/label renders at full size
  without clipping; the partial capture makes this unconfirmed.

### 19. "1 of N possible names" — archetype namespace gimmick
**Screenshot:** `14.png`.
**Score: 5/10**
- **Works:** A real combinatorial fact instead of an invented population
  percentile — the code comments explicitly document this choice as more
  honest than a fake "you're in the top 3%" claim, which is a genuinely
  good call.
- **Doesn't:** As content, this re-explains the same archetype the
  previous card just revealed rather than introducing new information —
  functionally a second archetype card (see main audit §5).
- **Recommendation:** this is a good idea in the wrong slot — fold its
  best line ("1 of N") into the archetype card itself as a footnote
  rather than giving it a full separate card.

### 20. Final card — "The dare"
**Screenshot:** `15.png` (clean, full capture, no caveat); exported PNG
at `share-card-export.png`.
**Score (in-app): 8/10 / Score (exported PNG): 5/10**
- **Works (in-app):** Headline stat sentence, a dare ("Beat 17,239,693
  lines. Or stay quiet."), a 4-cell stat grid (conversations / archetype
  / shipped / top language), a clear "Tag the friend with worse numbers"
  CTA, and a working "Download the evidence" button — confirmed by
  actually clicking it and inspecting the resulting 1080×1920 PNG.
- **Doesn't (exported PNG):** ~40% of the exported canvas's vertical
  space is empty (two large gaps: between the headline block and the
  "Beat N lines" line, and below the shipped/ongoing/abandoned numbers);
  and branding is reduced to one small, low-contrast line at the very
  bottom with no link, handle, or QR code — see main audit §4/§12 for why
  this matters for the organic-growth loop.
- **Recommendation:** this is the single highest-leverage fix in the
  whole product (see main audit's 7-day plan) — redesign the exported
  canvas to fill its height and add a visible way back to the product.

---

## Summary table

| # | Card | Score | Confirmed at-rest? |
|---|---|---:|---|
| 1 | Intro | 8 | Yes |
| 2 | Total conversations | 6 | No (§3) |
| 3 | Active months bar | 7 | No (§3) |
| 4 | Topics cloud | 6 | No (§3) |
| 5 | Coding profile | 7 | Partial |
| 6 | External context | 6 | No (§3) |
| 7 | Dependency trivia | 4 | **Confirmed bug** |
| 8 | Top projects | 6 | No (§3) |
| 9 | GitHub stars | 5 | No (§3) |
| 10 | Oldest commit | 7 | No (§3) |
| 11 | Same-day coincidence | 6 | Not captured |
| 12 | Crime scene / activity clock | 7 | No (§3) |
| 13 | Scale check (Bible) | 6 | Not captured |
| 14 | GitHub contributions + heatmap | 6 | No (§3) |
| 15 | Slop/kept-share | 7 | Partial |
| 16 | Verdict (shipped/ongoing/abandoned) | 7 | Yes |
| 17 | The roast | 8 | Yes |
| 18 | Archetype reveal | 7 | No (§3) |
| 19 | "1 of N" namespace | 5 | Partial |
| 20 | Final "dare" (in-app) | 8 | Yes |
| 20b | Final share card (exported PNG) | 5 | Yes |
