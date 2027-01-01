# TriviTop Web Version — Phase 1 (no ads) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the existing Expo app as a browser game at `https://trivitop.com/play`. Players can start as guests, are nudged to sign in with Google, and on iPhone get a guide for adding the game to the home screen. No ads and no purchases on web in this phase.

**Architecture:** The client is exported with `expo export -p web` as a single-page app with base URL `/play`. The output is committed to `server/public/play` and served by a new Express router. Web-only behaviour lives in `*.web.ts(x)` files or behind `Platform.OS === 'web'`, so the Android build is unchanged.

**Tech Stack:** Expo SDK 58, expo-router, react-native-web, Express, Jest (server: `jest --runInBand` against Docker Postgres; client: `jest-expo`), Google Identity Services (GIS).

**Spec:** `docs/superpowers/specs/2026-12-27-web-version-design.md` (phase 1 = sections 5.1 without ads, 5.3, 5.4, 5.5). The phase 3 `web-grant` endpoint is out of scope.

## Global Constraints

- Base path `/play`. Canonical host `trivitop.com`. `trivitop.onrender.com` must keep working for Android: API, invite links, legal pages and assetlinks.
- No change in Android behaviour. Every new branch is `*.web.ts(x)` or `Platform.OS === 'web'`. Run `npm run typecheck` and `npm test` in `client/` after every client task.
- All player-facing text is Hebrew and goes in `client/src/strings/he.ts`.
- Background colour `#0a1638`. On desktop, content max width is 700px, centred, and the gradient fills the whole window.
- The sign-in nudge shows at most once per 24 hours and never to linked players (`user.linked`).
- The home-screen guide shows only on iPhone/iPad Safari, only when the page is not standalone, and at most once per 3 days after it is dismissed.
- No ad buttons and no purchasable items on web.
- Commit the build output (`server/public/play/**`). Render's build command stays `npm ci`.
- Server tests: never run two jest processes at once. The hint tests in helpers.test.js are flaky; rerun them if they fail.

## Review Focus

1. **iPhone opening an invite link.** `/invite/CODE` currently redirects to `intent://`, which Safari cannot open. Non-Android user agents must get the no-app page, with a "שחק בדפדפן" button. Test: Task 2.
2. **Deep link or refresh** at `/play/duel/room?code=X` must return `index.html`. A missing hashed asset, for example `/play/_expo/static/js/web/gone-abc.js`, must return 404 and not `index.html`, otherwise the browser tries to run HTML as a script. Test: Task 1.
3. **A stale `index.html` after a deploy** must not reference deleted bundles. Serve `index.html` with `Cache-Control: no-cache` and hashed assets with a long immutable cache. Test: Task 1.
4. **A web player without enough diamonds** for a revive, helper or spin must not hit a dead end (an "ad or store" choice where both do nothing). On web the paywall offers only "close". Test: Task 5.
5. **Opening `/play` on `trivitop.onrender.com`.** Google sign-in is authorised only for `trivitop.com`, and guest tokens in `localStorage` are per origin. Redirect `/play*` on any other host to `https://trivitop.com/play…`, keeping path and query. Localhost and the test host are exempt. Test: Task 1.

---

### Task 1: Serve `/play` from Express

**Files:**
- Create: `server/src/routes/play.js`
- Modify: `server/src/app.js` (mount before `site`)
- Test: `server/tests/play.test.js`

**Interfaces:**
- Produces: `createPlayRouter({ dir: string, canonicalHost?: string }) => express.Router`. The default export in app.js uses `dir = server/public/play` and `canonicalHost = process.env.PLAY_HOST || 'trivitop.com'`.
- Mounted as `app.use('/play', createPlayRouter(...))`.

- [ ] **Step 1: Write failing tests** in `server/tests/play.test.js`. Build a temp dir with `index.html` (`<html>PLAY</html>`), `manifest.json` and `_expo/static/js/web/entry-abc123.js`. Mount the router on a bare express app.
  - `GET /play/` → 200, body contains `PLAY`, `Cache-Control` contains `no-cache`.
  - `GET /play/duel/room?code=ABC234` → 200 and `PLAY` (SPA fallback).
  - `GET /play/_expo/static/js/web/entry-abc123.js` → 200, `Cache-Control` contains `max-age=31536000` and `immutable`.
  - `GET /play/_expo/static/js/web/gone-abc.js` → 404.
  - `GET /play/manifest.json` → 200, `no-cache`.
  - With `canonicalHost: 'trivitop.com'` and header `Host: trivitop.onrender.com`: `GET /play/path?x=1` → 301 to `https://trivitop.com/play/path?x=1`. With `Host: trivitop.com` → 200. With `Host: localhost:3000` → 200.
  - When `dir` does not exist: `GET /play/` → 404 and no crash. Tests run without a build.
