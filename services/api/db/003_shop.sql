-- Reward shop: items bought with coins (1 XP earned = 1 coin) and what is equipped. Idempotent.

-- price is stored per purchase, so the coin balance stays right even if a
-- catalogue price changes later.
CREATE TABLE IF NOT EXISTS user_purchases (
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id       TEXT NOT NULL,
  price         INT NOT NULL CHECK (price >= 0),
  purchased_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS user_loadout (
  user_id  UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme    TEXT NOT NULL,
  frame    TEXT NOT NULL
);
