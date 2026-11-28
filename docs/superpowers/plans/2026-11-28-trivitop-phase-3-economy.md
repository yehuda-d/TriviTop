# TriviTop Phase 3 (Economy, Ads, Store, Google Sign-in) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the diamond economy to TriviTop:
- paid quiz helpers (hint, skip, reveal)
- daily bonus
- lucky wheel
- AdMob rewarded and interstitial ads
- Google Play store (diamond packs and "no ads")
- Google sign-in that links the guest profile

**Architecture:**
- The server stays authoritative. Every diamond, hint token, ad reward and purchase goes through server endpoints in one DB transaction.
- A rewarded ad is a server-side `ad_rewards` row:
  - It is created as `pending`.
  - It is granted by AdMob's SSV callback, or instantly for no-ads users, or by a dev-only trust switch.
  - It is consumed exactly once by the action it paid for.
- The client becomes an Expo development build, because AdMob, billing and Google sign-in are native modules. Expo Go no longer runs the app after Task 9.

**Tech Stack:**
- Server: existing Express 5 / pg / Jest, plus `google-auth-library` (ID-token verification and the Play Developer API JWT).
- Client: Expo SDK 58, plus `react-native-google-mobile-ads`, `@react-native-google-signin/google-signin`, and `expo-iap` (fall back to `react-native-iap` if `expo-iap` has no SDK 58 release; ledger the choice).

**Spec:** `docs/superpowers/specs/2026-11-27-trivitop-design.md` (Hebrew). Sections 5.9–5.13 and 10 are binding.

## Global Constraints

- All prices, limits and prize tables come from `getConfig()`; nothing is hard-coded in routes. New config keys and their defaults:
  - Helper prices: `hint_cost: 20`, `skip_cost: 30`, `reveal_cost: 50`
  - Helper limits per quiz: `hint_limit: 3`, `skip_limit: 1`, `reveal_limit: 1`
  - Daily bonus by streak day 1–7 (then it stays at 50): `daily_bonus: [10, 15, 20, 25, 30, 40, 50]`
  - Extra ad spins per day: `wheel_extra_spins: 3`
  - Wheel prizes: `wheel_prizes: [{type:'diamonds',amount:5,weight:30},{type:'diamonds',amount:10,weight:25},{type:'diamonds',amount:20,weight:15},{type:'hint',amount:1,weight:15},{type:'double_xp',minutes:60,weight:10},{type:'diamonds',amount:50,weight:4},{type:'diamonds',amount:100,weight:1}]`
  - Rewarded ads: `rewarded_diamonds: 15`, `rewarded_daily_limit: 20`
  - Interstitials: `interstitial_min_levels: 10`, `interstitial_every: 4`, `interstitial_min_seconds: 300`
  - Store: `products: {diamonds_small:{diamonds:100}, diamonds_medium:{diamonds:350}, diamonds_large:{diamonds:900}, no_ads:{noAds:true}}`
- "Today" means the Israel calendar date: `(now() AT TIME ZONE 'Asia/Jerusalem')::date`.
- "Hint" removes 2 wrong answers. It is not available on questions with only 2 answers (reverse mode, later phase).
- No ads ever appear mid-quiz. Interstitials appear only after the result screen, and never for `no_ads` users.
- A `no_ads` user still has daily limits on rewarded actions, but gets them instantly without watching.
- Dev/test only: `ADS_TRUST_CLIENT=true` lets the client grant its own ad rewards. Production must run without it. This is a launch-checklist item.
- Package `com.trivitop.app`. AdMob uses Google's test app and unit IDs until the user supplies real ones via env/app config.
- UI strings go in `client/src/strings/he.ts`.

## Review Focus

1. An ad reward reused (same `rewardId` twice, for another purpose, or by another user) → rejected, nothing granted. Tests in Task 2.
2. Double tap or a retried helper request (same `requestId`) → charged once, same result returned, limits enforced. Tests in Task 3.
3. Daily bonus claimed twice on the same Israel date, or just before and after UTC midnight → granted once per Israel date. Tests in Task 4.
4. A purchase token replayed, or verified by a second guest account → consumable credited once. `no_ads` restores onto the new account. Tests in Task 7.
5. A Google account already linked to another profile → no silent merge or overwrite. The user explicitly chooses which profile to keep. Tests in Task 8.

