# Post-P1 Re-Audit

Independent follow-up to `docs/VIRALITY_AND_PRODUCT_AUDIT.md`,
`docs/CARD_BY_CARD_UX_AUDIT.md`, `docs/POST_AUDIT_ACTION_PLAN.md`, and
`docs/POST_FIX_REAUDIT.md`. This pass verifies the P1 backlog items and
reviews the new "Publish it. Let them see." button. Read-only: no source
files modified. `public/my-wrapped.json` confirmed untouched (`git status
--short public/my-wrapped.json` returns no output at the end of this
session, and the file was only ever read).

Screenshots: `docs/audit-screenshots/reaudit-2/` (desktop 1280px:
`desktop-01.png`–`desktop-25.png`; mobile 390px: `mobile-01.png`,
`mobile-05.png`, `mobile-09.png`, `mobile-14.png`, `mobile-17.png`,
`mobile-21.png`, `mobile-25.png`; publish-button evidence:
`publish-clicked.png`).

---

## 1. P1 action-plan items — verified individually

**P1-1, de-duplicate the two-segment share-bar device — confirmed fixed.**
`grep -n "<ShareBar" src/pages/WrappedView.tsx` now returns exactly one
hit (the shipped/ongoing/abandoned verdict card). The GitHub-stars card
(`desktop-09.png`) now uses a `RingStat` ("92% of every star across all 88
repos went to this one") instead of a repeated bar. Top-language card
(`desktop-05.png`) also uses `RingStat` + a plain ranked list, not
`ShareBar`. Genuinely resolved — went further than the action plan's
"vary at least one of the three."

**P1-2, merge or re-sequence project-judgment cards — not merged, but
the bridging line (already noted in POST_FIX_REAUDIT) is confirmed still
live and still doing its job.** `desktop-14.png` (crime-scene/slop card)
shows: "This is about surviving lines, not finished projects — that
verdict's next, and it's a different kind of bad." The two cards remain
separate but no longer read as contradictory. Same status as the prior
re-audit — no further movement since then.

**P1-3, fold "1 of N possible names" into the archetype card — confirmed
fixed in code; not independently visible on the real dataset, same as
last time.** `src/pages/WrappedView.tsx` lines 1022-1068: the standalone
bonus-card code is gone; the archetype card (`desktop-17.png`) now renders
`totalPossibleNames` as a footnote when present. Confirmed via
`python3 -c "... json.load(open('public/my-wrapped.json'))"` that this
year's real archetype object has no `totalPossibleNames` key, so the
footnote correctly doesn't render for this user — this is a data-coverage
gap in the fixture, not a code regression, exactly as the prior re-audit
documented.

**P1-4, populate more `externalContext` entries — process fix landed in
`SETUP_PROMPT.md`; the already-generated real data file still has only 1
entry (expected, not a regression).** `grep -n -i "2-3 real external" -A2
SETUP_PROMPT.md` line 197 confirms the investigation step was rewritten
to actively look for 2-3 honest comparisons. `public/my-wrapped.json`'s
`insights.externalContext` still has exactly 1 entry (the Java/Stack
Overflow stat) because this dataset predates the prompt change and wasn't
regenerated — this is a real limitation but not something this pass can
fault the code for.

**P1-5, surface the AI-session coverage caveat more than once — confirmed
fixed, and confirmed on both intended cards.** `src/pages/WrappedView.tsx`
lines 429-435 (topics card) and 1058-1065 (archetype card) both gate an
identical caveat on `coveragePercentOfYear < 100`. This year's real
dataset has `coveragePercentOfYear: 100`, so neither caveat renders live —
correct behavior, confirmed by reading the conditional, not by trusting
the docs.

**P1-6, automated tests — still not done.** `package.json` still has no
`test` script or test dependency (`grep -n '"test"' package.json` — no
match). Unchanged from both prior audits.

---

## 2. The new "Publish it. Let them see." button

Located in `ShareActions` (`src/pages/WrappedView.tsx` lines 2551-2614),
next to "Download the evidence" on the final card.

- **Behavior, verified directly (not by reading code alone):** clicked
  the real button with `window.open`/`navigator.clipboard` stubbed to
  avoid actually hitting the undeployed `devindespair.com` domain.
  Confirmed: `navigator.clipboard.writeText` is called with the complete
  `Wrapped` JSON (7,065 characters for the real dataset — the whole
  object, not a trimmed summary); `window.open` is called with
  `("https://devindespair.com/wraps/new", "_blank", "noopener,noreferrer")`;
  the on-screen status line updates to "Copied. Paste it into the tab
  that just opened." All three happen together, synchronously with the
  click — no errors thrown.
- **Labeling/copy:** good, in-voice. "Publish it. Let them see." (roast
  mode) reads as a dare consistent with the rest of the final card's
  tone; "Publish to devindespair" (non-roast mode) is plainer but
  accurate. The status line is clear about what just happened and what
  to do next.
- **Visual fit — one real issue found:** on the real dataset's final card
  at both 1280px and 390px, the status paragraph ("Copied. Paste it into
  the tab that just opened.") renders directly on top of the card's
  fixed-position footer terminal prompt (`$ claudewrap --year 2026 --as
  claude-code`) — see `docs/audit-screenshots/reaudit-2/publish-clicked.png`.
  The two text lines overlap and the status text is partly clipped by the
  card's bottom edge. This is a new, previously-unreviewed bug (the
  button itself is new), not a regression of anything scored before.
- **Privacy consideration, not a bug but worth flagging:** the button
  copies the *entire* wrap JSON — every stat, every roast line, every
  project name — to the clipboard with a single click and no
  confirmation step, then immediately opens an external site. For a
  roast-mode product whose whole premise is "real data, nothing
  fabricated," a brief "this will copy your full recap data" acknowledgment
  before the copy+redirect would be a cheap trust-building addition,
  especially once devindespair.com is a real, data-receiving endpoint.
- **devindespair.com failing to load:** expected and explicitly out of
  scope per this audit's brief — not counted against any score.

---

## 3. Console / GSAP warning re-check

Scoped console capture (messages since the last `page.goto`, not
`all: true`) across: initial load, a full 25-card `ArrowRight` walk at
1280px, and the stubbed publish-button test at 390px.

**Result: zero warning- or error-level console messages in every scoped
capture.** `all: true` captures *did* turn up dozens of stale GSAP
`NodeList` warnings and several Vite-HMR `ReferenceError`s (`CoverageTimeline
is not defined`, `ShareBar is not defined`, `LANG_COLORS is not defined`,
etc.) — these are carried-over history from earlier mid-edit hot-reload
sessions on this same long-lived dev-server tab, exactly the kind of stale
history the prior re-audit already flagged and ruled out by the same
method (scoped-vs-all comparison). They do not reproduce on a fresh
navigation. P0-4 remains fixed.

---

## 4. Full deck walkthrough — no new structural issues

Stepped through all ~25 slide positions (desktop 1280px) via repeated
`ArrowRight` presses with waits; a scripted stub test confirmed pressing
past the last card neither crashes nor wraps — it just stays on the final
share card (`desktop-21.png` through `desktop-25.png` are visually
identical, confirming a clean idle end-state). Checked at 390px for the
same positions: no clipping, numbers readable, share buttons fully
visible and tappable. No navigation/clipping anomaly reproduced at either
width (consistent with P0-1's "automation artifact, not a real bug"
finding standing).

No new content/pacing issues found beyond what POST_FIX_REAUDIT already
logged as open (P1-2 sequencing, P2-2 clock position unchanged).

---

## 5. Scores

| Category | Previous (POST_FIX_REAUDIT) | New | Delta | Justification |
|---|---:|---:|---:|---|
| Overall | 7 | 7 | 0 | Real, incremental progress (P1-1 fully landed, publish button works) offset by a new visible overlap bug on the one new feature and P1-6 still untouched — net flat. |
| Viral potential | 6 | 6 | 0 | Publish flow is a real new distribution mechanism in principle, but it points at a domain that doesn't resolve yet, so today it adds no actual viral reach — same ceiling as last time. |
| Shareability | 6 | 6 | 0 | No change to the exported PNG (still the ~27% empty-canvas, no-link state from last pass); the in-app publish button is additive but not yet functional end-to-end. |
| Visual design | 6 | 6 | 0 | ShareBar de-duplication (P1-1) is a genuine visual-variety win, but it's offset by the new publish-status-text/footer overlap bug found this pass — one real fix, one new regression-adjacent issue, net wash. |
| Content quality | 8 | 8 | 0 | No copy changes reviewed this pass beyond what was already scored; P1-2's bridging line and P1-3's footnote were already counted last time. |
| Storytelling | 6 | 6 | 0 | P1-2 (back-to-back project-judgment cards) still not merged or resequenced; P1-3's card was already folded in before this pass. No structural change this round. |
| Personalization | 7 | 7 | 0 | Out of scope this pass; no changes touched this mechanism. |
| UX | 7 | 7 | 0 | Full deck remains clean at both widths with no dead-ends; the new publish button works mechanically but has a visible layout bug on its own status message — roughly cancels out. |
| Data accuracy | 8 | 8 | 0 | Unchanged; the publish button copies the real, unmodified wrap JSON verbatim (verified: 7,065 real characters, not a stub), which is consistent with the product's accuracy claims. |
| Technical reliability | 7 | 7 | 0 | Console is still clean across a full scripted pass (P0-4 holds); P1-6 (zero automated tests) is still open, which is the main thing keeping this from moving up. |
| Mobile | 7 | 7 | 0 | Confirmed clean at 390px including the new publish button and its (overlapping) status text — the overlap is present at both widths, so mobile isn't worse than desktop, but isn't better either. |
| Differentiation | 7 | 7 | 0 | Out of scope; no changes reviewed here touch what differentiates this from a generic GitHub-stats page. |

**Overall: a genuinely completed P1 item (P1-1) and a new feature that
mechanically works (publish button: clipboard + new tab both verified to
fire correctly), but nothing here moved the net score — the de-duplication
win is offset by a new, easily-fixable overlap bug on the publish status
text, and the backlog's two lowest-effort/highest-trust items (P1-6
tests, and giving the publish flow a working destination) are still
untouched.**

