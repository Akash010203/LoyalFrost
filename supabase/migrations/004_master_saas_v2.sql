-- =========================================================================
-- Migration 004: LoyalFrost Master v2
--   - Clerk Auth (1 unique email = 1 store owner lead)
--   - Unique per-store QR token & dedicated shop WhatsApp sender number
--   - Mutually exclusive capture_mode ('qr_scan' OR 'cashier_manual')
--   - Custom discount outcomes ("Better Luck Next Time", 5%, etc.) + 95/5 jackpot + daily cap
--   - 10-minute QR coupon expiry & strict store-scoped redemption
--   - Subscription end date, 2-day WhatsApp alert, once-per-day renewal popup
--   - 1-Day Free Trial Demo stores
-- =========================================================================

DO $$ BEGIN
  CREATE TYPE capture_mode_enum AS ENUM ('qr_scan', 'cashier_manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE discount_mode_enum AS ENUM ('weighted_default', 'custom_outcomes');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS clerk_user_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS owner_email TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS owner_phone_e164 TEXT,
  ADD COLUMN IF NOT EXISTS unique_qr_token TEXT UNIQUE DEFAULT encode(extensions.gen_random_bytes(12), 'hex'),
  ADD COLUMN IF NOT EXISTS whatsapp_sender_phone TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id TEXT,
  ADD COLUMN IF NOT EXISTS capture_mode capture_mode_enum NOT NULL DEFAULT 'qr_scan',
  ADD COLUMN IF NOT EXISTS discount_mode discount_mode_enum NOT NULL DEFAULT 'weighted_default',
  ADD COLUMN IF NOT EXISTS custom_reward_slots JSONB NOT NULL DEFAULT '[
    {"label":"Better Luck Next Time","discount_percent":0,"weight":30,"is_jackpot":false,"is_better_luck":true},
    {"label":"5% OFF","discount_percent":5,"weight":50,"is_jackpot":false,"is_better_luck":false},
    {"label":"8% OFF","discount_percent":8,"weight":15,"is_jackpot":false,"is_better_luck":false},
    {"label":"15% Jackpot","discount_percent":15,"weight":5,"is_jackpot":true,"is_better_luck":false}
  ]'::jsonb,
  ADD COLUMN IF NOT EXISTS daily_jackpot_limit INTEGER NOT NULL DEFAULT 1 CHECK (daily_jackpot_limit >= 0 AND daily_jackpot_limit <= 50),
  ADD COLUMN IF NOT EXISTS coupon_expiry_minutes INTEGER NOT NULL DEFAULT 10 CHECK (coupon_expiry_minutes >= 5 AND coupon_expiry_minutes <= 1440),
  ADD COLUMN IF NOT EXISTS subscription_end_date DATE,
  ADD COLUMN IF NOT EXISTS subscription_alert_sent_for DATE,
  ADD COLUMN IF NOT EXISTS last_renewal_popup_date DATE,
  ADD COLUMN IF NOT EXISTS is_trial_demo BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS trial_expires_at TIMESTAMPTZ;

-- Default safe_weight updated to 95% safe / 5% jackpot
ALTER TABLE public.stores ALTER COLUMN safe_weight SET DEFAULT 0.95;

-- Allow manual retention days from 1 to 365
ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_reminder_interval_days_check;
ALTER TABLE public.stores ADD CONSTRAINT stores_reminder_interval_days_check
  CHECK (reminder_interval_days >= 1 AND reminder_interval_days <= 365);

ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_inactivity_trigger_days_check;
ALTER TABLE public.stores ADD CONSTRAINT stores_inactivity_trigger_days_check
  CHECK (inactivity_trigger_days >= 1 AND inactivity_trigger_days <= 365);

-- Allow 0% discount for "Better Luck Next Time" records & cashier_manual coupon issuer
ALTER TABLE public.coupons DROP CONSTRAINT IF EXISTS coupons_discount_percent_check;
ALTER TABLE public.coupons ADD CONSTRAINT coupons_discount_percent_check
  CHECK (discount_percent IS NULL OR (discount_percent >= 0 AND discount_percent <= 95));

ALTER TABLE public.coupons DROP CONSTRAINT IF EXISTS coupons_issued_by_check;
ALTER TABLE public.coupons ADD CONSTRAINT coupons_issued_by_check
  CHECK (issued_by IN ('system_auto', 'owner_manual', 'cashier_manual'));

-- Track media image URLs on manual dispatches & AI campaigns
ALTER TABLE public.manual_dispatches
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS ai_enhanced BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.ai_campaigns
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Sync phone_id <-> phone_number_id where one was populated
UPDATE public.stores
SET whatsapp_phone_number_id = whatsapp_phone_id
WHERE whatsapp_phone_number_id IS NULL AND whatsapp_phone_id IS NOT NULL;

UPDATE public.stores
SET whatsapp_phone_id = whatsapp_phone_number_id
WHERE whatsapp_phone_id IS NULL AND whatsapp_phone_number_id IS NOT NULL;

-- Ensure every existing store has a unique QR token
UPDATE public.stores SET unique_qr_token = encode(extensions.gen_random_bytes(12), 'hex') WHERE unique_qr_token IS NULL;

CREATE INDEX IF NOT EXISTS idx_stores_clerk_user ON public.stores(clerk_user_id);
CREATE INDEX IF NOT EXISTS idx_stores_owner_email ON public.stores(owner_email);
CREATE INDEX IF NOT EXISTS idx_stores_qr_token ON public.stores(unique_qr_token);
CREATE INDEX IF NOT EXISTS idx_stores_sub_end ON public.stores(subscription_end_date);
