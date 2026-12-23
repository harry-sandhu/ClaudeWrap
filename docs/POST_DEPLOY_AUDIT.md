# Post-Deploy Audit — devindespair.com is now live

Independent follow-up to `docs/POST_P1_REAUDIT.md`. That audit tested the
publish button against an undeployed domain (clipboard copy only, stubbed
`window.open`/`navigator.clipboard`). This pass tests the real, deployed
mechanism end-to-end: ClaudeWrap's dev server (`localhost:5173`) talking to
the live production site at `https://devindespair.com` and its API at
`https://api.devindespair.com`. Read-only throughout; `public/my-wrapped.json`
was only read, never modified.

Screenshots: `docs/audit-screenshots/post-deploy/`.

---

## 1. What changed and was verified

**The publish button no longer copies to clipboard — it opens a new tab with
the full wrap JSON in a URL hash fragment, confirmed live.** Clicked the real
"Publish it. Let them see." button (no stubbing) on the real dataset's final
card. It opened a genuine new tab at:

```
https://devindespair.com/wraps/new#data=%7B%22schemaVersion%22%3A%221.0.0%22...
```

Decoding the fragment showed the complete, unmodified wrap JSON — same
`totalConversations: 3217`, `shipped: 84`, `topLanguage: Java`, archetype
`"The Serial Shipper (Minecraft Division)"`, full `roastProfile`,
`commitAnalysis`, etc. as the source `my-wrapped.json`. Nothing fabricated,
nothing trimmed.

**`/wraps/new` round-trips the data correctly — confirmed on production.**
`docs/audit-screenshots/post-deploy/prod-01-wraps-new-prefilled.png` shows
the live page with the textarea pre-filled with the real JSON, the summary
card showing headline "17.2M lines, 85 ships, 46% Java." and archetype
"The Serial Shipper (Minecraft Division)" — both exact matches to the source
data — and a "log in & publish" button (correct, since not authenticated).
The URL bar had already dropped the `#data=...` fragment by the time the
page rendered (`window.history.replaceState` ran), confirmed via
`page.url()` showing the bare `/wraps/new` path.

**sessionStorage persistence across reload — confirmed directly (not
assumed).** Loaded `/wraps/new#data=...` with a test payload, then issued a
*fresh navigation* to the bare `/wraps/new` URL (simulating what a page
reload or an OAuth-redirect-and-back round trip looks like from the app's
perspective). The summary card and raw JSON were still there —
`docs/audit-screenshots/post-deploy/prod-02-reload-session-persistence.png`.
This is real evidence the `sessionStorage` handoff that the auto-publish
flow depends on actually works in production, not just in the source.

**GitHub OAuth redirect — confirmed correct, login itself not completed (no
real credentials available).** Clicking "log in & publish" while logged out
navigated to a genuine `github.com/login` page with:
```
return_to=/login/oauth/authorize?client_id=Ov23liXgNqaNMPTUZLi1
  &redirect_uri=https%3A%2F%2Fapi.devindespair.com%2Fapi%2Fauth%2Fgithub%2Fcallback
  &scope=read%3Auser&state=<64-char-hex>
```
Correct client ID present, correct callback origin (`api.devindespair.com`,
matching the real API), `read:user` scope (minimal, appropriate), and a
random per-attempt `state` param for CSRF protection. This is strong
evidence the redirect leg is wired correctly. **The auto-publish-after-login
`useEffect` itself (`apps/web/src/pages/WrapPublish.tsx` lines 109–115) was
NOT executed end-to-end** — no real GitHub credentials were available to
complete the OAuth flow. Read the code directly instead:

```tsx
useEffect(() => {
  if (me && me !== "loading" && summary && !autoPublishedRef.current) {
    autoPublishedRef.current = true;
    handlePublish();
  }
}, [me, summary]);
```

