-- Second currency (coins 🪙): duel entries, earned from the wheel / ads / wins. Every player starts with 100.
ALTER TABLE users ADD COLUMN coins int NOT NULL DEFAULT 0 CHECK (coins >= 0);

CREATE TABLE coin_transactions (
  id serial PRIMARY KEY,
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta int NOT NULL,
  reason text NOT NULL,
  ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO coin_transactions (user_id, delta, reason) SELECT id, 100, 'signup' FROM users;
UPDATE users SET coins = 100;

-- Existing deployments keep their old wheel table; add coin prizes (weights still sum to 100).
UPDATE config SET value = '[
  {"type":"diamonds","amount":5,"weight":25},
  {"type":"coins","amount":20,"weight":15},
  {"type":"diamonds","amount":10,"weight":20},
  {"type":"hint","amount":1,"weight":12},
  {"type":"diamonds","amount":20,"weight":12},
  {"type":"coins","amount":50,"weight":5},
  {"type":"double_xp","minutes":60,"weight":8},
  {"type":"diamonds","amount":50,"weight":2},
  {"type":"diamonds","amount":100,"weight":1}
]' WHERE key = 'wheel_prizes';