---

## File Structure

```
server/
  db/migrations/003_economy.sql
  db/seeds/config.sql                 # + new keys
  src/config.js                       # + DEFAULTS for new keys
  src/services/adRewards.js           # createIntent, grantReward, consumeReward
  src/services/ssv.js                 # verifySsv(queryString, getKeys)
  src/services/payment.js             # payForAction(...) diamonds | token | ad
  src/services/wheel.js               # pickPrize(prizes, rng)
  src/services/interstitial.js        # shouldShowInterstitial(...)
  src/services/playVerifier.js        # verifyProductPurchase(productId, token) via Play Developer API
  src/services/googleAuth.js          # verifyGoogleIdToken(idToken)
  src/routes/ads.js                   # /api/ads/intent, /api/ads/ssv, /api/ads/:id/dev-grant, /api/ads/reward-diamonds
  src/routes/quiz.js                  # + /:id/hint, /:id/skip, /:id/reveal; finish → interstitial + double xp
  src/routes/daily.js                 # /api/daily, /api/daily/claim
  src/routes/wheel.js                 # /api/wheel, /api/wheel/spin
  src/routes/store.js                 # /api/store/products, /api/store/verify
  src/routes/auth.js                  # + /api/auth/google, /api/auth/google/resolve
client/
  app.json                            # plugins: google-mobile-ads, google-signin, expo-iap
  src/ads/ads.ts / ads.web.ts         # showRewarded(purpose, ref), showInterstitial()
  src/economy/usePaywall.tsx          # pay with diamonds or ad, else store
  src/components/PayModal.tsx, HelperBar.tsx, DailyBonusModal.tsx, Wheel.tsx
  src/app/wheel.tsx, src/app/store.tsx
  src/store/iap.ts                    # buy(productId), restore()
  src/auth/google.ts                  # signInWithGoogle() → idToken
docs/phase3-setup.md                  # Hebrew: AdMob, Play products, service account, OAuth client IDs
```

---

## Server

### Task 1: Migration 003 and config keys

**Files:**
- Create: `server/db/migrations/003_economy.sql`
- Modify: `server/src/config.js`, `server/db/seeds/config.sql`
- Test: `server/tests/config.test.js`

**Interfaces:**
- Produces new columns on `users`:
  - `daily_streak int not null default 0`
  - `last_daily_claim date`
  - `free_hints int not null default 0 check (free_hints >= 0)`
  - `double_xp_until timestamptz`
  - `no_ads boolean not null default false`
  - `quizzes_since_ad int not null default 0`
  - `last_interstitial_at timestamptz`
- Produces new columns on `quiz_sessions`:
  - `hints_used int not null default 0`
  - `skips_used int not null default 0`
  - `reveals_used int not null default 0`
  - `helper_log jsonb not null default '{}'`, keyed by `requestId`, value = response body
  - `hinted jsonb not null default '{}'`, shape `{"<qid>": [removed answers]}`
  - `revealed int[] not null default '{}'`
- Produces table `ad_rewards`:
  - `id uuid pk default gen_random_uuid()`
  - `user_id int fk`
  - `purpose text check in ('hint','skip','reveal','wheel','diamonds','duel_entry')`
  - `ref text`
  - `status text check in ('pending','granted','consumed') default 'pending'`
  - `ssv_transaction_id text unique`
  - `created_at`, `granted_at`, `consumed_at`
- Produces table `wheel_spins`: `id`, `user_id`, `kind text check in ('free','ad')`, `prize jsonb`, `created_at`.
- Produces table `purchases`:
  - `id`, `user_id`, `product_id text`
  - `purchase_token text unique not null`, `order_id text`
  - `kind text check in ('consumable','non_consumable')`
  - `created_at`
- Produces `DEFAULTS` entries for every key in Global Constraints. `config.sql` gets the same rows.

- [ ] **Step 1: Write the failing test.** Extend `config.test.js`:
  - `getConfig('skip_limit')` resolves to `1`.
  - `getConfig('wheel_prizes')` has 7 entries whose weights sum to 100.
  - After `resetDb()`, `SELECT column_name FROM information_schema.columns WHERE table_name='users'` contains `no_ads` and `free_hints`.