- [ ] **Step 2: Run** `cd server && npx jest tests/play.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `createPlayRouter`.**
  - Host check first. Redirect when the host (without the port) is not `canonicalHost`, not `localhost` and not `127.0.0.1`.
  - Then `express.static(dir, { index: false, fallthrough: true })`, with headers set by path: under `_expo/static/` gets `public, max-age=31536000, immutable`, everything else gets `no-cache`.
  - Then a fallback: requests whose path has a file extension → 404. Otherwise `sendFile(index.html)` with `no-cache`, or 404 if it is missing.
  - Log one line per `index.html` hit: `console.log('play_visit', kind)`, where `kind` is `mobile`, `tablet` or `desktop` from a simple user-agent regex. This is the spec's device measurement. Nothing goes to the DB.
- [ ] **Step 4: Run** the test file, then the full `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): serve the browser build at /play`.

### Task 2: "שחק בדפדפן" on the landing and invite pages

**Files:**
- Modify: `server/src/routes/site.js` (next to `playButton`), `server/src/routes/invite.js`
- Test: `server/tests/site.test.js`, `server/tests/coins-sources.test.js` (invite tests live there)

**Interfaces:**
- Consumes: nothing new. Links are absolute `https://trivitop.com/play` and `https://trivitop.com/play/invite/CODE`, so they work from either host.

- [ ] **Step 1: Write failing tests.**
  - Landing `GET /` contains `href="https://trivitop.com/play"` and the text `שחק בדפדפן`, and still contains the Google Play link.
  - Invite `GET /invite/ABC234?noapp=1` contains `https://trivitop.com/play/invite/ABC234` and `שחק בדפדפן`, and still contains `הורד מ-Google Play`.
  - Invite with an iPhone user agent (`Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) …Safari`) and no `noapp` → no `intent://` in the body, and the browser button is present.
  - Invite with an Android Chrome user agent and no `noapp` → still contains `intent://invite/ABC234` (unchanged).
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
  - In invite.js: `noApp = req.query.noapp === '1' || !/Android/i.test(req.get('user-agent') || '')`. Add a second button `<a class="btn alt" …>שחק בדפדפן</a>`, styled as an outline variant.
  - Landing: add the same button next to both Play buttons. The text for iPhone users is `משחקים באייפון? שחקו ישר בדפדפן`.
- [ ] **Step 4: Run** the two test files, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): play-in-browser buttons on landing and invite pages`.

### Task 3: Client web build at `/play` (config, API origin, PWA, layout, build script)

**Files:**
- Modify: `client/app.json` (`web.output` → `"single"`, `experiments.baseUrl` → `"/play"`, `web.name`/`shortName`/`themeColor`/`backgroundColor` `#0a1638`)
- Modify: `client/src/api/http.ts`
- Modify: `client/src/app/_layout.tsx` (desktop column)
- Create: `client/public/manifest.json`, `client/public/apple-touch-icon.png` (180×180, from `assets/images/icon.png`), and an HTML template that the single export uses (`client/public/index.html` or `src/app/+html.tsx`, whichever SDK 58 honours for `output: single`; verify in Step 6)
- Create: `client/scripts/build-web.js`, plus `"build:web": "node scripts/build-web.js"` in `client/package.json`
- Test: `client/src/api/__tests__/http.test.ts`

**Interfaces:**
- Produces: `resolveApiUrl(env: string | undefined, os: string, origin: string | undefined): string` exported from `http.ts`. `API_URL = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, Platform.OS, globalThis.location?.origin)`. The socket already uses `API_URL`.
- Produces: `server/public/play/` with `index.html`, `manifest.json`, `apple-touch-icon.png`, `_expo/static/**`.

