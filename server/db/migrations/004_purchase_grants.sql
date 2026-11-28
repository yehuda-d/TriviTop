-- Which accounts received a non-consumable (no_ads) from a purchase token; caps sharing of one token.
CREATE TABLE purchase_grants (
  purchase_token text NOT NULL,
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (purchase_token, user_id)
);
