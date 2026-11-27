# TriviTop Phases 0–1 (Rename + Core Game) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the CodePath repo into TriviTop and ship a playable Android core: guest account, topics, a question bank (open-data geo/flags + basic Gemini generator), server-authoritative quizzes, free play, the 100-level main path with stars and diamonds, in the royal-gold RTL design, deployed on Render + Neon + UptimeRobot.

**Architecture:** Express 5 server (CommonJS, existing) split into `app.js` (routes) and `index.js` (listen), Postgres via `pg` with a tiny SQL-file migration runner. The server owns all game truth (correct answers, stars, diamonds); the client never receives `correct_answer` before answering. Expo (TypeScript, expo-router) client in `client/`, runnable in Expo Go during phase 1 (no native modules yet).

**Tech Stack:** Node 20+, Express 5, pg, Jest + supertest (server); Expo SDK latest, TypeScript, expo-router, expo-secure-store, react-native-svg, @expo-google-fonts/heebo, jest-expo + @testing-library/react-native (client); world-countries + i18n-iso-countries (geo generator); @google/genai (Gemini).

**Spec:** `docs/superpowers/specs/2026-11-27-trivitop-design.md` (Hebrew). Read sections 5, 6 and 10.

## Global Constraints

- App name: `טריוויטופ` / `TriviTop`. Android package: `com.trivitop.app` (permanent).
- UI is Hebrew only, full RTL. All UI strings live in `client/src/strings/he.ts` (prepares for English later).
- Every question row has `language = 'he'`.
- Server never sends `correct_answer` / which answer is correct before the player answered that question.
- Diamond balance changes only through `server/src/services/diamonds.js` `applyDiamonds()`, which also writes `diamond_transactions`.
- Tunable numbers come from the `config` table via `getConfig()`, never hard-coded in routes.
- Stars: 1★ = 6+ correct of 10, 2★ = 8+, 3★ = 10. One star unlocks the next level.
- Starting diamonds for a new guest: 100.
- Path at launch: 5 worlds × 20 levels = 100 levels; level 20 of each world `is_boss = true`; `is_reverse = false` for all in phase 1 (reverse levels are flipped on in phase 4).
- Colors: background gradient `#0b1f4d → #06122e`; gold gradient `#fde68a → #f59e0b`; completed node `#1e3a8a` with gold border `#fbbf24`; locked node `rgba(255,255,255,0.06)` with border `rgba(255,255,255,0.2)`. Font: Heebo.
- Everything free-tier: Render free web service, Neon free Postgres, UptimeRobot free (5-minute ping), Gemini free tier, Expo Go.
- No hints / skip / reveal / ads / wheel / duel / store in this plan. Their home buttons show "בקרוב".

## Review Focus

1. Player exhausts unseen questions for a topic+difficulty → recycle the oldest-seen ones, never error. Error only if fewer than 10 questions exist at all (HTTP 409, Hebrew message). Tests in Task 6.
2. `finish` retried after a network glitch → rewards credited exactly once, same response returned. Test in Task 8.
3. Answering a question twice, or one not in the session → 400, score unchanged. Test in Task 8.
4. Replaying a level already at 3★ → no extra diamonds (only the improvement over best stars is rewarded). Test in Task 8.
5. Server asleep or unreachable from the phone → the client shows a Hebrew error with "נסה שוב", no crash, and no duplicate guest account created. Tests in Task 13.

---

## File Structure

```
server/
  index.js                     # listen only (PORT from env)
  src/app.js                   # express app, mounts routes, /health
  src/db.js                    # pg Pool (DATABASE_URL | DATABASE_URL_TEST | DB_* vars)
  src/migrate.js               # runs db/migrations/*.sql in order, tracks schema_migrations
  src/config.js                # getConfig(key), DEFAULTS
  src/auth.js                  # token create/hash, requireUser middleware
  src/routes/auth.js           # /api/auth/guest
  src/routes/me.js             # /api/me
  src/routes/topics.js         # /api/topics
  src/routes/path.js           # /api/path
  src/routes/quiz.js           # /api/quiz/*
  src/services/diamonds.js     # applyDiamonds()
  src/services/questions.js    # pickQuestions(), shuffleAnswers()
  src/services/rewards.js      # starsFor(), pathReward(), freeReward()
  src/questions/normalize.js   # normalizeText(), textHash()
  src/questions/insert.js      # insertQuestions()
  src/questions/validate.js    # validateRawQuestion()
  src/questions/geo.js         # flag/continent/area question builders
  src/questions/providers/gemini.js
  db/migrations/001_init.sql
  db/seeds/topics.sql, db/seeds/config.sql
  scripts/seed-path.js, scripts/generate-geo.js, scripts/generate-llm.js
  tests/helpers/db.js          # resetDb(), createUser()
  tests/*.test.js
client/                        # Expo app (Task 12+)
  app/_layout.tsx, app/index.tsx, app/free-play.tsx, app/quiz/[sessionId].tsx, app/result.tsx, app/profile.tsx
  src/api/client.ts, src/api/session.ts
  src/theme.ts, src/strings/he.ts
  src/components/PathMap.tsx, GoldButton.tsx, DiamondCounter.tsx, ErrorRetry.tsx
render.yaml
docker-compose.yml
```

Delete: `server/db.js`, `server/db/schema.sql`, `server/db/seed.sql` (replaced).

---

## Phase 0

### Task 1: Rename to TriviTop

**Files:**
- Modify: `docker-compose.yml`, `server/package.json`, `.gitignore`
- Create: `README.md`, `server/db/init/01-test-db.sql`

- [ ] **Step 1: Rename the GitHub repo.** The user asked for this explicitly. Run `gh repo rename TriviTop --repo yehuda-d/CodePath-`. Then run `git remote set-url origin https://github.com/yehuda-d/TriviTop.git` and `git remote -v`.
  Expected: the remote shows `TriviTop.git`.
  Do not rename the local folder `C:\projects\CodePath`.
