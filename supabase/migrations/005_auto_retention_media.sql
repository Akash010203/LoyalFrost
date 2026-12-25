-- =========================================================================
-- Migration 005: Automatic AI Retention Controls, Custom Odds Link & Media
-- =========================================================================

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS auto_birthday_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS auto_inactivity_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS auto_expiry_nudge_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS auto_include_discount BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS auto_link_custom_odds BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS auto_birthday_image_url TEXT,
  ADD COLUMN IF NOT EXISTS auto_reminder_image_url TEXT;
