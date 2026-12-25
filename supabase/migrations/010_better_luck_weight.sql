-- Configurable Better Luck Next Time probability for Option 1 (default 60% Better Luck / 35% Safe / 5% Jackpot)
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS better_luck_weight NUMERIC(4, 3) NOT NULL DEFAULT 0.600
    CHECK (better_luck_weight >= 0 AND better_luck_weight <= 0.90);
