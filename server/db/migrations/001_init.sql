CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE users (
  id serial PRIMARY KEY,
  token_hash text UNIQUE NOT NULL,
  google_id text UNIQUE,
  nickname text NOT NULL,
  avatar text NOT NULL DEFAULT '🦁',
  diamonds int NOT NULL DEFAULT 0 CHECK (diamonds >= 0),
  xp int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE topics (
  id serial PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name_he text NOT NULL,
  icon text NOT NULL,
  sort int NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE questions (
  id serial PRIMARY KEY,
  topic_id int NOT NULL REFERENCES topics(id),
  language text NOT NULL DEFAULT 'he',
  difficulty smallint NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  text text NOT NULL,
  correct_answer text NOT NULL,
  wrong_answers jsonb NOT NULL,
  explanation text,
  image_url text,
  source text NOT NULL CHECK (source IN ('llm', 'generated', 'manual')),
  text_hash text UNIQUE NOT NULL,
  reports_count int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX questions_pick_idx ON questions (topic_id, difficulty, is_active);
CREATE INDEX questions_text_trgm_idx ON questions USING gin (text gin_trgm_ops);

CREATE TABLE user_seen_questions (
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id int NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, question_id)
);

CREATE TABLE path_levels (
  id serial PRIMARY KEY,
  world smallint NOT NULL,
  idx smallint NOT NULL CHECK (idx BETWEEN 1 AND 20),
  topic_id int REFERENCES topics(id),
  difficulty_mix jsonb NOT NULL,
  is_reverse boolean NOT NULL DEFAULT false,
  is_boss boolean NOT NULL DEFAULT false,
  UNIQUE (world, idx)
);

CREATE TABLE user_level_progress (
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level_id int NOT NULL REFERENCES path_levels(id) ON DELETE CASCADE,
  stars smallint NOT NULL DEFAULT 0,
  best_score smallint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, level_id)
);

CREATE TABLE quiz_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('path', 'free')),
  level_id int REFERENCES path_levels(id),
  topic_id int REFERENCES topics(id),
  difficulty smallint,
  question_ids int[] NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}',
  result jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE TABLE diamond_transactions (
  id serial PRIMARY KEY,
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta int NOT NULL,
  reason text NOT NULL,
  ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE config (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE question_reports (
  id serial PRIMARY KEY,
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id int NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