- [ ] **Step 2: Run** `npm test -- tests/config.test.js`.
  Expected: FAIL.
- [ ] **Step 3: Implement** the migration, the DEFAULTS and the seed rows.
- [ ] **Step 4: Run** `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(server): economy schema and config`.

### Task 2: Ad rewards — intent, SSV callback, dev grant, consume

**Files:**
- Create: `server/src/services/adRewards.js`, `server/src/services/ssv.js`, `server/src/routes/ads.js`
- Test: `server/tests/ads.test.js`

**Interfaces:**
- `createIntent(client, user, purpose, ref) → {rewardId, granted: boolean}`:
  - It throws `DailyLimitError` when the user already has `rewarded_daily_limit` rows with `status <> 'pending'` today (Israel date).
  - For `user.no_ads`, the row is created already `granted`. The response has `granted: true`, and the client skips the ad.
- `grantReward(client, rewardId, transactionId) → boolean`. It moves `pending` → `granted`, idempotent on `ssv_transaction_id`.
- `consumeReward(client, userId, rewardId, purpose) → void`.
  - It sets the status to `consumed` only if the row is `granted`, belongs to `userId` and matches `purpose`. It uses `UPDATE ... WHERE ... RETURNING`.
  - Otherwise it throws `AdNotVerifiedError`.
- `verifySsv(rawQuery: string, getKeys: () => Promise<Array<{keyId:number, pem:string}>>) → Promise<{customData, transactionId, userId}>`:
  - The signed content is the query string up to `&signature=`.
  - The signature is base64url DER ECDSA-SHA256, checked with `crypto.verify`.
  - `getKeys` fetches `https://www.gstatic.com/admob/reward/verifier-keys.json` and caches it for 24h.
  - It throws on a bad signature or an unknown `key_id`.
- Routes:
  - `POST /api/ads/intent {purpose, ref}` → `201 {rewardId, granted}`. Returns `429 {error:'daily_limit'}` on the limit.
  - `GET /api/ads/ssv?...` → 200 when valid (it calls `grantReward(custom_data, transaction_id)`), 400 when invalid. It is public, because Google calls it.
  - `POST /api/ads/:id/dev-grant` → 204 only when `process.env.ADS_TRUST_CLIENT === 'true'`, else 404.
  - `POST /api/ads/reward-diamonds {rewardId}` consumes a reward with purpose `diamonds` and credits `rewarded_diamonds` → `{user}`.

- [ ] **Step 1: Write the failing tests** `ads.test.js`. Generate an EC P-256 key pair in the test and sign a query string the way AdMob does.
  - `verifySsv` accepts a valid signature and returns `customData`. It rejects a tampered query.
  - `GET /api/ads/ssv` with a valid signature grants the reward. Calling it again with the same `transaction_id` is a 200 no-op.
  - `consumeReward` succeeds once. A second consume, a different purpose, or a different user each throw `AdNotVerifiedError`.
  - `dev-grant` returns 404 when `ADS_TRUST_CLIENT` is unset, and 204 when set.
  - The 21st intent on the same day after 20 granted rewards returns 429.
  - For a `no_ads` user, `intent` returns `granted: true`.
  - `reward-diamonds` credits 15 and writes a `diamond_transactions` row with reason `'ad'`.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement** the services and the routes, and mount `/api/ads`.
- [ ] **Step 4: Run** `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(server): rewarded-ad rewards with AdMob SSV`.

### Task 3: Quiz helpers — hint, skip, reveal

**Files:**
- Create: `server/src/services/payment.js`
- Modify: `server/src/routes/quiz.js`
- Test: `server/tests/helpers.test.js`

**Interfaces:**
- `payForAction(client, user, {cost, payWith, rewardId, purpose, ref}) → {user}`, where `payWith` is `'diamonds'|'token'|'ad'`:
  - `diamonds` calls `applyDiamonds(-cost, purpose, ref)`. `InsufficientDiamondsError` maps to 402 `{error:'insufficient_diamonds'}`.
  - `token` is valid only for `hint`. It decrements `free_hints`; at 0 it returns 402 `{error:'no_tokens'}`.
  - `ad` calls `consumeReward`. `AdNotVerifiedError` maps to 402 `{error:'ad_not_verified'}`.