- [ ] **Step 2: Update `docker-compose.yml`.**
  - Set `container_name: trivitop-db` and `POSTGRES_DB: trivitop`.
  - Use the volume `trivitop-data`. A new volume means a fresh DB, so the init scripts will run.
  - Mount `./server/db/init:/docker-entrypoint-initdb.d`.
  - The file `01-test-db.sql` contains `CREATE DATABASE trivitop_test;`.
- [ ] **Step 3: Update `server/package.json`.**
  - Set `"name": "trivitop-server"`.
  - Set the scripts: `"start": "node src/migrate.js && node index.js"`, `"dev": "nodemon index.js"`, `"migrate": "node src/migrate.js"`, `"test": "jest --runInBand"`.
- [ ] **Step 4: Add `README.md`.** It contains the Hebrew name and the store title "טריוויטופ – טריוויה וחידון ידע כללי", plus local run steps: `docker compose up -d`, `cd server && npm i && npm run migrate && npm run dev`.
- [ ] **Step 5: Verify.** Run `docker compose down && docker compose up -d`, then `docker exec trivitop-db psql -U postgres -c "\l"`.
  Expected: both `trivitop` and `trivitop_test` are listed.
- [ ] **Step 6: Commit** with `chore: rename project to TriviTop` and push.

### Task 2: Server skeleton — app/listen split, env DB, migrations, /health, test harness

**Files:**
- Create: `server/src/app.js`, `server/src/db.js`, `server/src/migrate.js`, `server/tests/helpers/db.js`, `server/tests/health.test.js`, `server/jest.config.js`, `server/.env.example`
- Modify: `server/index.js`
- Delete: `server/db.js`, `server/db/schema.sql`, `server/db/seed.sql`

**Interfaces:**
- Produces:
  - `require('./src/db')` → a `pg.Pool`. It uses `DATABASE_URL_TEST` when `NODE_ENV==='test'`, else `DATABASE_URL`, else the `DB_*` vars. Set `ssl: { rejectUnauthorized: false }` when the URL contains `sslmode=require`.
  - `require('./src/app')` → an Express app without listen.
  - `migrate(pool): Promise<string[]>` returns the filenames it applied. It is idempotent and tracks them in the `schema_migrations(filename text primary key, applied_at timestamptz)` table.
  - Test helpers: `resetDb(): Promise<void>` truncates every table except `schema_migrations` with `RESTART IDENTITY CASCADE`, then re-runs `db/seeds/*.sql`. `closeDb()`.

- [ ] **Step 1: Install dev deps.** `cd server && npm i -D jest supertest`.
- [ ] **Step 2: Write the failing test** `tests/health.test.js`:
  ```js
  const request = require('supertest');
  const app = require('../src/app');
  test('GET /health returns ok with db reachable', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: true });
  });
  ```
- [ ] **Step 3: Configure Jest.** In `jest.config.js`: `testEnvironment: 'node'`, `globalSetup` that runs `migrate` on the test DB, and `setupFiles` that sets `NODE_ENV=test` and loads dotenv.
  `.env.example` lists `DATABASE_URL`, `DATABASE_URL_TEST=postgres://postgres:devpassword@localhost:5432/trivitop_test`, `PORT=3001` and `GEMINI_API_KEY`.
- [ ] **Step 4: Run** `npm test`.
  Expected: FAIL (`Cannot find module '../src/app'`).
- [ ] **Step 5: Implement the app, listen split and migration runner.**
  - `app.js`: `express.json()`. `/health` runs `SELECT 1` and returns `{ok:true, db:true}`. If the query throws, it returns 503 `{ok:false, db:false}`.
  - `index.js`: listens on `process.env.PORT || 3001`.
  - `migrate.js`: when run directly, applies the migrations and exits.
  - Create an empty `db/migrations/000_noop.sql` so the runner has something to apply.
- [ ] **Step 6: Run** `npm test`.
  Expected: PASS.
- [ ] **Step 7: Commit** with `refactor(server): split app/listen, add migrations and test harness`.

---

## Phase 1 — Server

### Task 3: Phase-1 schema, config, topics seed

**Files:**
- Create: `server/db/migrations/001_init.sql`, `server/db/seeds/topics.sql`, `server/db/seeds/config.sql`, `server/src/config.js`, `server/tests/config.test.js`, `server/tests/topics.test.js`, `server/src/routes/topics.js`

**Interfaces:**
- Produces the tables, with exact columns:
  - `users`: `id serial pk`, `token_hash text unique not null`, `google_id text unique null`, `nickname text not null`, `avatar text not null default '🦁'`, `diamonds int not null default 0 check (diamonds >= 0)`, `xp int not null default 0`, `created_at timestamptz default now()`.
  - `topics`: `id serial pk`, `slug text unique`, `name_he text not null`, `icon text not null`, `sort int not null`, `is_active bool default true`.
  - `questions`: `id serial pk`, `topic_id int fk`, `language text not null default 'he'`, `difficulty smallint check (difficulty between 1 and 3)`, `text text not null`, `correct_answer text not null`, `wrong_answers jsonb not null`, `explanation text null`, `image_url text null`, `source text check (source in ('llm','generated','manual'))`, `text_hash text unique not null`, `reports_count int default 0`, `is_active bool default true`, `created_at timestamptz default now()`, and an index on `(topic_id, difficulty, is_active)`.
    - `wrong_answers` is an array of exactly 3 `{text, closeness}` objects, where `closeness` is 1, 2 or 3.
  - `user_seen_questions`: `(user_id, question_id)` pk, `seen_at timestamptz default now()`.
  - `path_levels`: `id serial pk`, `world smallint`, `idx smallint` (1–20), `topic_id int null` (null means mix), `difficulty_mix jsonb` (like `{"1":70,"2":30,"3":0}`), `is_reverse bool default false`, `is_boss bool default false`, `unique(world, idx)`.
  - `user_level_progress`: `(user_id, level_id)` pk, `stars smallint`, `best_score smallint`, `updated_at`.
  - `quiz_sessions`: `id uuid pk default gen_random_uuid()`, `user_id`, `mode text check (mode in ('path','free'))`, `level_id null`, `topic_id null`, `difficulty null`, `question_ids int[] not null`, `answers jsonb not null default '{}'` (holds `{"<qid>": {"answer": "...", "correct": true}}`), `result jsonb null`, `started_at`, `finished_at null`.
  - `diamond_transactions`: `id`, `user_id`, `delta int`, `reason text`, `ref text null`, `created_at`.
  - `config`: `key text pk`, `value jsonb`.
  - `question_reports`: `id`, `user_id`, `question_id`, `reason text`, `created_at`.
