# Post-Audit Action Plan

Prioritized backlog derived from `docs/VIRALITY_AND_PRODUCT_AUDIT.md` and
`docs/CARD_BY_CARD_UX_AUDIT.md`. Each item states the problem, the
evidence behind it, why it matters, a proposed fix, expected impact, and
implementation complexity — per the audit brief's required format.

---

## P0 — Must fix before launch

### P0-1. Determine and resolve the deck navigation/clipping anomaly
- **Problem:** When advancing via `ArrowRight` (not just autoplay), the
  StoryDeck frame repeatedly appeared frozen between two cards — two
  different background tones visible at once, each with content clipped
  by the frame's `overflow: hidden` — reproduced at desktop and mobile
  viewports, and still present 3 seconds after the last navigation with
  autoplay explicitly paused.
- **Evidence:** `docs/audit-screenshots/02.png`–`14.png`,
  `mobile-02.png`, `bug-dependency-overflow-check.png`. Root cause not
  conclusively diagnosed in this audit (see main report §3) — could be a
  real state bug in `StoryDeck.tsx`'s `next`/`prev`
  callback-identity-churn-per-render, or an automation/headless-capture
  artifact.
- **Why it matters:** if real, it means any user who taps through instead
  of passively watching autoplay sees broken cards most of the time —
  directly contradicts "every recap card" working, and would tank trust
  and shareability immediately.
- **Proposed solution:** open the app in a real, non-automated browser
  (desktop and a physical phone), tap through the entire deck by hand,
  and watch DevTools' Elements panel for the `translateX` value settling
  after each tap. If it reproduces, audit `StoryDeck.tsx`'s `next`/`prev`
  `useCallback` dependency arrays and the `keydown` effect's
  resubscription behavior; if it doesn't reproduce by hand, document that
  this was an automation-only artifact and move on.
- **Expected impact:** either fixes a launch-blocking bug or clears the
  single biggest open question in this audit.
- **Complexity:** Low to verify (an afternoon with a real device); Medium
  to fix if real (likely a `useRef`-based index instead of closure-
  captured callbacks).

### P0-2. Fix large-number clipping in `BigNumber`
- **Problem:** A 10-digit formatted number (`6,155,170,356`, the npm
  download count) is visually clipped mid-digit at the card's edge.
  Reproduced twice independently, including once after a 3-second
  settled wait with autoplay paused — higher confidence this is a real
  bug, not just the §3 artifact.
- **Evidence:** `docs/audit-screenshots/06.png`,
  `bug-dependency-overflow-check.png`.
- **Why it matters:** any user whose top dependency happens to be a
  widely-used package (eslint, lodash, react, etc. — all billion-plus-
  download packages) will hit this. It's not an edge case; it's the
  modal case for popular ecosystems.
- **Proposed solution:** cap `BigNumber`'s font size responsively (clamp
  by character count) or switch very large values to compact notation
  ("6.2B downloads") above a threshold, matching how `MultiplierPips` and
  other cards already abbreviate.
- **Expected impact:** removes a concrete, visible bug that would affect
  a large share of real users' dependency cards.
- **Complexity:** Low — a font-size clamp or number-formatting change in
  one shared component.

### P0-3. Redesign the exported share-card PNG
- **Problem:** The downloaded share card (the only artifact that ever
  leaves the app) has ~40% empty vertical canvas and essentially no
  visible branding beyond one small line of text at the bottom — no URL,
  QR code, or handle.
- **Evidence:** `docs/audit-screenshots/share-card-export.png` (actual
  downloaded file, inspected directly).
- **Why it matters:** this is the single piece of content that drives any
  organic growth loop (brief §3C). An image that looks unfinished and
  carries no way back to the product can't convert a viewer into a new
  user, no matter how good the in-app experience is.
- **Proposed solution:** rebalance the canvas layout to use its full
  height (e.g., add a compact chart or the archetype badge into the dead
  space), and add a small, legible wordmark + URL or QR code near the
  bottom, sized for legibility at typical feed-thumbnail scale.
- **Expected impact:** directly improves §3C's "natural reason to
  discover the product" — the most-cited weakness in the whole audit.
- **Complexity:** Medium — changes to `src/lib/shareCard.ts`'s canvas
  layout logic; no backend or schema changes needed.

### P0-4. Fix the recurring GSAP console warning
- **Problem:** `GSAP target [object NodeList] not found` fires on page
  load (x2) and again on every subsequent card transition (confirmed:
  warning count climbed 2 → 4 → 6 as more cards were visited).