- All three routes take `{questionId, payWith, rewardId?, requestId}`. They lock the session `FOR UPDATE`. If `helper_log[requestId]` exists, they return it unchanged, with no charge.
  - Errors: 400 if the question is not in the session, already answered, or the session is finished; 409 `{error:'limit_reached'}` when the limit is used up.
- `POST /api/quiz/:id/hint` → `{removed: string[2], user}`.
  - The removed answers are 2 random wrong answers, excluding ones already removed.
  - A second hint on the same question returns 409 `already_hinted`.
- `POST /api/quiz/:id/skip` → `{replacement: publicQuestion, user}`.
  - It replaces the id at that index in `question_ids` with a question from `pickQuestions` with count 1, the same topic and that question's difficulty, excluding the session's ids.
  - The replacement is added to `user_seen_questions`.
- `POST /api/quiz/:id/reveal` → `{correctAnswer, user}`. It adds the qid to `revealed`.

- [ ] **Step 1: Write the failing tests** `helpers.test.js`:
  - A hint with diamonds charges 20 and returns 2 removed answers, both wrong.
  - The same `requestId` sent twice charges once and returns an identical body.
  - The 4th hint in one quiz (on different questions) returns 409 `limit_reached`.
  - A hint with 0 diamonds returns 402 `insufficient_diamonds`, and the balance is unchanged.
  - A hint paid by `token` consumes one `free_hints`.
  - A hint paid by `ad` with a granted `hint` reward works. Reusing that `rewardId` returns 402.
  - Skip returns a replacement not already in the session, with the same topic. A second skip returns 409. The session's `question_ids` still has 10 entries.
  - Reveal returns the correct answer and charges 50. A second reveal returns 409.
  - Any helper on an already-answered question returns 400.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement** the service and the three routes.
- [ ] **Step 4: Run** `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(server): paid quiz helpers`.

### Task 4: Daily bonus

**Files:**
- Create: `server/src/routes/daily.js`
- Test: `server/tests/daily.test.js`

**Interfaces:**
- `dailyState(user, todayIsrael: string) → {available: boolean, streakDay: 1..7, amount: number}`. It is pure.
  - If `last_daily_claim` is today, `available` is false.
  - If it was yesterday, `streakDay = min(daily_streak + 1, 7)`.
  - Otherwise `streakDay = 1`.
  - `amount = daily_bonus[streakDay - 1]`.
- `GET /api/daily` → `dailyState`.
- `POST /api/daily/claim` → `{amount, streakDay, user}`.
  - It works in one transaction with the user row locked.
  - Returns 409 `{error:'already_claimed'}` if already claimed today.
  - It credits through `applyDiamonds(.., 'daily')`.

- [ ] **Step 1: Write the failing tests:**
  - `dailyState` with no previous claim gives day 1 and 10 diamonds.
  - Claimed yesterday at streak 3 gives day 4 and 25.
  - Claimed 2 days ago gives day 1.
  - Streak 7 claimed yesterday stays at day 7 and 50.
  - Claiming twice the same day gives 409 on the second call and one credit.
  - Two concurrent claims result in one credit.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(server): daily bonus with streak`.

### Task 5: Lucky wheel

**Files:**
- Create: `server/src/services/wheel.js`, `server/src/routes/wheel.js`
- Test: `server/tests/wheel.test.js`

**Interfaces:**
- `pickPrize(prizes, rng: () => number) → {index, prize}`. It picks by weight.
- `GET /api/wheel` → `{freeAvailable: boolean, extraSpinsLeft: number, prizes: Array<{type, amount?, minutes?}>}`. The response carries no weights. Both counts come from today's `wheel_spins` (Israel date).
- `POST /api/wheel/spin {payWith: 'free'|'ad', rewardId?}` → `{index, prize, user}`.
  - `free` returns 409 if already used today.
  - `ad` returns 409 if `extraSpinsLeft` is 0. It consumes a `wheel` reward.
  - Prize effects:
    - `diamonds`: `applyDiamonds(.., 'wheel')`
    - `hint`: `free_hints += amount`
    - `double_xp`: `double_xp_until = greatest(now, double_xp_until) + minutes`

- [ ] **Step 1: Write the failing tests:**
  - `pickPrize` with `rng = () => 0` returns index 0. With `rng = () => 0.9999` it returns the last prize.
  - Over 10,000 seeded draws, the frequency of the 5-diamond prize is within 30% ± 2%.
  - A free spin works once a day; the second free spin returns 409.
  - Ad spins work 3 times, and the 4th returns 409.
  - A `double_xp` prize sets `double_xp_until` about 60 minutes ahead.
  - A `hint` prize increments `free_hints`.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(server): lucky wheel`.