- Produces `getConfig(key: string): Promise<any>`. It reads the table and falls back to `DEFAULTS[key]`, and throws on an unknown key. It caches for 60 seconds, with `clearConfigCache()` for tests.
- `DEFAULTS` holds:
  - `start_diamonds: 100`
  - `stars_thresholds: [6, 8, 10]`
  - `path_diamonds_by_stars: [0, 5, 10, 20]`
  - `path_xp_per_correct: 10`
  - `free_xp_per_correct: 5`
  - `free_diamonds_per_correct: 0.5` (the reward is floored)
  - `quiz_length: 10`
  - `question_seconds: 30`
- `GET /api/topics` returns `[{id, slug, name, icon}]`, active only, ordered by `sort`.

- [ ] **Step 1: Write the failing tests.**
  - `config.test.js`: `getConfig('start_diamonds')` is `100` when the row is absent. After `INSERT ... ('start_diamonds','150')` and `clearConfigCache()`, it is `150`. `getConfig('nope')` rejects.
  - `topics.test.js`: `GET /api/topics` returns 20 topics; the first has `slug === 'history'` and `name === 'היסטוריה'`.
- [ ] **Step 2: Run** `npm test`.
  Expected: FAIL.
- [ ] **Step 3: Write `001_init.sql`.** Start it with `CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE EXTENSION IF NOT EXISTS pg_trgm;`, then add all the tables above.
- [ ] **Step 4: Write `topics.sql`.** Use `INSERT ... ON CONFLICT (slug) DO NOTHING`, in this order:
  history היסטוריה 🏛️, cars רכבים 🚗, movies סרטים 🎬, sports ספורט ⚽, tanakh תנ"ך 📜, code קוד ותכנות 💻, nature טבע 🌿, geography גיאוגרפיה 🌍, flags דגלים 🚩, music מוזיקה 🎵, food אוכל 🍔, science מדע 🔬, space חלל 🚀, body גוף האדם 🫀, literature ספרות 📚, tv טלוויזיה וסדרות 📺, israel ידיעת ישראל 🇮🇱, mythology מיתולוגיה ⚡, tech טכנולוגיה 📱, brands מותגים 🏷️.
- [ ] **Step 5: Write `config.sql`** with the DEFAULTS rows, using `ON CONFLICT DO NOTHING`. Then implement `config.js` and `routes/topics.js`.
- [ ] **Step 6: Run** `npm test`.
  Expected: PASS.
- [ ] **Step 7: Commit** with `feat(server): phase-1 schema, config, topics`.

### Task 4: Guest auth + /api/me + diamonds service

**Files:**
- Create: `server/src/auth.js`, `server/src/routes/auth.js`, `server/src/routes/me.js`, `server/src/services/diamonds.js`, `server/tests/auth.test.js`, `server/tests/diamonds.test.js`
- Modify: `server/tests/helpers/db.js` (add `createUser`)

**Interfaces:**
- `POST /api/auth/guest` → 201 `{ token, user }`.
  - `token` is 32 random bytes as base64url. The DB stores only its sha256 hex.
  - `user` is `{id, nickname, avatar, diamonds, xp}`. The nickname is `"שחקן" + 4 random digits`. The starting diamonds come from `getConfig('start_diamonds')` through `applyDiamonds(.., 'signup')`.
- `requireUser` middleware: reads `Authorization: Bearer <token>` and sets `req.user` (a full users row). It returns 401 `{error:'unauthorized'}` when the header is missing or the token is unknown.
- `GET /api/me` → `user`.
- `PATCH /api/me {nickname?, avatar?}`:
  - nickname: trimmed, 2–16 chars, else 400.
  - avatar: must be one of the `AVATARS` exported from `auth.js` (`['🦁','🦊','🐼','🐯','🦉','🐬','🦄','🐲','🐙','🦅','🐺','🐸']`), else 400.
- `applyDiamonds(client, userId, delta, reason, ref?)` → `Promise<number>`, the new balance.
  - It must run inside the caller's transaction (`client` is a pg client).
  - It runs `UPDATE ... SET diamonds = diamonds + $delta RETURNING diamonds` and inserts into `diamond_transactions`.
  - A negative result throws `InsufficientDiamondsError` (caught from the CHECK violation).
- Test helper `createUser({diamonds?})` → `{ user, token }`.

- [ ] **Step 1: Write the failing tests.**
  - Guest signup: returns 201, has a token, `user.diamonds === 100`, and there is exactly one `diamond_transactions` row with `reason 'signup'`.
  - `GET /api/me`: returns 401 without a token, and 200 with one.
  - `PATCH /api/me`: `{nickname:'א'}` gives 400, `{avatar:'🍕'}` gives 400, and `{nickname:' יהודה ', avatar:'🦊'}` gives 200 with the nickname trimmed.
  - `applyDiamonds`: `-150` on a balance of 100 throws `InsufficientDiamondsError` and leaves the balance at 100.
- [ ] **Step 2: Run** `npm test`.
  Expected: FAIL.
- [ ] **Step 3: Implement** the routes and the service, and mount the routes in `app.js`.
- [ ] **Step 4: Run** `npm test`.
  Expected: PASS.
- [ ] **Step 5: Commit** with `feat(server): guest auth, profile, diamonds ledger`.

### Task 5: Question normalize / validate / insert

**Files:**
- Create: `server/src/questions/normalize.js`, `server/src/questions/validate.js`, `server/src/questions/insert.js`, `server/tests/questions-insert.test.js`

