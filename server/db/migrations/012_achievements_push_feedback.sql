-- v6: achievements, push notifications (duel invites to past opponents), in-app feedback.

-- Counters the achievements read.
ALTER TABLE users ADD COLUMN correct_answers int NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN best_challenge_streak int NOT NULL DEFAULT 0;

-- Backfill from what the quizzes already stored (duel answers were never kept per user).
UPDATE users u SET correct_answers = c.n
FROM (
  SELECT s.user_id, count(*)::int AS n
  FROM quiz_sessions s, jsonb_each(s.answers) a
  WHERE (a.value->>'correct')::boolean
  GROUP BY s.user_id
) c
WHERE c.user_id = u.id;
UPDATE users SET best_challenge_streak = challenge_streak;

CREATE TABLE user_achievements (
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key text NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

-- Expo push tokens; a token moves to whichever user signed in on that device last.
CREATE TABLE push_tokens (
  token text PRIMARY KEY,
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_tokens_user ON push_tokens (user_id);

-- Duel invites sent by push, for rate limiting.
CREATE TABLE duel_pushes (
  id serial PRIMARY KEY,
  from_user int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX duel_pushes_from ON duel_pushes (from_user, created_at);
CREATE INDEX duel_pushes_to ON duel_pushes (to_user, created_at);

CREATE INDEX duels_player_a ON duels (player_a, finished_at);
CREATE INDEX duels_player_b ON duels (player_b, finished_at);

CREATE TABLE feedback (
  id serial PRIMARY KEY,
  user_id int REFERENCES users(id) ON DELETE SET NULL,
  message text NOT NULL,
  app_version text,
  device text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX feedback_user ON feedback (user_id, created_at);