- [ ] **Step 1: Write failing tests** for `resolveApiUrl`:
  - `('https://x.test', 'android', undefined)` → `'https://x.test'`
  - `(undefined, 'android', undefined)` → `'https://trivitop.onrender.com'`
  - `(undefined, 'web', 'https://trivitop.com')` → `'https://trivitop.com'`
  - `('https://trivitop.onrender.com', 'web', 'https://trivitop.com')` → `'https://trivitop.com'`. On web, a real origin beats the env var, because the build env carries the Android URL.
  - `('http://localhost:3000', 'web', 'http://localhost:8081')` → `'http://localhost:3000'`. On a localhost origin, the env var wins for the dev server.
  - Strips a trailing slash.
- [ ] **Step 2: Run** `cd client && npx jest src/api/__tests__/http.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `resolveApiUrl` and wire `API_URL` to it.
- [ ] **Step 4: Desktop layout in `_layout.tsx`.** On web only, wrap `<Stack>` and the hosts in a `View` with `width: '100%'`, `maxWidth: 700`, `alignSelf: 'center'`, `flex: 1`. The `LinearGradient` stays full-window. Also on web: `document.body.style.backgroundColor = '#0a1638'`.
- [ ] **Step 5: PWA head and manifest.**
  - The manifest: `name` `טריוויטופ`, `short_name` `טריוויטופ`, `start_url` `/play/`, `scope` `/play/`, `display` `standalone`, `background_color` and `theme_color` `#0a1638`, `dir` `rtl`, `lang` `he`, icons 192 and 512 (reuse `server/public/site/icon-192.png` and add a 512).
  - The HTML head: `<html lang="he" dir="rtl">`, `<link rel="manifest" href="/play/manifest.json">`, `<link rel="apple-touch-icon" href="/play/apple-touch-icon.png">`, `<meta name="apple-mobile-web-app-capable" content="yes">`, `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`, `<meta name="theme-color" content="#0a1638">`, viewport with `viewport-fit=cover`, `<title>טריוויטופ – טריוויה בדפדפן</title>`.
- [ ] **Step 6: Build script.** `scripts/build-web.js` runs `npx expo export -p web --output-dir dist-web --clear`, then deletes `../server/public/play` and copies `dist-web` there. Add `dist-web/` to `client/.gitignore`. Run `npm run build:web`. Expected: `server/public/play/index.html` exists, and `grep -c '/play/_expo/static' server/public/play/index.html` ≥ 1, `grep -c 'rel="manifest"'` ≥ 1, `grep -c 'apple-mobile-web-app-capable'` ≥ 1.
- [ ] **Step 7: Smoke test.**
  - Start the server locally (`cd server && npm start` against the Docker DB) and open `http://localhost:3000/play/` with Playwright at 390×844 and at 1440×900.
  - Expected: the home screen renders in RTL, a guest is created (a network call to `/api/auth/guest` with 201), and at 1440 the content is ≤700px wide on a full-window gradient.
  - If the export fails on a native-only import, the fix belongs to Task 5. Note it and continue only after Task 5.
- [ ] **Step 8: Run** `npm run typecheck && npm test` in `client/`. Expected: PASS.
- [ ] **Step 9: Commit** `feat(web): web export at /play with PWA head and desktop column`. Commit `server/public/play` in the same commit.

### Task 4: Google sign-in on web

**Files:**
- Modify: `client/src/auth/google.web.ts`
- Test: `client/src/auth/__tests__/google.web.test.ts`

**Interfaces:**
- Produces: the same exports as `google.ts`: `getGoogleIdToken(): Promise<string | null>` and `signOutGoogle(): Promise<void>`. `signOutGoogle` is currently missing from the web file, and `profile.tsx` imports it.
- Consumes: `process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, the same client ID the server verifies against. No server change.

- [ ] **Step 1: Write failing tests.** Import with `require('../google.web')` and mock `document` and `window.google.accounts.id`.
  - The GIS script `https://accounts.google.com/gsi/client` is injected once, even across two calls.
  - `getGoogleIdToken()` resolves with `'tok'` when the `initialize` callback fires with `{ credential: 'tok' }`.
  - It resolves `null` when the overlay's close button is clicked.
  - `signOutGoogle()` calls `google.accounts.id.disableAutoSelect()` and never throws when `google` is missing.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
  - Load the script (a promise cached in a module variable).
  - `google.accounts.id.initialize({ client_id, callback, ux_mode: 'popup', auto_select: false })`.
  - Append a full-screen overlay `div` (dark backdrop, centred card, `dir="rtl"`, title `strings.googleSignInWeb`, a close button `✕`) to `document.body`, and `renderButton` into it with `{ theme: 'filled_blue', size: 'large', text: 'signin_with', locale: 'he' }`.
  - Remove the overlay on either outcome.
