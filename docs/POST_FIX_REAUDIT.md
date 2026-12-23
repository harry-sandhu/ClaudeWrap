# Post-Fix Re-Audit

Independent follow-up to `docs/VIRALITY_AND_PRODUCT_AUDIT.md`,
`docs/CARD_BY_CARD_UX_AUDIT.md`, and `docs/POST_AUDIT_ACTION_PLAN.md`,
after the P0 fixes described in that action plan were reportedly applied.
This pass is read-only (no source files modified) and re-verifies each P0
claim directly rather than trusting the summary handed to this auditor.

`public/my-wrapped.json` was never swapped in this pass — only read. Its
md5 (`c9ced13a1fef510689ec42185d268e88`) was checked before and after
every browser session and matched throughout; `git status --porcelain`
on the file is empty.

Screenshots for this pass live in `docs/audit-screenshots/post-fix/`.
Original screenshots (pre-fix) remain untouched in
`docs/audit-screenshots/`.

---

## 1. P0-1 — StoryDeck navigation/clipping anomaly

**Claim:** investigated by hand, concluded to be an automation-pause-race
artifact, not a real bug. No code changed.

**Independently re-verified: confirmed artifact, not a real bug.**

- Pressing `ArrowRight` and screenshotting *immediately* (no wait) does
  reproduce the exact symptom from the original audit: two cards
  overlapping, each half-clipped by the frame's `overflow:hidden`
  (`docs/audit-screenshots/post-fix/03.png`). This is expected — the
  frame's CSS transition is 520ms and a screenshot taken mid-transition
  will always show two cards. This is not what the original audit's P0-1
  item was actually asking about.
- Waiting ~2s after the same keypress (letting autoplay continue
  normally) shows a fully clean, single card
  (`docs/audit-screenshots/post-fix/03-settled.png`).
- The specific technique the original audit used to rule out "transition
  still in flight" — holding `pointerdown` without release for 3+ seconds
  — was re-run here with a real `PointerEvent('pointerdown')` dispatched
  immediately after an `ArrowRight` press, then a 3-second wait, then a
  screenshot: `docs/audit-screenshots/post-fix/p0-1-pause-race-test.png`.
  Result: fully clean, single card, autoplay progress bar frozen (paused),
  no clipping. This directly reproduces the earlier audit's stated test
  conditions and does **not** reproduce the anomaly.
- A full scripted pass through all ~18 cards via repeated real
  `ArrowRight` key presses (not clicks, not held pointers) with a 650ms
  settle wait between each press produced clean single-card renders at
  every stop checked.

**Conclusion:** this was an artifact of screenshotting mid-transition in
the earlier automated session, not a `StoryDeck` bug. The `next`/`prev`
`useCallback([goTo, index])` pattern flagged as a "correctness smell" in
the original audit is still present in `src/components/StoryDeck.tsx`
(lines 60-61) and still re-subscribes the `keydown` listener on every
index change (lines 96-103) — this is still worth cleaning up on
hygiene grounds, but no evidence it causes any observable bug. No
regression. No code was changed for this item, consistent with the
claim.

## 2. P0-2 — `BigNumber` clipping

**Claim:** `BigNumber` now steps font size down by formatted-string
length (4xl/5xl/6xl/7xl) instead of one fixed `text-7xl`.

**Independently re-verified: fixed.**

- Code (`src/pages/WrappedView.tsx` lines 2601-2629): `sizeClass` steps
  through `text-4xl` (>12 chars) → `text-5xl` (>9) → `text-6xl` (>6) →
  `text-7xl` (otherwise), plus `break-words` on the `<p>`.
- Live-rendered the npm-download dependency card
  (`@eslint/js`, `6,155,170,356` downloads — the exact number the
  original audit found clipped) at desktop 1280px
  (`docs/audit-screenshots/post-fix/07-dependency-desktop.png`) and at
  390px mobile width (`docs/audit-screenshots/post-fix/07-dependency-mobile.png`).
  Both render the full 13-character number at a reduced, fully legible
  size with no clipping, no overflow past the card edge, no wrapping
  artifacts.