- **Evidence:** console logs captured during the browser session
  (`.playwright-mcp/console-*.log`, referenced in the main audit §10).
- **Why it matters:** a warning on every single transition suggests a
  GSAP selector is targeting elements that don't exist at call time —
  harmless today, but a latent source of future breakage if that
  selector's assumptions change, and it pollutes the console for anyone
  debugging a real issue later.
- **Proposed solution:** find the GSAP call using a NodeList target
  (likely in `WrappedView.tsx`'s per-tone glyph/wash animations or
  `StoryDeck.tsx`'s frame scale animation) and guard it with a
  length/null check before calling `gsap.to`/`gsap.fromTo`.
- **Expected impact:** clean console, lower risk of silent future
  breakage.
- **Complexity:** Low.

---

## P1 — High-value improvements

### P1-1. De-duplicate the repeated two-segment share-bar device
- **Problem:** The same "highlighted item vs. everything else" bar
  chart is reused for top language, GitHub stars, and top projects —
  three appearances of the identical visual idea within a 15-card deck.
- **Evidence:** confirmed by reading `WrappedView.tsx`'s shared
  `ShareBar` component usage sites, and in the rendered cards
  (`docs/CARD_BY_CARD_UX_AUDIT.md` cards #3, #8, #9).
- **Why it matters:** repeated visual devices make a short deck feel
  longer and less crafted; the brief explicitly calls out repetitive
  layouts as a quality problem.
- **Proposed solution:** vary at least one of the three — e.g., render
  the top-projects ranking as a plain numbered list instead of a bar, or
  merge the GitHub-stars and GitHub-contributions cards into one "GitHub,
  by the numbers" card (also addresses P1-2).
- **Expected impact:** meaningfully improves perceived visual variety
  without adding new data requirements.
- **Complexity:** Low-Medium — presentation-only change, no new data.

### P1-2. Merge or re-sequence project-judgment cards
- **Problem:** "What you shipped the most of" (top projects by lines) and
  "The verdict is in" (shipped/ongoing/abandoned) both pass judgment on
  projects within two cards of each other.
- **Evidence:** `docs/CARD_BY_CARD_UX_AUDIT.md` cards #8 and #16.
- **Why it matters:** the brief explicitly asks that cards have distinct
  purposes; back-to-back project-judgment cards risk feeling redundant.
- **Proposed solution:** keep "the verdict is in" (more visually distinct
  — three-way split, abandoned-project chips) and either cut or
  significantly shorten the "what ate your year" card, folding its #1
  project callout into the verdict card's shipped section.
- **Expected impact:** tightens pacing without losing information.
- **Complexity:** Medium — requires restructuring two card-building
  blocks in `WrappedView.tsx`.

### P1-3. Fold the "1 of N possible names" card into the archetype card
- **Problem:** this card re-explains the same archetype the previous card
  just revealed, rather than adding new information.
- **Evidence:** `docs/CARD_BY_CARD_UX_AUDIT.md` card #19; confirmed by
  reading the two adjacent card-building blocks in `WrappedView.tsx`.
- **Why it matters:** its best idea (a real combinatorial fact instead of
  a fake percentile) is good and worth keeping — it just doesn't need a
  whole extra card.
- **Proposed solution:** move the "1 of N" headline and the "not a
  comparison to anyone else's year" line into the main archetype card as
  a footnote, and drop the standalone card.
- **Expected impact:** shortens the deck by one card without losing its
  best idea; improves pacing (brief §7 explicitly asks whether some cards
  should be merged).
- **Complexity:** Low.

### P1-4. Populate more `externalContext` entries where sources exist
- **Problem:** the schema supports up to 4 external, cited comparisons
  per run; the real dataset only had 1.
- **Evidence:** `public/my-wrapped.json` inspection; schema in
  `src/schema/wrapped.ts`.
- **Why it matters:** this card type is the best-positioned in the deck
  to deliver genuinely surprising, cited statistics — the brief's
  "surprising statistics" viral hook — and it's currently underused.
- **Proposed solution:** update `SETUP_PROMPT.md`'s investigation step to
  actively look for 2-3 honest external comparisons (ecosystem growth,
  reputation surveys, usage-share stats) instead of stopping at one, with
  the same "skip if no honest match" discipline already in place.
- **Expected impact:** more variety and more "huh, didn't know that"
  moments per run.
- **Complexity:** Low — prompt/process change, no code change.

### P1-5. Surface the AI-session-log coverage limitation more than once
- **Problem:** the real dataset discloses that AI session logs only
  cover ~34 days, but this is stated once on the intro card and not
  repeated on the topics or archetype cards most affected by it.
- **Evidence:** `public/my-wrapped.json`'s `dataCoverage.limitations`;
  confirmed the topics/archetype card copy in `WrappedView.tsx` doesn't
  reference it.
- **Why it matters:** brief §6 explicitly asks whether missing/limited
  sources are clearly identified on the cards that depend on them, not
  just once at the start.
- **Proposed solution:** add a small, low-emphasis caption on the topics
  and archetype cards when `dataCoverage.coveragePercentOfYear < 100`,
  e.g., "based on the last ~N days of session logs."
- **Expected impact:** improves trust/transparency at near-zero visual
  cost.
- **Complexity:** Low.

### P1-6. Add automated tests for the evidence-threshold logic
- **Problem:** no test script or framework exists in the project at all.
- **Evidence:** `package.json` has no `test` script and no test
  dependency.
- **Why it matters:** the evidence-threshold/confidence-gating system
  (§6 of the main audit) is the product's primary trust mechanism — a
  regression there (e.g., a card rendering with a stat below its
  intended minimum) would silently undermine the product's core promise
  of honesty.
- **Proposed solution:** add a minimal test setup (Vitest, given the Vite
  toolchain already in use) covering just the threshold-gating
  conditionals in `WrappedView.tsx` and the `parseWrapped` schema
  validation path.
- **Expected impact:** protects the product's most important
  differentiator from silent regression.
- **Complexity:** Medium — first test infrastructure in the repo, but
  the logic under test is already fairly isolated (pure functions/
  conditionals).

---

## P2 — Future opportunities

### P2-1. Test the remaining six user profiles from the audit brief
- **Problem:** this audit only tested the real dataset and one synthetic
  "beginner" fixture; professional, AI-heavy, serial-experimenter, open-
  source-contributor, privacy-conscious/git-only, and a second low-
  activity variant were not exercised.
- **Why it matters:** the brief specifically asks whether the product
  degrades gracefully across a spread of real-world usage patterns, not
  just one.
- **Proposed solution:** build the remaining fixtures (isolated, outside
  `public/`, per the same method used for the beginner fixture in this
  audit) and run the same card-by-card pass.
- **Expected impact:** closes a known gap in this audit's coverage.
- **Complexity:** Low per fixture, but adds up — budget a half-day.

### P2-2. Vary the visual treatment of "crime scene"-style cards
- **Problem:** the 24-hour radial commit clock is the deck's most
  visually distinctive non-bar-chart element, but it appears only once
  and relatively late in the sequence.
- **Why it matters:** it's a genuinely strong idea (per the card-by-card
  audit, #12) that's currently buried behind several thinner stat cards.
- **Proposed solution:** consider resequencing so a visually distinctive
  card appears earlier, to avoid several consecutive "number + bar" cards
  in a row.
- **Expected impact:** improves pacing variety; purely a sequencing
  change, no new content.
- **Complexity:** Low.

### P2-3. Production-build performance pass
- **Problem:** this audit only profiled the Vite dev server, not a real
  production build.
- **Why it matters:** dev-server performance isn't representative of
  what a real user's browser loads.
- **Proposed solution:** run `npm run build` + `npm run preview`, and
  check bundle size, GSAP plugin tree-shaking, and load time under a
  throttled network profile.
- **Expected impact:** confirms (or surfaces problems with) real-world
  load performance before launch.
- **Complexity:** Low to run, unknown complexity to fix anything found.

### P2-4. Accessibility pass beyond the surface-level check done here
- **Problem:** this audit only confirmed that decorative glyph fields are
  correctly `aria-hidden`; it did not do a full screen-reader or
  keyboard-only walkthrough.
- **Why it matters:** brief §10 asks for accessibility explicitly.
- **Proposed solution:** a dedicated pass with a screen reader and
  keyboard-only navigation (confirm `ArrowRight`/`ArrowLeft` are
  discoverable, confirm card text has a sensible reading order given the
  "split"/"top" layouts).
- **Expected impact:** closes a real gap in this audit and in the
  product's current testing.
- **Complexity:** Low to medium.
