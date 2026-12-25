-- =========================================================================
-- Migration 007: Supabase Security & Performance Hardening + Demo Seeds
--   - Harden public.set_updated_at() with fixed search_path
--   - Scope RLS policies TO authenticated & wrap auth.uid() in (select auth.uid())
--   - Index remaining foreign-key columns (coupons, message_logs, manual_dispatches)
--   - Sync demo store capture modes, coordinates & 3 gift/reward modes
-- =========================================================================

-- 1. Harden trigger function search_path
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 2. Add missing foreign-key indexes for join & delete performance
CREATE INDEX IF NOT EXISTS idx_coupons_customer_id ON public.coupons (customer_id);
CREATE INDEX IF NOT EXISTS idx_message_logs_coupon_id ON public.message_logs (coupon_id) WHERE coupon_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_message_logs_manual_dispatch_id ON public.message_logs (manual_dispatch_id) WHERE manual_dispatch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_manual_dispatches_target_customer_id ON public.manual_dispatches (target_customer_id) WHERE target_customer_id IS NOT NULL;

-- 3. Upgrade RLS policies to TO authenticated + (select auth.uid()) initplan optimization
DROP POLICY IF EXISTS stores_owner_select ON public.stores;
CREATE POLICY stores_owner_select ON public.stores
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = owner_user_id);

DROP POLICY IF EXISTS stores_owner_update ON public.stores;
CREATE POLICY stores_owner_update ON public.stores
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = owner_user_id)
    WITH CHECK ((select auth.uid()) = owner_user_id);

DROP POLICY IF EXISTS customers_owner_all ON public.customers;
CREATE POLICY customers_owner_all ON public.customers
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = customers.store_id AND s.owner_user_id = (select auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = customers.store_id AND s.owner_user_id = (select auth.uid())
        )
    );

DROP POLICY IF EXISTS coupons_owner_all ON public.coupons;
CREATE POLICY coupons_owner_all ON public.coupons
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = coupons.store_id AND s.owner_user_id = (select auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = coupons.store_id AND s.owner_user_id = (select auth.uid())
        )
    );

DROP POLICY IF EXISTS message_logs_owner_select ON public.message_logs;
CREATE POLICY message_logs_owner_select ON public.message_logs
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = message_logs.store_id AND s.owner_user_id = (select auth.uid())
        )
    );

DROP POLICY IF EXISTS ai_campaigns_owner_all ON public.ai_campaigns;
CREATE POLICY ai_campaigns_owner_all ON public.ai_campaigns
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = ai_campaigns.store_id AND s.owner_user_id = (select auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = ai_campaigns.store_id AND s.owner_user_id = (select auth.uid())
        )
    );

DROP POLICY IF EXISTS admin_users_self_select ON public.admin_users;
CREATE POLICY admin_users_self_select ON public.admin_users
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS manual_dispatches_owner_all ON public.manual_dispatches;
CREATE POLICY manual_dispatches_owner_all ON public.manual_dispatches
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = manual_dispatches.store_id AND s.owner_user_id = (select auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = manual_dispatches.store_id AND s.owner_user_id = (select auth.uid())
        )
    );

DROP POLICY IF EXISTS "Owners manage their own store cashiers" ON public.store_cashiers;
CREATE POLICY "Owners manage their own store cashiers" ON public.store_cashiers
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = store_cashiers.store_id AND s.owner_user_id = (select auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.stores s
            WHERE s.id = store_cashiers.store_id AND s.owner_user_id = (select auth.uid())
        )
    );

-- 4. Align seeded demo stores with v2 defaults (95/5, 2 capture modes, 3 gift modes, geolocation)
UPDATE public.stores
SET
    safe_weight = 0.950,
    lat = 12.9716,
    lng = 77.5946,
    capture_mode = 'qr_scan',
    gift_reward_mode = 'weighted_custom',
    next_visit_reward_percent = 8,
    owner_email = COALESCE(owner_email, 'owner-brewhouse@loyalfrost.in'),
    owner_phone_e164 = COALESCE(owner_phone_e164, '+919800000001')
WHERE slug = 'brewhouse-cafe';

UPDATE public.stores
SET
    safe_weight = 0.950,
    lat = 19.0596,
    lng = 72.8295,
    capture_mode = 'qr_scan',
    gift_reward_mode = 'better_luck_next_visit',
    next_visit_reward_percent = 10,
    owner_email = COALESCE(owner_email, 'owner-clarity@loyalfrost.in'),
    owner_phone_e164 = COALESCE(owner_phone_e164, '+919800000002')
WHERE slug = 'clarity-lens-hub';

UPDATE public.stores
SET
    safe_weight = 0.950,
    lat = 18.5204,
    lng = 73.8567,
    capture_mode = 'cashier_manual',
    gift_reward_mode = 'standard_current',
    next_visit_reward_percent = 8,
    owner_email = COALESCE(owner_email, 'owner-volt@loyalfrost.in'),
    owner_phone_e164 = COALESCE(owner_phone_e164, '+919800000003')
WHERE slug = 'volt-mobile-zone';