## 3. P0-3 — Share-card PNG redesign

**Claim:** rewritten to add a giant faint focal glyph, a real
proportional shipped/ongoing/abandoned bar, one cumulative top-down flow
instead of two independently-anchored blocks, and a bigger wordmark +
explicit CTA line; no URL/QR added since no deployed domain exists.

**Independently re-verified: substantially improved, but the emptiness
problem is reduced, not eliminated.**

- Downloaded the real PNG via the actual "Download the evidence" button
  (not simulated) on the real dataset:
  `docs/audit-screenshots/post-fix/share-card-export.png`, confirmed
  1080×1920 via direct pixel-dimension check.
- Confirmed present, matching the claim: a large faint checkmark glyph
  behind the content; a real three-segment proportional bar (not three
  bare numbers) for shipped/ongoing/abandoned; the loud crimson/flame
  gradient (previously this exact crimson treatment was only used in the
  live final card, and the PNG used a calmer dark gradient); a bigger
  "CLAUDEWRAP" wordmark plus the explicit CTA line "Paste your GitHub.
  Get roasted too." above the thin rule.
- **Still measurable:** eyeballing the exported PNG, there is still a
  clear empty-canvas gap — roughly from y≈1250 (bottom of the
  shipped/ongoing/abandoned stat row) to y≈1770 (top of the footer rule),
  call it ~520px of 1920px (~27%). That's down from the originally
  measured ~40%, a real improvement, but it has not been eliminated —
  the brief's "~15% idle, Spotify-style" bar is still not met.
- **Still true, as disclosed:** no URL, QR code, or handle anywhere on
  the image. The stated reason (no deployed public site exists yet) is a
  real product-stage constraint, not an oversight, so this is correctly
  logged as "not actually fixable yet" rather than "still broken" — but
  it means the single biggest cited weakness in the original audit
  (§3C/§12: "no way back to the product from a shared image") is
  **still fully open**. The CTA text ("Paste your GitHub...") assumes the
  viewer already knows how to find and run this project; it is not a
  substitute for a link.

## 4. P0-4 — Recurring GSAP `NodeList` console warning

**Claim:** all ~14 `querySelectorAll`-based GSAP call sites in
`WrappedView.tsx` now have a `.length === 0` guard, including a
restructured mixed case in `ArchetypeBadge`.

**Independently re-verified: fixed.**

- Read all 14 call sites (lines 1434, 1486, 1631, 1820, 1890, 2000, 2064,
  2134, 2200, 2283, 2337, 2400, 2480, 2570). Every `querySelectorAll`
  result is checked for `.length === 0` (or, for the ray/SVG site at
  1890, iterated safely via `.forEach`) before being handed to GSAP. The
  `ArchetypeBadge` site (2480) correctly guards only the NodeList-based
  row tween (`hasRows`) while still unconditionally animating the two
  direct refs (`badgeRef`, `titleRef`) — matches the claim exactly.
- Live-verified with a fresh page load plus a scripted pass of 20
  consecutive real `ArrowRight` presses (one per card, 700ms settle each)
  with a `page.on('console', ...)` listener attached from before
  navigation: **zero** warning- or error-level console messages across
  the entire run. (A separate, stale browser-context console history from
  before this session's reload did show old GSAP warnings and several
  Vite-HMR `ReferenceError`s from mid-edit hot-reloads — confirmed those
  predate this session's navigation and do not reproduce on a clean load,
  by re-querying console messages scoped to "since last navigation" only,
  which returned 0/0.)

**All four P0 items: independently confirmed fixed, except P0-3's "link
back to the product" sub-issue, which remains open by necessity (no
domain exists yet) rather than by regression.**

---

## 5. Incidental copy/UX changes (not on the original P0 list)

All verified by reading the current code and/or a live screenshot:

