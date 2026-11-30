-- Reverse mode ("pick the wrong answer"): the session remembers which wrong answer it showed per question.
ALTER TABLE quiz_sessions
  ADD COLUMN reverse boolean NOT NULL DEFAULT false,
  ADD COLUMN reverse_wrong jsonb NOT NULL DEFAULT '{}';

-- Separate personal bests for reverse free play.
ALTER TABLE free_bests ADD COLUMN reverse boolean NOT NULL DEFAULT false;
ALTER TABLE free_bests DROP CONSTRAINT free_bests_pkey;
ALTER TABLE free_bests ADD PRIMARY KEY (user_id, topic_id, reverse);

-- Every 5th path level (except the boss) is a reverse level.
UPDATE path_levels SET is_reverse = (idx % 5 = 0 AND NOT is_boss);

-- Weekly leaderboard: points (XP) per Israel week, starting Sunday.
CREATE TABLE weekly_points (
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  points int NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, week_start)
);
CREATE INDEX weekly_points_week ON weekly_points (week_start, points DESC);
CREATE INDEX users_xp ON users (xp DESC) WHERE xp > 0;