---

## 6. New issues found this pass (not previously flagged)

1. **Publish-button status text overlaps the card's fixed footer prompt.**
   On the final card, after clicking "Publish it. Let them see.", the
   confirmation line ("Copied. Paste it into the tab that just opened.")
   renders directly over the `$ claudewrap --year 2026...` terminal
   prompt at the card's bottom edge, at both 1280px and 390px. See
   `docs/audit-screenshots/reaudit-2/publish-clicked.png`. Minor, but
   visible on the one card every user is guaranteed to reach.
2. **No confirmation before copying the full wrap JSON + opening an
   external site.** One click simultaneously (a) overwrites the user's
   clipboard with their entire personal recap data and (b) opens a
   third-party tab. Not a bug, but worth a one-line "copies your data"
   acknowledgment before devindespair.com goes live for real, since at
   that point this becomes an actual data-leaves-the-browser action
   rather than a local-only clipboard copy.

---

## 7. Verdict

This is a real, verified incremental improvement, not score inflation:
P1-1's de-duplication is confirmed with a code grep plus two live
screenshots, and the new publish button is confirmed to actually write
the clipboard and call `window.open` with the right arguments (not just
assumed from reading the source). But none of the 12 category scores
moved versus `POST_FIX_REAUDIT.md`, because every genuine gain this pass
found was matched by something still missing or newly broken: P1-1 landed
but P1-2/P1-6 didn't move, and the publish button works mechanically but
ships with its own small layout bug and (necessarily, for now) no live
destination. The single thing that would move the needle most from here
is standing up a minimal, real `devindespair.com/wraps/new` endpoint — once
that exists, the publish button becomes an actual distribution channel
instead of a clipboard-and-a-dead-link, which is the same "no way back to
the product" gap `POST_FIX_REAUDIT.md` already named as the biggest open
item, now with a second feature (publish) also blocked behind it in
addition to the share-card PNG.