- **"Vibe coded" joke** (`WrappedView.tsx` ~line 442): now explicitly
  branches on `codingVsNonCodingShare` and the comment states the intent
  ("measures activity split, not authorship"). Live card confirms: "93%
  of this was actual code, not chit-chat. You don't vibe code, you grind
  code — congrats, that's somehow sadder." No longer implies an
  authorship claim the data can't back. **Genuine improvement**, not just
  reworded — the original line, per the prior audit, didn't exist in this
  form; this phrasing is honest about what the stat is.
- **Crime-scene bridging line** (`WrappedView.tsx` lines 936-939, visible
  live in `docs/audit-screenshots/post-fix/13-crime-scene-slop.png`):
  "This is about surviving lines, not finished projects — that verdict's
  next, and it's a different kind of bad." This directly addresses the
  original P1-2 concern (two project-judgment cards reading as
  contradictory/redundant) without merging or cutting either card —
  **a real, low-cost improvement**, and it incidentally resolves part of
  P1-2 from the backlog (see §6).
- **"Two hard problems" meme removed:** confirmed absent from the current
  file (`grep` for "hard problems" returns nothing); the archetype-reveal
  card's closing line now reads "The algorithm didn't pick '{label}.'
  Your commits did, months ago, before you had a say in it." — genuinely
  archetype-specific and in the product's voice, not a recycled meme.
- **"1 forks" → "1 fork":** confirmed in code (line 625,
  `fork{rs.forks === 1 ? "" : "s"}`) and live
  (`docs/audit-screenshots/post-fix/09-github-stars.png` shows "1 fork").
  Small, correct, real.
- **GitHub heatmap sqrt compression:** confirmed in code (line 2365,
  `Math.sqrt(count / max)`). Could not visually confirm a dramatic
  before/after difference on the real dataset's heatmap
  (`docs/audit-screenshots/post-fix/12-github-heatmap.png`) because this
  particular user's month-by-month contribution counts don't have one
  wildly dominant month in the live card's frame — the fix is real and
  correctly implemented, but this specific dataset doesn't stress-test it
  visually. Not a regression either way.
- **Final share-card crimson/flame background + dare + tag line:**
  confirmed live (`docs/audit-screenshots/post-fix/20-final-dare-inapp-mobile.png`
  and the exported PNG) — both now show "Beat 17,239,693 lines. Or stay
  quiet." and "Tag the friend with worse numbers." This is a concrete
  improvement over a vaguer "Your move" per the original audit; it gives
  the share moment an actual number to beat.

No regressions were found in any of the cards re-screenshotted this pass
(coding profile, external context, dependency trivia, top projects,
GitHub stars, GitHub heatmap, verdict, roast terminal, archetype reveal,
final share card).

---

## 6. P1/P2 backlog items touched incidentally

- **P1-2** ("merge or re-sequence project-judgment cards"): not merged or
  resequenced, but the new bridging line on the crime-scene/slop card
  substantially reduces the "these two cards contradict each other" risk
  the item was concerned about, without the restructuring cost. Backlog
  item should be downgraded from "redundant-feeling" to "sequencing could
  still be tightened, but no longer reads as contradictory."
- **P1-1** ("de-duplicate the repeated two-segment share-bar device"):
  untouched — top-language, GitHub-stars, and top-projects cards all
  still use the same `ShareBar` two-segment device
  (`docs/audit-screenshots/post-fix/09-github-stars.png` is one of the
  three). Still open, not in scope of this pass.
- **P1-3** ("fold '1 of N possible names' into the archetype card"): not
  done — code for the standalone bonus card
  (`WrappedView.tsx` lines 1038-1086) is unchanged and still a separate
  slide when `arch.totalPossibleNames` is populated. Not observable live
  this pass since the real dataset's archetype doesn't set
  `totalPossibleNames` (confirmed via `grep` on `public/my-wrapped.json`
  — zero matches), so this card doesn't currently render at all for the
  real user; confirmed by code only.
