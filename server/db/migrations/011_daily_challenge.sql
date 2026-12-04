-- Daily challenge: 10 mixed-topic questions once a day, with a streak of passed days.
ALTER TABLE quiz_sessions DROP CONSTRAINT quiz_sessions_mode_check;
ALTER TABLE quiz_sessions ADD CONSTRAINT quiz_sessions_mode_check CHECK (mode IN ('path', 'free', 'master', 'daily'));
ALTER TABLE users ADD COLUMN challenge_streak int NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN last_challenge_pass date;
CREATE INDEX quiz_sessions_daily_idx ON quiz_sessions (user_id, started_at) WHERE mode = 'daily';
-- Coin packs are sold in the store too (the config row overrides code defaults, so update it here).
UPDATE config SET value = value || '{"coins_small":{"coins":300},"coins_large":{"coins":1000}}'::jsonb WHERE key = 'products';
