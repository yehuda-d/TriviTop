-- Special topics (spec §19): fan and niche topics a player unlocks once with diamonds.
-- They stay out of the level path and out of mixed-topic games (daily challenge).
ALTER TABLE topics ADD COLUMN is_special boolean NOT NULL DEFAULT false;
-- What the question generator is told the topic is about, when the display name alone is ambiguous
-- ("חברים" is also just "friends").
ALTER TABLE topics ADD COLUMN prompt_name text;

CREATE TABLE user_topics (
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id int NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, topic_id)
);
-- The special topics themselves are in db/seeds/topics.sql.
