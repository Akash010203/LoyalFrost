-- ============================================================================
-- Migration 001: Multi-Tenant QR-to-WhatsApp Loyalty & Weighted Rewards SaaS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. ENUMS
-- ----------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE business_type_enum AS ENUM (
        'cafe',
        'restaurant',
        'optical',
        'mobile_shop',
        'salon',
        'gym',
        'bakery',
        'boutique',
        'clinic',
        'other'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE trigger_type_enum AS ENUM (
        'welcome',
        'birthday',
        'inactive_reminder',
        'festival_campaign',
        'expiry_reminder'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE message_status_enum AS ENUM (
        'queued',
        'sent',
        'delivered',
        'read',
        'failed',
        'demo_simulated'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE campaign_status_enum AS ENUM (
        'draft',
        'submitted_to_meta',
        'approved',
        'sent'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. TABLES
-- ----------------------------------------------------------------------------

-- 2.1 Stores (Multi-Tenant Local Businesses)
CREATE TABLE IF NOT EXISTS public.stores (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    business_type business_type_enum NOT NULL DEFAULT 'cafe',
    logo_url text,
    brand_color text NOT NULL DEFAULT '#0B7CFF',
    city text,
    address text,
    google_review_url text,
    offer_headline text NOT NULL DEFAULT 'Scan & Unlock Up to 20% OFF Today',
    offer_subtext text NOT NULL DEFAULT 'Enter your WhatsApp number to reveal your instant weighted reward.',
    min_discount integer NOT NULL DEFAULT 1 CHECK (min_discount >= 1 AND min_discount <= 95),
    max_discount integer NOT NULL DEFAULT 20 CHECK (max_discount >= 1 AND max_discount <= 95),
    safe_cap integer NOT NULL DEFAULT 10 CHECK (safe_cap >= 1 AND safe_cap <= 95),
    safe_weight numeric(4, 3) NOT NULL DEFAULT 0.850 CHECK (safe_weight > 0 AND safe_weight <= 1),
    coupon_validity_days integer NOT NULL DEFAULT 14 CHECK (coupon_validity_days >= 1 AND coupon_validity_days <= 365),
    reminder_interval_days integer NOT NULL DEFAULT 30 CHECK (reminder_interval_days >= 5 AND reminder_interval_days <= 365),
    birthday_advance_days integer NOT NULL DEFAULT 2 CHECK (birthday_advance_days >= 0 AND birthday_advance_days <= 14),
    avg_bill_value_inr integer NOT NULL DEFAULT 500 CHECK (avg_bill_value_inr >= 50),
    monthly_message_cap integer NOT NULL DEFAULT 500 CHECK (monthly_message_cap >= 10),
    cashier_pin_hash text NOT NULL,
    whatsapp_phone_id text,
    whatsapp_waba_id text,
    whatsapp_access_token text,
    is_demo_mode boolean NOT NULL DEFAULT true,
    is_active boolean NOT NULL DEFAULT true,
    owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_discount_bounds CHECK (min_discount <= safe_cap AND safe_cap <= max_discount)
);

-- 2.2 Customers (Scoped per Store)
CREATE TABLE IF NOT EXISTS public.customers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    name text NOT NULL,
    phone text NOT NULL,
    birth_day integer CHECK (birth_day >= 1 AND birth_day <= 31),
    birth_month integer CHECK (birth_month >= 1 AND birth_month <= 12),
    visit_count integer NOT NULL DEFAULT 1 CHECK (visit_count >= 1),
    last_visit_at timestamptz NOT NULL DEFAULT now(),
    last_promo_sent_at timestamptz,
    opted_in boolean NOT NULL DEFAULT true,
    opted_out_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_customers_store_phone UNIQUE (store_id, phone)
);

-- 2.3 Coupons
CREATE TABLE IF NOT EXISTS public.coupons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
    code text NOT NULL UNIQUE,
    discount_percent integer CHECK (discount_percent >= 1 AND discount_percent <= 95),
    is_jackpot boolean NOT NULL DEFAULT false,
    trigger_type trigger_type_enum NOT NULL DEFAULT 'welcome',
    expires_at timestamptz NOT NULL,
    is_redeemed boolean NOT NULL DEFAULT false,
    redeemed_at timestamptz,
    bill_amount_inr numeric(10, 2),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 2.4 Message Logs (WhatsApp Cloud API & Demo Simulations)
CREATE TABLE IF NOT EXISTS public.message_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
    coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
    template_name text NOT NULL,
    message_category text NOT NULL DEFAULT 'marketing' CHECK (message_category IN ('marketing', 'utility', 'service')),
    trigger_type trigger_type_enum NOT NULL,
    rendered_preview text NOT NULL,
    status message_status_enum NOT NULL DEFAULT 'queued',
    meta_message_id text,
    error_message text,
    estimated_cost_inr numeric(8, 2) NOT NULL DEFAULT 1.02,
    sent_at timestamptz NOT NULL DEFAULT now()
);

-- 2.5 AI Campaigns
CREATE TABLE IF NOT EXISTS public.ai_campaigns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    occasion text NOT NULL,
    meta_template_name text NOT NULL,
    generated_body text NOT NULL,
    discount_enabled boolean NOT NULL DEFAULT true,
    status campaign_status_enum NOT NULL DEFAULT 'draft',
    recipient_count integer NOT NULL DEFAULT 0,
    sent_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 2.6 Agency Super Admins
CREATE TABLE IF NOT EXISTS public.admin_users (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role text NOT NULL DEFAULT 'super_admin'
);

-- ----------------------------------------------------------------------------
-- 3. INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_stores_slug ON public.stores (slug);
CREATE INDEX IF NOT EXISTS idx_stores_owner ON public.stores (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_stores_active ON public.stores (is_active);

CREATE INDEX IF NOT EXISTS idx_customers_store_birthday ON public.customers (store_id, birth_month, birth_day);
CREATE INDEX IF NOT EXISTS idx_customers_store_last_visit ON public.customers (store_id, last_visit_at);
CREATE INDEX IF NOT EXISTS idx_customers_store_phone ON public.customers (store_id, phone);

CREATE INDEX IF NOT EXISTS idx_coupons_store_code ON public.coupons (store_id, code);
CREATE INDEX IF NOT EXISTS idx_coupons_customer_trigger ON public.coupons (store_id, customer_id, trigger_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupons_expiry_unredeemed ON public.coupons (store_id, expires_at) WHERE is_redeemed = false;

CREATE INDEX IF NOT EXISTS idx_message_logs_store_sent ON public.message_logs (store_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_message_logs_customer_sent ON public.message_logs (store_id, customer_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_message_logs_meta_id ON public.message_logs (meta_message_id);

CREATE INDEX IF NOT EXISTS idx_ai_campaigns_store ON public.ai_campaigns (store_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. UPDATED_AT TRIGGER
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_stores_updated_at ON public.stores;
CREATE TRIGGER trg_stores_updated_at
BEFORE UPDATE ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS)
-- Public users have ZERO direct table access; all public actions go via FastAPI.
-- Store owners can read/write only rows belonging to their own stores.
-- ----------------------------------------------------------------------------
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Stores policies
CREATE POLICY stores_owner_select ON public.stores
    FOR SELECT USING (auth.uid() = owner_user_id);

CREATE POLICY stores_owner_update ON public.stores
    FOR UPDATE USING (auth.uid() = owner_user_id)
    WITH CHECK (auth.uid() = owner_user_id);

-- Customers policies
CREATE POLICY customers_owner_all ON public.customers
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = customers.store_id AND s.owner_user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = customers.store_id AND s.owner_user_id = auth.uid()
        )
    );

-- Coupons policies
CREATE POLICY coupons_owner_all ON public.coupons
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = coupons.store_id AND s.owner_user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = coupons.store_id AND s.owner_user_id = auth.uid()
        )
    );

-- Message logs policies
CREATE POLICY message_logs_owner_select ON public.message_logs
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = message_logs.store_id AND s.owner_user_id = auth.uid()
        )
    );

