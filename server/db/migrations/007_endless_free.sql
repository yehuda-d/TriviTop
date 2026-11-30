-- Endless free play: no lives, no question limit; streak rewards, personal best per topic,
-- 5 free games a day and more games unlocked by a rewarded ad.
ALTER TABLE quiz_sessions
  ADD COLUMN streak smallint NOT NULL DEFAULT 0,
  ADD COLUMN best_streak smallint NOT NULL DEFAULT 0,
  ADD COLUMN earned_diamonds int NOT NULL DEFAULT 0,
  ADD COLUMN earned_xp int NOT NULL DEFAULT 0,
  ADD COLUMN prev_best int NOT NULL DEFAULT 0;

CREATE INDEX quiz_sessions_user_mode_started ON quiz_sessions (user_id, mode, started_at);

CREATE TABLE free_bests (
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id int NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  best_streak int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, topic_id)
);

ALTER TABLE ad_rewards DROP CONSTRAINT ad_rewards_purpose_check;
ALTER TABLE ad_rewards ADD CONSTRAINT ad_rewards_purpose_check
  CHECK (purpose IN ('hint', 'skip', 'reveal', 'wheel', 'diamonds', 'duel_entry', 'revive', 'free_game'));

DELETE FROM config WHERE key IN ('free_xp_per_correct', 'free_diamonds_per_correct');