### Task 6: Interstitial decision and double XP at quiz finish

**Files:**
- Create: `server/src/services/interstitial.js`
- Modify: `server/src/routes/quiz.js` (finish)
- Test: `server/tests/interstitial.test.js`

**Interfaces:**
- `shouldShowInterstitial({noAds, completedLevels, quizzesSinceAd, lastInterstitialAt}, cfg, now) → boolean`. It returns true only when all of these hold:
  - `!noAds`
  - `completedLevels >= interstitial_min_levels`
  - `quizzesSinceAd + 1 >= interstitial_every`
  - `lastInterstitialAt` is null, or `now - lastInterstitialAt >= interstitial_min_seconds`
- In finish:
  - `completedLevels` is the count of `user_level_progress` rows with `stars > 0` for the user.
  - If the function returns true, set `quizzes_since_ad = 0` and `last_interstitial_at = now`; otherwise increment `quizzes_since_ad`.
  - The result gains `interstitial: boolean`, and it is stored with the result, so retries are idempotent.
  - XP is doubled when `double_xp_until > now`.

- [ ] **Step 1: Write the failing tests:**
  - A pure table: no-ads gives false; 9 completed levels gives false; the 3rd quiz since the last ad gives false; the 4th gives true; the 4th quiz only 200 seconds after the last ad gives false.
  - Route level: a user with 10 completed levels finishes 4 quizzes; only the 4th returns `interstitial: true`, and the 5th returns false.
  - A user with active double XP gets `xpEarned` doubled.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(server): interstitial pacing and double XP`.

### Task 7: Store — products and purchase verification

**Files:**
- Create: `server/src/services/playVerifier.js`, `server/src/routes/store.js`
- Test: `server/tests/store.test.js`

**Interfaces:**
- `verifyProductPurchase(productId, purchaseToken) → Promise<{valid: boolean, orderId?: string, consumed?: boolean}>`:
  - It authenticates with a service account from `GOOGLE_PLAY_SERVICE_ACCOUNT` (JSON in env) using `google-auth-library` JWT, scope `https://www.googleapis.com/auth/androidpublisher`.
  - It calls `GET https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.trivitop.app/purchases/products/{productId}/tokens/{token}`.
  - The purchase is valid when `purchaseState === 0`.
  - It is a module function so tests can `jest.spyOn` it.
- `GET /api/store/products` → `[{productId, diamonds?, noAds?}]` from config. Prices are shown from Google Play on the client, not from here.
- `POST /api/store/verify {productId, purchaseToken}` → `{user, granted: boolean}`:
  - It returns 400 for an unknown product and 402 `{error:'invalid_purchase'}` if not valid.
  - A consumable is credited once per token (`purchases.purchase_token` unique, inserted with ON CONFLICT DO NOTHING; credited only if inserted), via `applyDiamonds(.., 'purchase', orderId)`.
  - `no_ads` sets `users.no_ads = true` whenever the token is valid, even if the token row already exists for another user. This is restore onto a new device or guest.
  - It returns 503 `{error:'store_unavailable'}` when the env var is missing.

- [ ] **Step 1: Write the failing tests**, with `verifyProductPurchase` spied:
  - Buying `diamonds_medium` credits 350. The same token again returns `granted:false` with no credit.
  - An invalid purchase returns 402.
  - A `no_ads` token verified by user A and then by user B sets `no_ads` for both.
  - An unknown product returns 400.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.** Run `npm i google-auth-library`.
- [ ] **Step 4: Run** `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(server): store purchase verification`.

### Task 8: Google sign-in (link, conflict, resolve)

**Files:**
- Create: `server/src/services/googleAuth.js`
- Modify: `server/src/routes/auth.js`
- Test: `server/tests/google-auth.test.js`

