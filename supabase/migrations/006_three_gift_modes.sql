-- =========================================================================
-- Migration 006: 3 Admin-Enabled Gift/Reward Modes + Next-Visit Gift Pass
-- =========================================================================

DO $$ BEGIN
  CREATE TYPE gift_reward_mode_enum AS ENUM (
    'better_luck_next_visit',
    'weighted_custom',
    'standard_current'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS gift_reward_mode gift_reward_mode_enum NOT NULL DEFAULT 'weighted_custom',
  ADD COLUMN IF NOT EXISTS next_visit_reward_percent INTEGER NOT NULL DEFAULT 8
    CHECK (next_visit_reward_percent >= 1 AND next_visit_reward_percent <= 95);

ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS valid_from TIMESTAMPTZ NOT NULL DEFAULT now();
