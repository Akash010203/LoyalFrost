-- ============================================================================
-- Migration 002: Smart Automatic AI Messaging, Anti-Spam & Manual Gift Cards
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTEND STORES WITH SMART AUTOMATION & ANTI-SPAM CONTROLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.stores
    ADD COLUMN IF NOT EXISTS auto_retention_enabled boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS inactivity_trigger_days integer NOT NULL DEFAULT 30
        CHECK (inactivity_trigger_days >= 5 AND inactivity_trigger_days <= 365),
    ADD COLUMN IF NOT EXISTS max_auto_messages_per_month integer NOT NULL DEFAULT 1
        CHECK (max_auto_messages_per_month >= 1 AND max_auto_messages_per_month <= 4),
    ADD COLUMN IF NOT EXISTS min_days_between_any_promo integer NOT NULL DEFAULT 14
        CHECK (min_days_between_any_promo >= 3 AND min_days_between_any_promo <= 90),
    ADD COLUMN IF NOT EXISTS quiet_hours_start integer NOT NULL DEFAULT 21
        CHECK (quiet_hours_start >= 0 AND quiet_hours_start <= 23),
    ADD COLUMN IF NOT EXISTS quiet_hours_end integer NOT NULL DEFAULT 9
        CHECK (quiet_hours_end >= 0 AND quiet_hours_end <= 23),
    ADD COLUMN IF NOT EXISTS ai_brand_voice text NOT NULL DEFAULT 'warm, friendly, concise, local Indian hospitality';

-- Keep inactivity_trigger_days synced with seeded reminder_interval_days
UPDATE public.stores
SET inactivity_trigger_days = reminder_interval_days
WHERE inactivity_trigger_days = 30 AND reminder_interval_days <> 30;

-- ----------------------------------------------------------------------------
-- 2. EXTEND COUPONS FOR PERCENT DISCOUNTS, FLAT GIFT CARDS & FREEBIE PERKS
-- ----------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE reward_type_enum AS ENUM (
        'percent_discount',
        'flat_gift_card',
        'freebie_item'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.coupons
    ADD COLUMN IF NOT EXISTS reward_type reward_type_enum NOT NULL DEFAULT 'percent_discount',
    ADD COLUMN IF NOT EXISTS flat_amount_inr integer CHECK (flat_amount_inr IS NULL OR flat_amount_inr >= 10),
    ADD COLUMN IF NOT EXISTS min_bill_inr integer NOT NULL DEFAULT 0 CHECK (min_bill_inr >= 0),
    ADD COLUMN IF NOT EXISTS freebie_label text,
    ADD COLUMN IF NOT EXISTS personal_note text,
    ADD COLUMN IF NOT EXISTS issued_by text NOT NULL DEFAULT 'system_auto'
        CHECK (issued_by IN ('system_auto', 'owner_manual'));

ALTER TABLE public.coupons
    ALTER COLUMN discount_percent DROP NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. CREATE MANUAL DISPATCHES TABLE (OWNER STUDIO AUDIT & REDEMPTION TRACKING)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.manual_dispatches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    message_type text NOT NULL CHECK (
        message_type IN (
            'gift_card',
            'discount_offer',
            'freebie_perk',
            'new_arrival',
            'festival_greeting',
            'vip_invite',
            'custom_announcement'
        )
    ),
    target_mode text NOT NULL CHECK (
        target_mode IN ('single_customer', 'segment', 'all_opted_in')
    ),
    target_segment text CHECK (
        target_segment IS NULL OR target_segment IN (
            'inactive_7d',
            'inactive_30d',
            'inactive_90d',
            'vip_3plus_visits',
            'new_1_visit',
            'birthdays_this_month'
        )
    ),
    target_customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
    master_template_name text NOT NULL,
    message_headline text NOT NULL,
    custom_body_note text NOT NULL,
    reward_config jsonb,
    eligible_count integer NOT NULL DEFAULT 0,
    skipped_antispam_count integer NOT NULL DEFAULT 0,
    sent_count integer NOT NULL DEFAULT 0,
    estimated_cost_inr numeric(8, 2) NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_manual_dispatches_store ON public.manual_dispatches (store_id, created_at DESC);

-- Link optional manual_dispatch_id onto coupons & message_logs for redemption attribution
ALTER TABLE public.coupons
    ADD COLUMN IF NOT EXISTS manual_dispatch_id uuid REFERENCES public.manual_dispatches(id) ON DELETE SET NULL;

ALTER TABLE public.message_logs
    ADD COLUMN IF NOT EXISTS manual_dispatch_id uuid REFERENCES public.manual_dispatches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_coupons_manual_dispatch ON public.coupons (manual_dispatch_id) WHERE manual_dispatch_id IS NOT NULL;

-- RLS on manual_dispatches
ALTER TABLE public.manual_dispatches ENABLE ROW LEVEL SECURITY;

CREATE POLICY manual_dispatches_owner_all ON public.manual_dispatches
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = manual_dispatches.store_id AND s.owner_user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = manual_dispatches.store_id AND s.owner_user_id = auth.uid()
        )
    );

-- ----------------------------------------------------------------------------
-- 4. TRACK TEMPLATE ROTATION & 30-DAY AUTO COUNTS ON CUSTOMERS
-- ----------------------------------------------------------------------------
ALTER TABLE public.customers
    ADD COLUMN IF NOT EXISTS last_auto_template_variant integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS auto_messages_sent_30d integer NOT NULL DEFAULT 0;