-- AI campaigns policies
CREATE POLICY ai_campaigns_owner_all ON public.ai_campaigns
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = ai_campaigns.store_id AND s.owner_user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = ai_campaigns.store_id AND s.owner_user_id = auth.uid()
        )
    );

-- Admin users policy (self read)
CREATE POLICY admin_users_self_select ON public.admin_users
    FOR SELECT USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6. SEED 3 DEMO STORES (cashier_pin = '1234' hashed via pgcrypto bcrypt)
-- ----------------------------------------------------------------------------
INSERT INTO public.stores (
    slug,
    name,
    business_type,
    brand_color,
    city,
    address,
    google_review_url,
    offer_headline,
    offer_subtext,
    min_discount,
    max_discount,
    safe_cap,
    safe_weight,
    coupon_validity_days,
    reminder_interval_days,
    birthday_advance_days,
    avg_bill_value_inr,
    monthly_message_cap,
    cashier_pin_hash,
    is_demo_mode,
    is_active
)
VALUES
    (
        'brewhouse-cafe',
        'Brewhouse Artisan Cafe',
        'cafe',
        '#0B7CFF',
        'Bengaluru',
        '12th Main, Indiranagar, Bengaluru',
        'https://g.page/r/brewhouse-cafe-demo/review',
        'Scratch & Win Up to 20% OFF Your Brew',
        'Unlock an instant WhatsApp reward for your next coffee & croissant visit.',
        1,
        20,
        10,
        0.850,
        14,
        30,
        2,
        450,
        1000,
        extensions.crypt('1234', extensions.gen_salt('bf', 10)),
        true,
        true
    ),
    (
        'clarity-lens-hub',
        'Clarity Lens Hub',
        'optical',
        '#0B7CFF',
        'Mumbai',
        'Linking Road, Bandra West, Mumbai',
        'https://g.page/r/clarity-lens-hub-demo/review',
        'Unlock 5% to 20% OFF Eyewear & Lenses',
        'Get your instant VIP eyewear voucher plus free 6-month eye checkup reminders.',
        5,
        20,
        10,
        0.850,
        30,
        180,
        3,
        2800,
        800,
        extensions.crypt('1234', extensions.gen_salt('bf', 10)),
        true,
        true
    ),
    (
        'volt-mobile-zone',
        'Volt Mobile Zone',
        'mobile_shop',
        '#0B7CFF',
        'Pune',
        'FC Road, Shivajinagar, Pune',
        'https://g.page/r/volt-mobile-zone-demo/review',
        'Win Up to 20% OFF Cases, Chargers & Audio',
        'Claim your instant WhatsApp voucher on smartphone accessories & screen protection.',
        2,
        20,
        10,
        0.850,
        21,
        75,
        2,
        1400,
        1000,
        extensions.crypt('1234', extensions.gen_salt('bf', 10)),
        true,
        true
    )
ON CONFLICT (slug) DO NOTHING;
