-- Head-to-head duels (live rooms). Coins are charged when a duel starts; an 'active' duel found on boot
-- (server restarted mid-game) is cancelled and its entries refunded.
CREATE TABLE duels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id int REFERENCES topics(id),
  reverse boolean NOT NULL DEFAULT false,
  invite_code text,
  player_a int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  player_b int REFERENCES users(id) ON DELETE CASCADE,
  bot_name text,
  entry int NOT NULL,
  question_ids int[] NOT NULL,
  scores int[] NOT NULL DEFAULT '{0,0}',
  winner int REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'finished', 'cancelled')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX duels_active ON duels (status) WHERE status = 'active';

-- Daily coin refill (once a day, up to coin_refill_to).
ALTER TABLE users ADD COLUMN last_coin_refill date;

ALTER TABLE ad_rewards DROP CONSTRAINT ad_rewards_purpose_check;
ALTER TABLE ad_rewards ADD CONSTRAINT ad_rewards_purpose_check
  CHECK (purpose IN ('hint', 'skip', 'reveal', 'wheel', 'diamonds', 'duel_entry', 'revive', 'free_game', 'coins'));
