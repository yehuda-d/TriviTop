ALTER TABLE users
  ADD COLUMN daily_streak int NOT NULL DEFAULT 0,
  ADD COLUMN last_daily_claim date,
  ADD COLUMN free_hints int NOT NULL DEFAULT 0 CHECK (free_hints >= 0),
  ADD COLUMN double_xp_until timestamptz,
  ADD COLUMN no_ads boolean NOT NULL DEFAULT false,
  ADD COLUMN quizzes_since_ad int NOT NULL DEFAULT 0,
  ADD COLUMN last_interstitial_at timestamptz;

ALTER TABLE quiz_sessions
  ADD COLUMN hints_used int NOT NULL DEFAULT 0,
  ADD COLUMN skips_used int NOT NULL DEFAULT 0,
  ADD COLUMN reveals_used int NOT NULL DEFAULT 0,
  ADD COLUMN helper_log jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN hinted jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN revealed int[] NOT NULL DEFAULT '{}';

CREATE TABLE ad_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('hint', 'skip', 'reveal', 'wheel', 'diamonds', 'duel_entry')),
  ref text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'granted', 'consumed')),
  ssv_transaction_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  granted_at timestamptz,
  consumed_at timestamptz
);
CREATE INDEX ad_rewards_user_day_idx ON ad_rewards (user_id, created_at);

CREATE TABLE wheel_spins (
  id serial PRIMARY KEY,
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('free', 'ad')),
  prize jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wheel_spins_user_day_idx ON wheel_spins (user_id, created_at);

CREATE TABLE purchases (
  id serial PRIMARY KEY,
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  purchase_token text UNIQUE NOT NULL,
  order_id text,
  kind text NOT NULL CHECK (kind IN ('consumable', 'non_consumable')),
  created_at timestamptz NOT NULL DEFAULT now()
);