**Interfaces:**
- `verifyGoogleIdToken(idToken) → Promise<{sub: string, email?: string}>`. It uses `OAuth2Client.verifyIdToken` with audience `GOOGLE_WEB_CLIENT_ID` and is spy-able.
- `POST /api/auth/google {idToken}` (requires the user):
  - If `sub` is unlinked: set `users.google_id = sub` → `{linked: true, user}`.
  - If it is linked to the current user → `{linked: true, user}`.
  - If it is linked to another user → 409 `{error:'google_conflict', other: {nickname, avatar, diamonds, xp}}`. Nothing changes.
- `POST /api/auth/google/resolve {idToken, keep: 'current'|'other'}`:
  - `current`: move `google_id` from the other user to the current one → `{user}`.
  - `other`: rotate the other user's token (new random token, store its hash) → `{token, user: other}`. The client replaces its stored token. The current guest is left orphaned, per spec 10.

- [ ] **Step 1: Write the failing tests**, with the verifier spied:
  - Linking a fresh account sets `google_id`.
  - Linking again is idempotent.
  - A conflict returns 409 with the other profile's summary and changes nothing in the DB.
  - `resolve keep=other` returns a token that authenticates as the other user.
  - `resolve keep=current` moves `google_id`.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(server): Google sign-in linking`.

---

## Client

### Task 9: Native modules, dev build config, ads module

**Files:**
- Modify: `client/app.json`, `client/package.json`, `client/src/strings/he.ts`
- Create: `client/src/ads/ads.ts`, `client/src/ads/ads.web.ts`, `client/src/ads/__tests__/ads.test.ts`, `client/src/api/economy.ts`

**Interfaces:**
- Install with `npx expo install react-native-google-mobile-ads @react-native-google-signin/google-signin expo-iap`.
- `app.json` plugins:
  - `["react-native-google-mobile-ads", {"androidAppId": "ca-app-pub-3940256099942544~3347511713"}]` (Google's test app ID; the real ID comes later from the user)
  - `"@react-native-google-signin/google-signin"`
  - `expo-iap` as its docs require
- `client/src/api/economy.ts` holds typed calls for every server endpoint from Tasks 2–8. The names mirror the routes: `adIntent`, `devGrant`, `rewardDiamonds`, `hint`, `skip`, `reveal`, `getDaily`, `claimDaily`, `getWheel`, `spin`, `getProducts`, `verifyPurchase`, `linkGoogle`, `resolveGoogle`.
- `showRewarded(purpose, ref) → Promise<string /*rewardId*/>`:
  - It calls `adIntent`. If `granted`, it returns immediately (no-ads user).
  - Otherwise it loads a `RewardedAd` with the unit `EXPO_PUBLIC_ADMOB_REWARDED_ID || TestIds.REWARDED` and `serverSideVerificationOptions: {userId: String(user.id), customData: rewardId}`, shows it, and resolves on `EARNED_REWARD`.
  - It then calls `devGrant` if `EXPO_PUBLIC_ADS_TRUST_CLIENT === 'true'`. Otherwise it returns straight away. Waiting for Google's SSV callback is handled by `usePaywall` (Task 10), which retries the paid action on `ad_not_verified`.
  - It rejects with `AdCancelledError` if the ad is closed early.
- `showInterstitial() → Promise<void>`. It uses `EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID || TestIds.INTERSTITIAL` and never throws (a failure is swallowed).
- `ads.web.ts`: `showRewarded` rejects with `AdCancelledError`, and `showInterstitial` resolves. Web is a dev preview only.

- [ ] **Step 1: Write the failing tests** `ads.test.ts`, with `react-native-google-mobile-ads` and the economy API mocked:
  - When `adIntent` returns `granted:true`, `showRewarded` resolves without loading an ad.
  - An `EARNED_REWARD` event resolves with the `rewardId`, and the ad was created with `customData === rewardId`.
  - Closing without a reward rejects with `AdCancelledError`.
- [ ] **Step 2: Run** `npx jest src/ads`.
  Expected: FAIL.
- [ ] **Step 3: Implement.** Add a `"development"` build to `docs/phase3-setup.md` with the command `npx eas-cli@latest build -p android --profile development`.
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit && npx expo-doctor`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(client): native modules and ads module`.

### Task 10: Paywall and helper bar in the quiz

**Files:**
- Create: `client/src/economy/usePaywall.tsx`, `client/src/components/PayModal.tsx`, `client/src/components/HelperBar.tsx`, `client/src/economy/__tests__/usePaywall.test.tsx`
- Modify: `client/src/quiz/useQuiz.ts`, `client/src/app/quiz/[sessionId].tsx`

**Interfaces:**
- `usePaywall()` → `{pay<T>(opts: {cost, purpose, ref, balance, tokens?, run: (payWith, rewardId?) => Promise<T>}) → Promise<T | null>, modal: ReactNode}`. The order:
  1. If `purpose === 'hint'` and tokens > 0, run `'token'`.
  2. Else if `balance >= cost`, run `'diamonds'`.
  3. Else open `PayModal`, with the options "צפה בסרטון" (`showRewarded`, then `run('ad', rewardId)`, retrying `ad_not_verified` every 1.5s for up to 6s), "קנה יהלומים" (go to `/store`, resolve null) and "ביטול" (null).
- `useQuiz` gains:
  - `removed: string[]` for the current question
  - `hint()`, `skip()`, `reveal()`, each sending a fresh `requestId` (uuid via `expo-crypto` `randomUUID`)
  - `user` (the latest balance)
  - `skip()` swaps the current question in place, while the timer keeps running from the same deadline.
- `HelperBar`: three buttons, "💡 20", "⏭ 30" and "👁 50", with prices from the session start response. That means adding `helperCosts` and `limits` to `/api/quiz/start`, part of this task, with a server test. Buttons are disabled when their limit is used or the state is not `answering`.

- [ ] **Step 1: Write the failing tests:**
  - `usePaywall` with balance ≥ cost runs `'diamonds'` without the modal.
  - With a token it runs `'token'` for a hint.
  - With insufficient balance, choosing ad calls `showRewarded` and then `run('ad', id)`.
  - `ad_not_verified` is retried, then succeeds.
  - `useQuiz.hint()` stores `removed`, and a double tap sends one request.
  - Server: the `start` response includes `helperCosts: {hint:20, skip:30, reveal:50}` and `limits: {hint:3, skip:1, reveal:1}`.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.** Removed answers render as disabled and faded; a revealed answer is highlighted in gold.
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit` and server `npm test`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(client): paid helpers in quiz`.

### Task 11: Daily bonus modal, wheel screen, interstitial after results

**Files:**
- Create: `client/src/components/DailyBonusModal.tsx`, `client/src/components/Wheel.tsx`, `client/src/app/wheel.tsx`, `client/src/components/__tests__/Wheel.test.tsx`
- Modify: `client/src/app/index.tsx`, `client/src/app/result.tsx`

**Interfaces:**
- Home:
  - On focus it calls `getDaily`. If available, it shows `DailyBonusModal`: "בונוס יומי! יום {n} 🔥 +{amount} 💎", with a "קבל" button that calls `claimDaily`.
  - The `🎡 גלגל מזל` button is enabled and goes to `/wheel`.
  - The `חנות` entry is a 💎 tap on the DiamondCounter, which goes to `/store`.
- `Wheel({prizes, targetIndex, spinning, onDone})` is an SVG wheel with gold and navy segments that rotates with reanimated to land on `targetIndex`. The final angle is a pure exported function `angleFor(index, count, turns = 5)`.
- Wheel screen:
  - "סובב בחינם" when `freeAvailable`; otherwise "צפה וסובב ({extraSpinsLeft})" through `showRewarded('wheel')`.
  - After the spin, it shows the prize text.
- Result screen: if `result.interstitial`, it calls `showInterstitial()` when "המשך" or "שחק שוב" is pressed, before navigating.

- [ ] **Step 1: Write the failing tests:**
  - `angleFor(0, 7)` points segment 0 at the top pointer.
  - `angleFor(3, 7) - angleFor(0, 7) ≡ -3*(360/7) (mod 360)`.
  - The wheel screen with `freeAvailable:false` and `extraSpinsLeft:0` disables both buttons.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(client): daily bonus, lucky wheel, interstitials`.