**Interfaces:**
- `normalizeText(s: string): string` strips Hebrew niqqud (U+0591–U+05C7), punctuation and quotes (including ״ ׳ " '), collapses whitespace, trims and lowercases.
- `textHash(text: string, imageUrl?: string|null): string` returns the sha256 hex of `normalizeText(text) + '|' + (imageUrl || '')`.
- `validateRawQuestion(q) → {ok: true, value} | {ok: false, reason}`. `q` has the shape `{text, correct_answer, wrong_answers: [{text, closeness}] x3, difficulty, explanation?, image_url?}`. The rules:
  - `text` is 5–200 chars.
  - Each answer is 1–60 chars.
  - The 4 answers are distinct after `normalizeText`.
  - `closeness` is in {1, 2, 3}. If it is missing, it defaults to 2.
  - `difficulty` is in {1, 2, 3}.
- `insertQuestions(rows: Array<validated & {topic_slug, source}>): Promise<{inserted: number, skipped: number}>`. It uses `ON CONFLICT (text_hash) DO NOTHING`. It also counts a row as skipped when an active question in the same topic has `similarity(text, $text) > 0.8` (pg_trgm), unless `image_url` is set.

- [ ] **Step 1: Write the failing tests.**
  - `normalizeText('מָתַי הוקמה "ישראל"?')` equals `normalizeText('מתי הוקמה ישראל')`.
  - A question whose correct answer equals a wrong answer is rejected with reason `'duplicate_answers'`.
  - Inserting the same question twice returns `{inserted:1, skipped:1}`.
  - A near-duplicate ("מתי הוקמה מדינת ישראל?" after "מתי הוקמה ישראל?") is skipped.
  - Two flag questions with the same text but different `image_url` are both inserted.
- [ ] **Step 2: Run** `npm test`.
  Expected: FAIL.
- [ ] **Step 3: Implement** the three modules.
- [ ] **Step 4: Run** `npm test`.
  Expected: PASS. If the similarity threshold makes the near-dup test fail, tune it and note the value in the commit message.
- [ ] **Step 5: Commit** with `feat(server): question validation, dedupe and insert`.

### Task 6: Question picking

**Files:**
- Create: `server/src/services/questions.js`, `server/tests/pick.test.js`
- Modify: `server/tests/helpers/db.js` (add `seedQuestions(topicSlug, difficulty, n)`, which inserts n generic valid questions)

**Interfaces:**
- `pickQuestions(client, {userId, topicId|null, difficultyMix: {1:number,2:number,3:number}, count}) → Promise<number[]>`. It returns question ids.
  - It splits `count` across difficulties by percentage. Rounding: give each difficulty `floor(count * pct / 100)`, then hand the remainder to the highest-percentage difficulty.
  - Within each difficulty, it takes random active questions the user has not seen. If there are not enough, it tops up with the user's oldest-seen ones (`ORDER BY seen_at`).
  - If a difficulty still falls short, it borrows from the neighbouring difficulties (1↔2↔3).
  - If fewer than `count` exist in the whole topic, it throws `NotEnoughQuestionsError`.
  - It upserts `user_seen_questions` (`seen_at = now()`) for the returned ids.
- `publicQuestion(row) → {id, text, answers: string[4], imageUrl}`. The answers are shuffled, and the output contains no correctness information.

- [ ] **Step 1: Write the failing tests.**
  - Seed 30 questions in history at difficulty 1. Two consecutive `pickQuestions(count 10)` calls for the same user return disjoint sets.
  - With 12 questions seeded, a second pick returns 10 ids, including the 2 never-seen ones plus the 8 oldest seen.
  - With mix `{1:70,2:30,3:0}` and enough of each difficulty, the result has 7 at difficulty 1 and 3 at difficulty 2.
  - With only difficulty-1 questions seeded and mix `{2:100}`, the call still returns 10 by borrowing.
  - With 5 questions in the topic in total, it throws `NotEnoughQuestionsError`.
  - The `publicQuestion` output JSON contains neither `correct_answer` nor `wrong_answers`.
- [ ] **Step 2: Run** `npm test`.
  Expected: FAIL.
- [ ] **Step 3: Implement** `services/questions.js`.
- [ ] **Step 4: Run** `npm test`.
  Expected: PASS.
- [ ] **Step 5: Commit** with `feat(server): question picking without repeats`.

### Task 7: Path levels seed + /api/path

**Files:**
- Create: `server/scripts/seed-path.js`, `server/src/routes/path.js`, `server/tests/path.test.js`

**Interfaces:**
- `buildPathLevels(topics: {id, slug}[]) → Array<{world, idx, topic_id, difficulty_mix, is_reverse:false, is_boss}>`. It is exported and pure, and returns exactly 100 levels.
  - The topic for global level n is `n % 4 === 0 ? null (mix) : topics[(n-1) % topics.length].id`.
  - Every `idx === 20` is a boss level: mix (null topic) with `difficulty_mix` shifted one step harder.
  - `difficulty_mix` by world: w1 `{1:80,2:20,3:0}`, w2 `{1:60,2:35,3:5}`, w3 `{1:40,2:45,3:15}`, w4 `{1:25,2:50,3:25}`, w5 `{1:15,2:45,3:40}`.
  - The script inserts with `ON CONFLICT (world, idx) DO NOTHING`.
- `isUnlocked(levelIndexGlobal, prevStars) → boolean`: level 1 is always unlocked; otherwise it is unlocked when `prevStars >= 1`.
- `GET /api/path` → `{levels: [{id, world, idx, topic: {slug, name, icon} | null, isBoss, isReverse, stars, unlocked}], currentLevelId}`. `currentLevelId` is the first unlocked level with 0 stars, or the last level if all have stars.

- [ ] **Step 1: Write the failing tests.**
  - `buildPathLevels` returns 100 levels, exactly 5 of them with `is_boss`, and level 4 has a null topic.
  - For a new user, `GET /api/path` returns `unlocked` only for level 1, and `currentLevelId` is level 1.
  - After a 1★ progress row on level 1, level 2 becomes unlocked and is the current level.
- [ ] **Step 2: Run** `npm test`.
  Expected: FAIL.
- [ ] **Step 3: Implement** the script (add `"seed:path": "node scripts/seed-path.js"`) and the route. Also make `resetDb()` call `buildPathLevels` so the tests have levels.
- [ ] **Step 4: Run** `npm test`.
  Expected: PASS.
- [ ] **Step 5: Commit** with `feat(server): 100-level main path`.

### Task 8: Quiz sessions + rewards

**Files:**
- Create: `server/src/services/rewards.js`, `server/src/routes/quiz.js`, `server/tests/rewards.test.js`, `server/tests/quiz.test.js`

**Interfaces:**
- `starsFor(correct: number, thresholds: number[]) → 0..3`.
- `pathReward({prevStars, newStars, correct}, cfg) → {diamonds, xp}`:
  - `diamonds = max(0, cfg.path_diamonds_by_stars[newStars] - cfg.path_diamonds_by_stars[prevStars])`.
  - `xp = correct * cfg.path_xp_per_correct`.
- `freeReward({correct}, cfg) → {diamonds: floor(correct * free_diamonds_per_correct), xp: correct * free_xp_per_correct}`.
- `POST /api/quiz/start` takes either `{mode:'free', topicId, difficulty}` or `{mode:'path', levelId}` and returns 201 `{sessionId, questionSeconds, questions: publicQuestion[]}`.
  - In free mode, the difficulty mix is `{[difficulty]:100}`.
  - In path mode, it uses the level's `topic_id` (null means `topicId:null`, i.e. all topics) and its `difficulty_mix`.
  - Path mode returns 403 `{error:'level_locked'}` if the level is locked. It uses Task 7's `isUnlocked`.
  - `NotEnoughQuestionsError` maps to 409 `{error:'not_enough_questions', message:'אין מספיק שאלות בנושא הזה כרגע'}`.
- `POST /api/quiz/:id/answer {questionId, answer}` → `{correct: boolean, correctAnswer: string, explanation: string|null}`.
  - It returns 400 when `questionId` is not in the session, was already answered, or the session is finished.
  - It returns 404 when the session belongs to another user.
  - A timeout is sent as `answer: null`, which counts as wrong.
- `POST /api/quiz/:id/finish` → `{correct, total, stars, prevStars, diamondsEarned, xpEarned, user}`.
  - Unanswered questions count as wrong.
  - It runs in one transaction with `SELECT ... FOR UPDATE` on the session. If `result` is already set, it returns the stored `result` unchanged (idempotent).
  - In path mode it upserts `user_level_progress` with `stars = max(prev, new)` and `best_score = max`. Free mode returns `stars` but writes no progress row.
  - It credits diamonds through `applyDiamonds(.., 'quiz', sessionId)` only when `diamondsEarned > 0`, and adds the xp to `users.xp`.
- `POST /api/questions/:id/report {reason: 'wrong_answer'|'unclear'}` → 204.
  - It inserts a report and increments `reports_count`.
  - At `reports_count >= 3`, it sets `is_active = false`.

- [ ] **Step 1: Write the failing tests** `rewards.test.js`:
  - `starsFor`: 5 gives 0, 6 gives 1, 8 gives 2, 10 gives 3.
  - `pathReward({prevStars:3,newStars:3,correct:10})` gives 0 diamonds.
  - `pathReward({prevStars:1,newStars:3,correct:10})` gives 15 diamonds.
  - `freeReward({correct:7})` gives 3 diamonds and 35 xp.
- [ ] **Step 2: Write the failing tests** `quiz.test.js`:
  - The start response has 10 questions with 4 answers each, and none carries correctness information.
  - Answering correctly gives `correct:true`. Answering the same question again gives 400. Answering a foreign `questionId` gives 400.
  - After 8 correct answers, finish returns `stars:2` and `diamondsEarned:10`. Calling finish a second time returns an identical body, and the balance increased once.
  - Replaying the same level with 10 correct gives `diamondsEarned:10` (the improvement from 2★ to 3★). A third replay with 10 correct gives 0.
  - Starting path level 2 before level 1 has a star gives 403.
  - Another user's token on the session gives 404.
  - Three reports deactivate a question.
- [ ] **Step 3: Run** `npm test`.
  Expected: FAIL.
- [ ] **Step 4: Implement** `rewards.js` and `routes/quiz.js`, and mount them in `app.js`.
- [ ] **Step 5: Run** `npm test`.
  Expected: PASS.
- [ ] **Step 6: Commit** with `feat(server): server-authoritative quizzes and rewards`.

### Task 9: Geo / flags generator

**Files:**
- Create: `server/src/questions/geo.js`, `server/scripts/generate-geo.js`, `server/tests/geo.test.js`

**Interfaces:**
- Dependencies: `npm i world-countries i18n-iso-countries`.
- `loadCountries() → Country[]`, where `Country` is `{cca2, nameHe, region, subregion, area, population?}`.
  - Use only independent UN members.
  - Get `nameHe` from `i18n-iso-countries` (`getName(cca2,'he')`), and drop countries with no Hebrew name.
  - If world-countries has no population, drop that field and use area only.
- `difficultyFor(country) → 1|2|3`. It is based on a hard-coded `WELL_KNOWN` set of about 40 cca2 codes (IL, US, FR, GB, DE, IT, ES, JP, CN, BR, AR, CA, MX, RU, IN, EG, GR, TR, AU and so on):
  - In `WELL_KNOWN`: 1.
  - Not in it but area > 300,000 km²: 2.
  - Otherwise: 3.
- `closeness(a, b) → 1|2|3`: 3 for the same subregion, 2 for the same region, otherwise 1.
- `buildFlagQuestion(country, all, rng) → raw question`:
  - text: `"לאיזו מדינה שייך הדגל הזה?"`
  - image_url: `https://flagcdn.com/w320/${cca2.toLowerCase()}.png`
  - correct: `nameHe`
  - The 3 wrong answers are picked with a preference rule: at difficulty 1, prefer `closeness 1`; at difficulty 3, prefer `closeness 3`.
- `buildContinentQuestion(country, rng)`:
  - text: `"באיזו יבשת נמצאת ${nameHe}?"`
  - The answers come from the map `{Africa:'אפריקה', Americas:'אמריקה', Asia:'אסיה', Europe:'אירופה', Oceania:'אוקיאניה'}` (5 regions; pick 3 wrong).
- `buildAreaQuestion(group4, rng)`:
  - text: `"איזו מהמדינות הבאות הגדולה ביותר בשטח?"`
  - The correct answer is the max area. Pick 4 countries whose areas differ by at least 20%.
- The script writes flags to the `flags` topic, and the continent and area questions to `geography`, via `insertQuestions` with `source 'generated'`. It accepts a `--seed` option for a deterministic rng.

- [ ] **Step 1: Write the failing tests.**
  - `loadCountries()` returns more than 150 countries; Israel's `nameHe` is `'ישראל'`.
  - `closeness(FR, DE)` is 3; `closeness(FR, JP)` is 1.
  - A flag question validates with `validateRawQuestion`, and its correct answer is not among the wrong ones.
  - The area question's correct answer has the largest area.
- [ ] **Step 2: Run** `npm test`.
  Expected: FAIL.
- [ ] **Step 3: Implement** and add the script `"gen:geo"`.
- [ ] **Step 4: Run** `npm test`.
  Expected: PASS. Then run `npm run gen:geo` against the local DB.
  Expected: it prints `inserted` > 300.
- [ ] **Step 5: Commit** with `feat(server): open-data flags and geography questions`.

### Task 10: Basic Gemini generator

**Files:**
- Create: `server/src/questions/providers/gemini.js`, `server/src/questions/providers/fake.js`, `server/scripts/generate-llm.js`, `server/tests/generate-llm.test.js`

**Interfaces:**
- Provider contract: `{ name: string, generate({topicName: string, difficulty: 1|2|3, count: number, avoid: string[]}) → Promise<rawQuestion[]> }`.
- Gemini provider:
  - Uses `@google/genai` with `GEMINI_API_KEY`, model `process.env.GEMINI_MODEL || 'gemini-2.5-flash'` (check at execution time that this model is on the free tier; change the default if not).
  - Uses `responseMimeType: 'application/json'` with a response schema matching rawQuestion.
  - Prompt (Hebrew): write `count` trivia questions in Hebrew on `topicName` at difficulty level (1 = easy, general knowledge for every Israeli; 2 = medium; 3 = hard, for experts); exactly one undisputed correct answer; 3 plausible wrong answers, each with closeness 1–3; no questions whose answer changes over time (records, "currently"); a one-sentence explanation; do not repeat these questions: `avoid`.
- `runGeneration({provider, topicSlug, difficulty, count, batchSize = 10}) → {inserted, skipped, invalid}`:
  - `avoid` holds the latest 50 question texts in that topic.
  - It validates each question, inserts with `source 'llm'`, and waits ~4 seconds between batches (free-tier rate limit).
  - When the provider throws, it logs the error and moves on to the next batch without crashing.
- CLI: `node scripts/generate-llm.js --topic history --difficulty 1 --count 50`, or `--all --count 30` to loop over every active topic except `flags` and every difficulty.

- [ ] **Step 1: Write the failing tests** using the fake provider, which returns 10 canned items: 8 valid, 1 with duplicate answers and 1 repeated.
  - `runGeneration` returns `{inserted: 8, skipped: 1, invalid: 1}`.
  - When the provider throws on the first batch, the run continues with the next batch.
- [ ] **Step 2: Run** `npm test`.
  Expected: FAIL.
- [ ] **Step 3: Implement** both providers, `runGeneration` and the CLI (add `"gen:llm"`).
- [ ] **Step 4: Run** `npm test`.
  Expected: PASS.
- [ ] **Step 5: Manual smoke test.** This needs the user's free key from aistudio.google.com in `server/.env`. Run `npm run gen:llm -- --topic history --difficulty 1 --count 10`.
  Expected: about 10 inserted. Print 3 of them and check that the Hebrew reads naturally.
- [ ] **Step 6: Commit** with `feat(server): Gemini question generator (basic)`.

### Task 11: Deploy — Neon + Render + UptimeRobot

**Files:**
- Create: `render.yaml`, `server/scripts/seed-all.js`, `docs/deploy.md` (Hebrew, step by step for the user)

**Interfaces:**
- `render.yaml`: one web service `trivitop`, `rootDir: server`, `plan: free`, `buildCommand: npm ci`, `startCommand: npm start`, `healthCheckPath: /health`, env `DATABASE_URL` (sync: false), `GEMINI_API_KEY` (sync: false), `NODE_VERSION: 20`.
- `seed-all.js` runs `db/seeds/*.sql`, then `seed-path`. It is idempotent. Make `npm start` = `node src/migrate.js && node scripts/seed-all.js && node index.js`.

- [ ] **Step 1: Write `docs/deploy.md`.** It gives the user's manual steps in Hebrew:
  1. Create a Neon free project in the region closest to Render (Frankfurt) and copy the connection string with `sslmode=require`.
  2. In Render, choose New → Blueprint, connect the `TriviTop` repo, and set `DATABASE_URL`.
  3. From the local machine, run `DATABASE_URL=<neon> npm run gen:geo` and `npm run gen:llm -- --all --count 30` to fill the production DB.
  4. In UptimeRobot, create an HTTP(s) monitor on `https://trivitop.onrender.com/health` with a 5-minute interval.
- [ ] **Step 2: The user performs the steps** (the implementer waits for them). Then verify: `curl https://trivitop.onrender.com/health`.
  Expected: `{"ok":true,"db":true}`. Also `curl .../api/topics` returns 20 topics.
- [ ] **Step 3: Commit** with `chore: Render blueprint and deploy guide`.

---

## Phase 1 — Client

### Task 12: Expo scaffold, theme, strings, RTL

**Files:**
- Create: `client/` via `npx create-expo-app@latest client --template default` (TypeScript + expo-router), then `client/src/theme.ts`, `client/src/strings/he.ts`, `client/src/components/GoldButton.tsx`, `client/src/components/DiamondCounter.tsx`, `client/src/components/__tests__/GoldButton.test.tsx`
- Modify: `client/app.json`, `client/app/_layout.tsx`
- Remove: the template's demo screens and components

**Interfaces:**
- `app.json`:
  - `name: "טריוויטופ"`, `slug: "trivitop"`, `scheme: "trivitop"`
  - `android.package: "com.trivitop.app"`
  - `userInterfaceStyle: "dark"`
  - `extra.supportsRTL: true` and `extra.forcesRTL: true` (the expo-localization plugin)
- `_layout.tsx`:
  - Calls `I18nManager.allowRTL(true)` and `I18nManager.forceRTL(true)`. If `!I18nManager.isRTL`, it reloads via `expo-updates` `reloadAsync`, or, in dev, shows a one-time "סגור ופתח מחדש" note.
  - Loads Heebo 400/700/900 and draws the background `LinearGradient` (`expo-linear-gradient`).
- `theme.ts` exports `colors` (the Global Constraints values, plus `text: '#fde68a'`, `textMuted: 'rgba(253,230,138,0.6)'`, `success: '#22c55e'`, `error: '#ef4444'`), `fonts`, `radius`.
- `he.ts` exports `strings`, at minimum:
  - `appName`, `continue: 'המשך'`, `level: 'שלב'`, `freePlay: 'משחק חופשי'`, `duel: 'ראש בראש'`, `wheel: 'גלגל מזל'`, `reverse: 'מצב הפוך'`, `store: 'חנות'`, `soon: 'בקרוב'`
  - `chooseTopic: 'בחר נושא'`, `chooseDifficulty: 'בחר דרגת קושי'`, `difficulty: {1:'קל',2:'בינוני',3:'קשה'}`, `mix: 'מיקס'`
  - `correct: 'נכון!'`, `wrong: 'לא נכון'`, `timeUp: 'נגמר הזמן'`, `next: 'הבא'`, `finish: 'סיום'`, `report: 'דווח על שאלה'`
  - `errorNetwork: 'אין חיבור לשרת'`, `retry: 'נסה שוב'`, `notEnoughQuestions: 'אין מספיק שאלות בנושא הזה כרגע'`, `profile: 'פרופיל'`, `nickname: 'כינוי'`, `save: 'שמור'`
- `GoldButton({title, onPress, disabled?, subtitle?})` draws the gold gradient with navy text `#0b1f4d`. When disabled, opacity is 0.4.
- `DiamondCounter({value})` is a pill with "💎 {value}".

- [ ] **Step 1: Scaffold and install.** Run `npx expo install expo-secure-store expo-linear-gradient react-native-svg expo-localization @expo-google-fonts/heebo expo-font` and `npm i -D jest-expo @testing-library/react-native`.
- [ ] **Step 2: Write the failing test.** `GoldButton` renders its title, calls `onPress` on press, and does not call it when `disabled`.
- [ ] **Step 3: Run** `npx jest`.
  Expected: FAIL.
- [ ] **Step 4: Implement** the theme, strings, both components and the layout.
- [ ] **Step 5: Run** `npx jest`.
  Expected: PASS. Then run `npx expo start`, open the app in Expo Go on the phone, and check that the text is right-aligned and in Heebo on the navy gradient.
- [ ] **Step 6: Commit** with `feat(client): Expo scaffold, royal-gold theme, RTL`.

### Task 13: API client + guest session

**Files:**
- Create: `client/src/api/client.ts`, `client/src/api/session.ts`, `client/src/api/__tests__/client.test.ts`, `client/src/components/ErrorRetry.tsx`

**Interfaces:**
- `API_URL = process.env.EXPO_PUBLIC_API_URL` (put the LAN IP in `.env` for dev; production is `https://trivitop.onrender.com`).
- `class ApiError extends Error { status: number; code?: string; userMessage: string }`. Network failures and timeouts produce status 0 with `userMessage = strings.errorNetwork`. A 409 `not_enough_questions` produces `strings.notEnoughQuestions`.
- `request<T>(path, {method?, body?}) → Promise<T>`:
  - Adds the bearer token from session and uses a 60-second timeout (to cover a Render cold start).
  - Retries once on status 0 for GET only.
  - On 401 it clears the token, calls `ensureGuest()`, and retries once.
- `session.ts`:
  - `getToken()` / `setToken()` / `clearToken()` use `expo-secure-store` with the key `trivitop_token`.
  - `ensureGuest(): Promise<string>` returns the existing token, or calls `POST /api/auth/guest` and stores the result. Concurrent calls share one in-flight promise (no duplicate accounts).
- Typed API: `getMe()`, `updateMe({nickname?, avatar?})`, `getTopics()`, `getPath()`, `startQuiz(body)`, `answer(sessionId, questionId, answer|null)`, `finishQuiz(sessionId)`, `reportQuestion(id, reason)`. The types mirror the server responses from Tasks 3–8.
- `ErrorRetry({message, onRetry})` shows the message and a "נסה שוב" GoldButton.

- [ ] **Step 1: Write the failing tests**, with `global.fetch` and SecureStore mocked:
  - Two concurrent `ensureGuest()` calls produce exactly one POST to `/api/auth/guest`.
  - A fetch rejection produces an `ApiError` with status 0 and `userMessage 'אין חיבור לשרת'`.
  - A 401 causes one re-signup and a retry that succeeds.
  - A 409 `not_enough_questions` maps to the Hebrew message.
- [ ] **Step 2: Run** `npx jest`.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest`.
  Expected: PASS.
- [ ] **Step 5: Commit** with `feat(client): API client and guest session`.

### Task 14: Home screen with path map

**Files:**
- Create: `client/src/components/PathMap.tsx`, `client/src/components/__tests__/PathMap.test.tsx`
- Modify: `client/app/index.tsx`

**Interfaces:**
- `PathMap({levels, currentLevelId, onPressLevel})` is a vertical `ScrollView`, bottom to top: level 1 sits at the bottom, matching the mockup.
  - Nodes zigzag across 3 columns along an SVG dashed gold path.
  - Node states:
    - completed: navy with a gold border, a ✓ and its stars
    - current: a larger gold node with a glow, showing the level number
    - locked: transparent with 🔒
    - boss: 👑 instead of 🔒 or the number
  - A world banner ("עולם N") appears between every 20 levels.
  - On mount it auto-scrolls to `currentLevelId`.
  - Pressing a locked node does nothing.
- Home (`index.tsx`):
  - Top bar: DiamondCounter, the logo text "טריוויטופ" in the gold gradient, and a ⚙️ button that goes to `/profile`.
  - Below it, the PathMap.
  - The CTA is a GoldButton "▶ המשך · שלב {n} · {topic name or מיקס}". It starts a path quiz for the current level.
  - The secondary buttons: `משחק חופשי` goes to `/free-play`; `ראש בראש`, `גלגל מזל`, `מצב הפוך` and `חנות` are disabled with the subtitle "בקרוב".
  - The path and me are reloaded on screen focus.
  - On error, the screen shows `ErrorRetry`.

- [ ] **Step 1: Write the failing tests** with 25 levels (level 1 has 3★, level 2 is current, the rest locked):
  - `onPressLevel` fires for level 2.
  - It does not fire for level 5.
  - Level 20 renders "👑".
  - "עולם 2" is rendered.
- [ ] **Step 2: Run** `npx jest`.
  Expected: FAIL.
- [ ] **Step 3: Implement** `PathMap` and the home screen.
- [ ] **Step 4: Run** `npx jest`.
  Expected: PASS. Then check the screen in Expo Go against the local server: it matches mockup C and scrolls to the current level.
- [ ] **Step 5: Commit** with `feat(client): home screen with main path map`.

### Task 15: Quiz + result screens

**Files:**
- Create: `client/app/quiz/[sessionId].tsx`, `client/app/result.tsx`, `client/src/quiz/useQuiz.ts`, `client/src/quiz/__tests__/useQuiz.test.ts`

**Interfaces:**
- Navigation: `router.push({pathname: '/quiz/[sessionId]', params: {sessionId, data: JSON.stringify(startResponse)}})`, or keep the start response in a small in-memory store keyed by `sessionId`, whichever the implementer prefers.
- `useQuiz(startResponse)` → `{question, index, total, secondsLeft, state: 'answering'|'feedback'|'finishing'|'done', selected, result, choose(answer), timeout(), next()}`.
  - `choose` calls `answer()` and moves to `feedback`.
  - When the timer hits 0, `answer(null)` is called.
  - In `feedback`: the correct answer turns green, a wrong selection turns red, and the explanation is shown if present.
  - `next()` advances. After the last question it calls `finishQuiz` and sets `result`.
  - Double taps are ignored while a request is in flight.
- Quiz screen:
  - A progress bar ("{index+1}/{total}") and a circular timer.
  - The flag image (if `imageUrl`) on a white rounded card.
  - The question text, then 4 answer buttons.
  - In `feedback`, a "הבא" GoldButton and a small "דווח על שאלה" link, which reports with reason `wrong_answer` and shows a short confirmation.
- Result screen:
  - Stars (gold, animated pop-in with `Animated`).
  - "{correct}/{total}", "+{diamondsEarned} 💎" and "+{xpEarned} XP".
  - Buttons: "המשך" (home), "שחק שוב" (same mode and parameters).

- [ ] **Step 1: Write the failing tests** for `useQuiz`, with the api mocked and fake timers:
  - Choosing calls `answer` once even on a double tap.
  - After `secondsLeft` reaches 0, `answer(sessionId, qid, null)` is called.
  - `next()` after the 10th question calls `finishQuiz` once, and `state` becomes `done` with the result.
- [ ] **Step 2: Run** `npx jest`.
  Expected: FAIL.
- [ ] **Step 3: Implement** the hook and both screens.
- [ ] **Step 4: Run** `npx jest`.
  Expected: PASS. Then play one path level and one free-play quiz end to end in Expo Go, and confirm the diamonds update on the home screen afterwards.
- [ ] **Step 5: Commit** with `feat(client): quiz and result screens`.

### Task 16: Free play + profile

**Files:**
- Create: `client/app/free-play.tsx`, `client/app/profile.tsx`

**Interfaces:**
- Free play:
  - A grid of the topics from `getTopics()` (icon and name, 3 columns).
  - Then a difficulty segmented control: קל / בינוני / קשה.
  - Then a GoldButton "התחל" that calls `startQuiz({mode:'free', topicId, difficulty})` and navigates to the quiz.
  - A 409 shows the Hebrew message inline.
- Profile:
  - A nickname input and an avatar grid. The avatars are the same 12 emojis as the server's `AVATARS`; duplicate the list in `client/src/avatars.ts` with a comment pointing to `server/src/auth.js`.
  - "שמור" calls `updateMe`. A 400 shows "כינוי חייב להיות 2–16 תווים".
  - It shows the XP and the diamonds.

- [ ] **Step 1: Implement both screens.** These are thin over the tested API, so there is no unit test. Verify in Expo Go: start a free quiz in "דגלים / קל" and see flag images; change the nickname and avatar and see that they persist after restarting the app.
- [ ] **Step 2: Commit** with `feat(client): free play and profile`.

### Task 17: End-to-end check against production

- [ ] **Step 1: Point the client at production.** Set `EXPO_PUBLIC_API_URL=https://trivitop.onrender.com` and restart Expo.
- [ ] **Step 2: Test a fresh install.** On the phone, delete the Expo Go app data, open the app and play level 1.
  Expected: a guest is created with 💎100, level 2 unlocks after ≥6 correct, and the diamonds increase.
- [ ] **Step 3: Test with the server asleep.** Stop the UptimeRobot monitor for 20 minutes, then open the app.
  Expected: the app waits (up to the 60-second timeout) and loads, or shows "אין חיבור לשרת" with "נסה שוב" that works. Re-enable the monitor afterwards.
- [ ] **Step 4: Check for repeats.** Play a free-play topic 3 times and confirm no question repeats while unseen ones remain (spot-check through SQL on `user_seen_questions`).
- [ ] **Step 5: Push and report** to the user what works, plus anything that failed, with output.