This depends on `me` (fetched via `getMe()` on mount) and `summary`
(derived from `raw`, restored from `sessionStorage` on mount) both
resolving after the redirect-back render. Given sessionStorage persistence
is confirmed working, and `getMe()` is a plain `fetch` with
`credentials:"include"` against a same-registrable-domain API that already
returns 200 for `/api/wraps` and 401 (not CORS-blocked) for `/api/auth/me`
when logged out, the mechanism *should* fire correctly — but this is
**STILL UNVERIFIED** and needs a real user with real GitHub credentials to
confirm. Flagging exactly as the brief requested, not claiming it works.

**Server-side `display_name`/`github_handle` enforcement — confirmed by
code, not just by claim.** `services/api/src/main.rs` lines 146–199:
`publish_wrap` calls `current_user(&state, &headers)` first and 401s if
there's no session; every `INSERT`/`UPDATE` binds `user.github_login` (from
the session row, `auth.rs` line 54) for both `display_name` and
`github_handle` — the request body's `PublishWrapBody` has no field that
can override either. One GitHub account maps to exactly one wrap row
(`SELECT id FROM wraps WHERE github_handle = ?` then upsert), which is also
a reasonable spam defense given the IP rate limit mentioned in the comment.
This matches the brief's claim exactly.

---

## 2. New issues found this pass

1. **Mobile nav bar overflows horizontally on devindespair.com, site-wide.**
   At 390px, `document.documentElement.scrollWidth` is 428px against a
   390px viewport on the home page, `/wraps`, and `/wraps/new` — all three
   checked directly via `page.evaluate`. Visually
   (`docs/audit-screenshots/post-deploy/mobile-01-home.png`) this clips the
   "donate" button and leaves a persistent horizontal scrollbar under the
   header. This is a real, newly-found, site-wide mobile bug, not present
   in ClaudeWrap itself (ClaudeWrap's own deck is clean at 390px, see
   `mobile-03-intro.png`, `mobile-04-final-card.png`).
2. **Raw error string leaks to the user on a missing wrap page.** Visiting
   `/wraps/<handle-that-does-not-exist>` renders, verbatim, in red:
   `Couldn't find that wrap. Error: failed to fetch wrap for
   @nonexistent-user-xyz: 404` — see
   `docs/audit-screenshots/post-deploy/prod-04-wrap-detail-404.png`. This is
   a raw `Error: ...` string from a caught exception shown directly in the
   UI, not a designed empty/not-found state. Minor but visible to anyone
   who mistypes a handle or shares a dead link.
3. **Duplicate `/api/auth/me` fetch on plain page load.** Console shows two
   back-to-back `401` errors for the same endpoint on a single, un-navigated
   page load of the home page and `/wraps/new`. Functionally harmless (both
   401, same result) but an avoidable double network round-trip, and it
   makes the console noisier than it needs to be for a page with otherwise
   zero other errors.
4. **No published wraps exist yet in production** — confirmed via
   `curl https://api.devindespair.com/api/wraps` returning `[]`, matching
   the UI's "Nobody's published one yet. Be first." This pass could not
   test a real `/wraps/<handle>` detail page with real content because none
   exists; only the 404 path (issue 2, above) was exercisable.

## 3. Previously-flagged issues, re-checked

- **Publish-status-text-overlaps-footer bug (POST_P1_REAUDIT §2, bullet
  3):** no longer applicable — the old clipboard-copy-plus-status-line UI is
  gone, replaced entirely by the new-tab-with-hash mechanism. Nothing to
  overlap any more. Confirmed by visual inspection of the final card at both
  widths after clicking publish (`desktop-03-final-card.png`,
  `mobile-04-final-card.png`): no stray status text, no overlap.
- **Share-card PNG "~27% empty canvas" (POST_FIX_REAUDIT, carried through
  two prior passes):** re-tested by actually clicking "Download the
  evidence" (not stubbed) and reading the resulting PNG. The exported image
  is now well-composed with no large empty region — headline, archetype,
  and the shipped/ongoing/abandoned verdict bar all render inside the
  visible frame. Genuinely improved.
- **CORS between devindespair.com and api.devindespair.com:** confirmed
  working, not just "page loads." `curl -i -H "Origin: https://devindespair.com"
  https://api.devindespair.com/api/wraps` returns
  `access-control-allow-origin: https://devindespair.com` (exact origin, not
  `*`) plus `access-control-allow-credentials: true`, and the browser
  network log shows real `200`/`401`/`404` responses from the cross-origin
  API on every page tested, not blocked requests.