### Task 12: Store screen and in-app purchases

**Files:**
- Create: `client/src/store/iap.ts`, `client/src/app/store.tsx`, `client/src/store/__tests__/iap.test.ts`

**Interfaces:**
- `initIap()`, `getStoreItems(productIds) → [{productId, price: string}]`.
- `buy(productId) → Promise<User>`. Flow: purchase, then `verifyPurchase(productId, purchaseToken)`, then `finishTransaction` (consumable: `isConsumable: true`).
- `restore() → Promise<User | null>`. It runs on app start (in `_layout`) for `no_ads` only.
- Store screen:
  - Three diamond packs, with the price from Google Play, and the large pack labelled "הכי משתלם".
  - A "בלי פרסומות" card, hidden when `user.no_ads`.
  - "צפה וקבל 💎15", which calls `showRewarded('diamonds')` and then `rewardDiamonds`.
  - When the store is unavailable (no Play account yet, or a 503), it shows "החנות תיפתח בקרוב" and keeps the rewarded option working.

- [ ] **Step 1: Write the failing tests**, with the iap library and api mocked:
  - `buy` calls verify, then `finishTransaction`, in that order.
  - A verify failure does not call `finishTransaction`, so Google refunds if never acknowledged.
  - `restore` with an owned `no_ads` calls verify.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit`.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(client): store and purchases`.