- **P2-2** ("vary visual treatment / resequence the activity clock
  earlier"): not done — same position in the deck as before.
- No other P1/P2 items showed incidental movement.

---

## 7. Updated scores

| Category | Prior score | New score | Delta note |
|---|---:|---:|---|
| Overall product quality | 6 | 7 | Two confirmed bug fixes (BigNumber clipping, GSAP warning) plus a real (if partial) share-card improvement and no regressions found. The navigation anomaly — the single biggest open question last time — is now resolved as a non-issue. |
| Viral potential | 5 | 6 | The final card's dare now has a concrete, named number to beat and an explicit tag-a-friend line, which strengthens the hook; the share PNG still has no way back to the product, so this isn't a full point higher. |
| Shareability | 5 | 6 | The exported PNG is denser and better-branded than before (real bar chart, bigger wordmark, CTA), but still has a visible empty-canvas gap (~27%, down from ~40%) and no link/QR — the core weakness from last time is reduced, not solved. |
| Visual design | 5 | 6 | BigNumber clipping (a confirmed, reproducible bug last time) is fixed at both desktop and 390px mobile; share-card layout is denser. Repeated two-segment bar device (P1-1) is still unaddressed, so this isn't higher. |
| Content quality | 7 | 8 | The vibe-coding joke now matches what its stat actually measures instead of implying an unsupported authorship claim, the crime-scene bridging line resolves a real two-cards-contradict-each-other risk, and a stale meme line was replaced with archetype-specific writing — three genuine, verifiable writing improvements, no filler reword found among them. |
| Storytelling | 6 | 6 | Unchanged — the P1-2/P1-3 structural concerns (back-to-back project-judgment cards, a redundant "1 of N" card) are still structurally present; the new bridging line helps comprehension but doesn't change the deck's shape. |
| Personalization | 7 | 7 | Unchanged, not in scope of this pass — no changes touched the personalization mechanism itself. |
| User experience | 5 | 7 | The navigation anomaly, the single most serious open UX question in the prior audit, is independently confirmed to be a capture artifact and not reproducible under the exact test conditions the prior audit used (including the specific pause technique) — this was the main thing holding this score down. |
| Data accuracy | 8 | 8 | Unchanged, not in scope of this pass — no fabricated-stat or threshold-gating issue was found or re-examined differently this time. |
| Technical reliability | 5 | 7 | Both confirmed, reproducible technical bugs from last time (console warning on every transition, BigNumber overflow) are independently verified fixed with a live scripted pass; still zero automated tests. |
| Mobile experience | 6 | 7 | Directly tested the previously-broken dependency card at 390px — now clean; share-card export confirmed correct 1080×1920 dimensions. Full mobile pass still not exhaustive (same caveat as before, smaller in scope now). |
| Differentiation | 7 | 7 | Unchanged, not in scope of this pass. |

**Overall: net real improvement.** All four P0 items were independently
re-tested rather than taken on faith; three (navigation anomaly as
non-issue, BigNumber clipping, GSAP warning) are cleanly and completely
resolved, confirmed via live browser testing with real interaction
patterns and a scripted console-message capture. The fourth (share-card
redesign) is a genuine, measurable improvement — not just a reskin — but
does not fully close the original complaint, because the missing
"way back to the product" link is a product-stage limitation (no
deployed site) rather than something this session's edits could fix. No
regressions were found in any re-tested card or flow.

---

## 8. Most important remaining issue

**The share-card PNG still has no way back to the product.** This was
the original audit's single most-cited weakness ("biggest missed
opportunity," §12 of the first report) and it remains the biggest open
item today. The visual redesign (bigger wordmark, CTA text, proportional
bar, less empty space) is real progress, but a viewer who sees this image
shared to a feed or a DM still has no clickable or scannable path back to
the product — only a text line asking them to already know what
"ClaudeWrap" is and go find it themselves. This is explicitly blocked on
a real product-stage gap (no deployed public URL exists yet), not on
remaining engineering effort in `shareCard.ts` — so the actual next step
isn't more canvas-layout work, it's standing up a minimal public landing
page/URL (or at minimum a QR-encodable short link) to put in that spot.
