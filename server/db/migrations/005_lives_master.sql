-- 15 questions x 20s (existing deployments keep old config rows, so update them explicitly)
UPDATE config SET value = '15' WHERE key = 'quiz_length';
UPDATE config SET value = '20' WHERE key = 'question_seconds';

ALTER TABLE quiz_sessions DROP CONSTRAINT quiz_sessions_mode_check;
ALTER TABLE quiz_sessions ADD CONSTRAINT quiz_sessions_mode_check CHECK (mode IN ('path', 'free', 'master'));
ALTER TABLE quiz_sessions
  ADD COLUMN lives smallint NOT NULL DEFAULT 3,
  ADD COLUMN failed boolean NOT NULL DEFAULT false,
  ADD COLUMN revived boolean NOT NULL DEFAULT false;

ALTER TABLE user_level_progress ADD COLUMN master_done boolean NOT NULL DEFAULT false;

ALTER TABLE ad_rewards DROP CONSTRAINT ad_rewards_purpose_check;
ALTER TABLE ad_rewards ADD CONSTRAINT ad_rewards_purpose_check
  CHECK (purpose IN ('hint', 'skip', 'reveal', 'wheel', 'diamonds', 'duel_entry', 'revive'));