### Task 13: Google sign-in in profile

**Files:**
- Create: `client/src/auth/google.ts`, `client/src/components/GoogleConflictModal.tsx`
- Modify: `client/src/app/profile.tsx`

**Interfaces:**
- `signInWithGoogle() → Promise<string /*idToken*/>`. It uses `GoogleSignin.configure({webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID})`.
- Profile:
  - The button "התחבר עם Google כדי לשמור את ההתקדמות" turns into "מחובר ✓" when linked. This needs `linked: boolean` in `GET /api/me`, added here with a server test.
  - A 409 conflict shows `GoogleConflictModal` with the two profiles side by side (avatar, nickname, 💎, XP) and the buttons "המשך עם הפרופיל הזה" / "עבור לפרופיל השמור".
  - `keep=other` stores the returned token with `setToken` and reloads the home screen.

- [ ] **Step 1: Write the failing tests:**
  - Server: `/api/me` includes `linked:false`, then `true` after linking.
  - Client: choosing "עבור לפרופיל השמור" calls `resolveGoogle(keep:'other')` and then `setToken(newToken)`.
- [ ] **Step 2: Run** the tests.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the client and server suites.
  Expected: all pass.
- [ ] **Step 5: Commit** `feat(client): Google sign-in`.

### Task 14: Setup guide, dev build and end-to-end check

**Files:**
- Create: `docs/phase3-setup.md` (Hebrew)

- [ ] **Step 1: Write the guide.** It covers:
  1. AdMob: create the app and two ad units (Rewarded, Interstitial), and set the Rewarded SSV callback URL `https://trivitop.onrender.com/api/ads/ssv`. Put the IDs into EAS env vars `EXPO_PUBLIC_ADMOB_REWARDED_ID` and `EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID`, and the app ID into `app.json`.
  2. Play Console: create the app `com.trivitop.app` and the in-app products `diamonds_small`, `diamonds_medium`, `diamonds_large`, `no_ads` at ₪5 / ₪15 / ₪35 / ₪19.90.
  3. Google Cloud: create a service account with Play Console access, and set its JSON in Render env `GOOGLE_PLAY_SERVICE_ACCOUNT`.
  4. OAuth: create a Web client ID (into Render `GOOGLE_WEB_CLIENT_ID` and EAS `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`) and an Android client ID with the SHA-1 from `npx eas-cli credentials`.
  5. Development build and `npx expo start --dev-client`.
  6. Set `ADS_TRUST_CLIENT=true` on Render only while testing with test ads. Remove it before launch.
- [ ] **Step 2: Deploy and smoke test.** Push, Render deploys, and `curl /api/wheel` with a guest token returns `freeAvailable:true`.
- [ ] **Step 3: Device check by the user** on the dev build: daily bonus, wheel free and ad spins, hint/skip/reveal by diamonds and by ad, an interstitial after the 4th quiz (after completing 10 levels, or temporarily lower `interstitial_min_levels` in the `config` table), and the store's rewarded diamonds. Purchases and Google sign-in are tested once the Play account and OAuth IDs exist.
- [ ] **Step 4: Commit** `docs: phase 3 setup guide`.