- [ ] **Step 4: Run** the client test suite and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): Google sign-in through Google Identity Services`.

### Task 5: Web behaviour for ads, store, paywall, share and audio

**Files:**
- Modify: `client/src/ads/ads.ts` and `ads.web.ts` (add `export const adsAvailable: boolean`, `true` and `false`)
- Modify: `client/src/store/iap.ts` and `iap.web.ts` (add `export const storeAvailable: boolean`, `true` and `false`)
- Modify: `client/src/economy/usePaywall.tsx`, `client/src/app/quiz/[sessionId].tsx`, `client/src/app/wheel.tsx`, `client/src/components/CoinsPanel.tsx`, `client/src/app/store.tsx`, `client/src/quiz/startQuiz.ts` callers (hide every "watch an ad" button when `!adsAvailable`)
- Modify: `client/src/share.ts`, `client/src/sound/sound.ts`, `client/src/app/_layout.tsx` (Sentry on web)
- Create: `client/src/economy/paywallOptions.ts`
- Test: `client/src/economy/__tests__/paywallOptions.test.ts`, `client/src/__tests__/share.test.ts`

**Interfaces:**
- Produces: `paywallOptions(adsAvailable: boolean, storeAvailable: boolean): Array<'ad' | 'store'>`. The paywall modal renders one button per option plus "close". With `[]`, it shows `strings.notEnoughDiamondsWeb` (`אין מספיק יהלומים. אפשר להרוויח עוד במשחקים, בגלגל ובאתגר היומי.`) and only "סגור".
- Produces: `shareText(text: string, url: string, nav?: { share?: Function; clipboard?: { writeText: Function } }): Promise<'shared' | 'copied' | 'failed'>` in `share.ts`, used on web. The URL on web is `https://trivitop.com/play`.

- [ ] **Step 1: Write failing tests.**
  - `paywallOptions(true, true)` → `['ad', 'store']`; `(false, false)` → `[]`; `(false, true)` → `['store']`.
  - `shareText` with `nav.share` resolves `'shared'` and passes `{ text, url }`. Without `share` but with `clipboard`, it resolves `'copied'` with `text + '\n' + url`. With neither, `'failed'`. When `share` rejects with an `AbortError`, it resolves `'failed'` and does not fall back to the clipboard.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
  - Add `paywallOptions` and use it in `usePaywall`.
  - Add `shareText`. `shareView` on web calls it and shows `strings.linkCopied` on `'copied'`.
  - Every place that renders a rewarded-ad button checks `adsAvailable`: revive, wheel, coins panel, store "free diamonds", free game.
  - `store.tsx` on web hides the product list and shows `strings.storeWebOnly` (`רכישות זמינות באפליקציה לאנדרואיד`) with the Google Play link.
  - `sound.ts` on web starts music on the first `pointerdown`, not at load.
  - `FeedbackModal.tsx` on web sends the device as `web <browser>` (from `navigator.userAgent`: Safari, Chrome, Firefox or Edge) instead of the empty `Device.*` fields.
  - Sentry: if the web export or runtime errors on `@sentry/react-native`, set `enabled: false` when `Platform.OS === 'web'`. Otherwise leave it.
- [ ] **Step 4: Verify the Android path is untouched:** `npm test` (existing ads, iap and paywall tests) and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Rebuild** with `npm run build:web`. In Playwright at 390×844, open the wheel, the store and a quiz until the revive offer appears: no ad buttons, and the store shows the Android message.
- [ ] **Step 6: Commit** `feat(web): no ad or purchase paths on web; web share and audio`, together with the rebuilt `server/public/play`.

### Task 6: Sign-in nudge and iPhone home-screen guide