---

## 4. Scores

| Category | Previous (POST_P1_REAUDIT) | New | Delta | Justification |
|---|---:|---:|---:|---|
| Overall | 7 | 7 | 0 | Real progress (publish flow now has a live, working destination; share-card PNG issue resolved) offset by a newly-found site-wide mobile overflow bug on devindespair.com and the still-unverified auto-publish-after-login path. |
| Viral potential | 6 | 7 | +1 | The publish flow is no longer blocked by a dead domain — it's a real, live distribution channel today, confirmed round-tripping real data end-to-end. Capped at +1, not higher, because zero wraps exist in production yet and the single most important step (auto-publish after login) is unverified. |
| Shareability | 6 | 7 | +1 | The exported PNG's empty-canvas problem is resolved (confirmed via a real, unstubbed download); the publish destination is live. |
| Visual design | 6 | 6 | 0 | No new ClaudeWrap visual regressions; devindespair.com's new mobile nav overflow is a real but separate-surface issue that's a visual bug on a different product, scored under devindespair below, not blended in here. |
| Content quality | 8 | 8 | 0 | No copy changes reviewed this pass. |
| Storytelling | 6 | 6 | 0 | Out of scope this pass. |
| Personalization | 7 | 7 | 0 | Out of scope this pass. |
| UX | 7 | 7 | 0 | ClaudeWrap's own deck remains clean at both widths; the publish button's own UX is good (clear tab-open, no dead end) but the thing it hands off to (devindespair/wraps/new) has its own rough edges (mobile nav overflow, raw error text) that a user following the flow will actually see. |
| Data accuracy | 8 | 8 | 0 | Confirmed again: the hash-fragment payload is the complete, real, unmodified wrap JSON — verified by decoding the actual URL the live button produced, not by reading source alone. |
| Technical reliability | 7 | 8 | +1 | Console is clean on ClaudeWrap across a full scripted walk at both widths; CORS and cross-origin API calls confirmed actually succeeding (not just "page renders"); server-side `display_name` enforcement confirmed directly in the Rust source. Still capped below 9 because of the duplicate `/api/auth/me` fetch and the unverified live-login path. |
| Mobile | 7 | 6 | -1 | ClaudeWrap's own deck is still clean at 390px (unchanged). But devindespair.com — the second half of the user's actual journey once they click "Publish" — has a real, newly-found, site-wide horizontal-overflow bug at 390px that clips its own nav bar. Scored down because mobile is evaluated end-to-end across both linked products now that the destination is live. |
| Differentiation | 7 | 7 | 0 | Out of scope this pass. |

**Overall: a genuine net improvement on the two biggest prior blockers
(share-card PNG quality, publish flow having a real destination), landing
as a few +1s in viral/shareability/reliability — but it surfaces a new
mobile bug on devindespair.com itself and leaves the single highest-stakes
new code path (auto-publish after a real GitHub login) unverified by
anyone with real credentials, which is exactly the caveat this audit was
asked to preserve rather than paper over.**

---

## 5. Single highest-priority next action

**Get one real person to click "Publish it. Let them see." all the way
through a real GitHub login and confirm the wrap actually appears at
`/wraps/<their-handle>` with no second click.** Everything adjacent to that
path checks out under direct testing (hash encoding/decoding, sessionStorage
survival across a reload, the OAuth redirect URL's shape, server-side
`display_name` enforcement) — but the one `useEffect` that ties `me` and
`summary` together and fires `handlePublish()` automatically has never
executed with a real session, and it's the one piece of this feature that a
synthetic test genuinely cannot stand in for.

Second priority: fix the site-wide mobile header overflow on
devindespair.com (390px scrollWidth 428px vs. viewport 390px, reproducible
on `/`, `/wraps`, and `/wraps/new`) — cheap to fix, visible on every mobile
visit, and newly introduced since this is the first audit pass where
devindespair.com's own responsive layout was actually testable.