**Files:**
- Create: `client/src/web/nudges.ts` (pure rules plus `localStorage` keys)
- Create: `client/src/components/SignInNudge.tsx`, `client/src/components/HomeScreenGuide.tsx`, `client/assets/images/a2hs-share.png` (the iOS share icon)
- Modify: `client/src/app/result.tsx` (sign-in trigger), `client/src/components/RewardBurst.tsx` (trigger when diamonds are granted), `client/src/app/leaderboard.tsx` (trigger when the player has a rank), `client/src/app/_layout.tsx` (mount both on web only), `client/src/strings/he.ts`
- Test: `client/src/web/__tests__/nudges.test.ts`

**Interfaces:**
- Produces:
  - `shouldNudgeSignIn(p: { linked: boolean; lastShownAt: number | null; now: number }): boolean`. False if linked, otherwise true if never shown or 24h or more have passed.
  - `isIosSafari(ua: string): boolean`. True for iPhone/iPad/iPod, including iPadOS reporting as `Macintosh` with touch (pass `maxTouchPoints`), and false for `CriOS`, `FxiOS` or `EdgiOS`. Signature: `isIosSafari(ua: string, maxTouchPoints?: number)`.
  - `shouldShowHomeGuide(p: { iosSafari: boolean; standalone: boolean; dismissedAt: number | null; now: number }): boolean`. 3-day cooldown.
  - `requestSignInNudge(trigger: 'result' | 'diamonds' | 'rank'): void`, a module-level event that `SignInNudge` subscribes to. It is a no-op on native.
- Copy, from the spec:
  - Nudge title `שמור את ההתקדמות שלך`.
  - Nudge body `בלי התחברות, הדפדפן באייפון עלול למחוק את ההתקדמות שלך אחרי שבוע שלא נכנסת.`
  - Nudge buttons `התחבר עם Google` (runs the same `linkGoogleAccount` flow as profile, including the conflict chooser) and `אחר כך`.
  - Guide title `הוסף את טריוויטופ למסך הבית`, with steps `1. לחץ על כפתור השיתוף`, `2. בחר "הוסף למסך הבית"`, `3. לחץ "הוסף"`, and the button `הבנתי`.

- [ ] **Step 1: Write failing tests** for the three pure functions. Cover:
  - linked → false; never shown → true; shown 23h ago → false; shown 25h ago → true.
  - iPhone Safari UA → true; iPhone CriOS → false; Android Chrome → false; Macintosh with `maxTouchPoints` 5 → true; Macintosh with 0 → false.
  - standalone → false; dismissed 2 days ago → false; dismissed 4 days ago → true.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** `nudges.ts`, then the two components. Use existing modal styles, matching `FeedbackModal` or the conflict modal in `profile.tsx`.
  - `standalone` = `navigator.standalone === true || matchMedia('(display-mode: standalone)').matches`.
  - The guide appears on app start, after fonts load, when `shouldShowHomeGuide` is true. It never appears in the same session as a sign-in nudge: the nudge wins.
  - Timestamps are stored in `localStorage` keys `trivitop.nudge.signin` and `trivitop.nudge.homeguide`.
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Rebuild** with `npm run build:web`. In Playwright with an iPhone user agent and viewport:
  - The guide shows once, `הבנתי` hides it, and it does not show again after a reload.
  - Finish one free game: the nudge shows on the result screen. `אחר כך`, then another game: no nudge.
- [ ] **Step 6: Commit** `feat(web): sign-in nudge and iPhone home-screen guide`, together with the rebuilt `server/public/play`.

### Task 7: Docs, full verification and hand-off

**Files:**
- Modify: `docs/superpowers/specs/2026-11-27-trivitop-design.md` (short section: web version at `/play`, pointing to the new spec)
- Modify: `client/README.md` or `server/README.md` (one paragraph: `npm run build:web` before committing web changes)

- [ ] **Step 1:** Full server suite `cd server && npm test` → all pass. Full client `cd client && npm test && npm run typecheck && npm run lint` → all pass.
- [ ] **Step 2:** `git status` shows `server/public/play` built from the current client commit. Rerun `npm run build:web` and confirm there is no diff.
- [ ] **Step 3:** Update the docs and commit `docs(web): note the browser build`.
- [ ] **Step 4: Stop and hand off to the user (no merge, no push without approval).** The user still has to:
  - Add `https://trivitop.com` to "Authorized JavaScript origins" of the Web OAuth client in Google Cloud.
  - Approve the merge and push. Render deploys; then check `https://trivitop.com/play/` on a real iPhone: guest play, Google sign-in, home-screen guide, and a duel invite opened from WhatsApp.
