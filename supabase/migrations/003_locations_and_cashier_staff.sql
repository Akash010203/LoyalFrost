-- =========================================================================
-- Migration 003: Shop Geolocation, Custom Category, Authorized Cashier Staff
--                & Bill Discount Breakdown Persistence
-- =========================================================================

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS custom_business_type TEXT,
  ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;

ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS discount_amount_inr NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS final_payable_inr NUMERIC(10, 2);

CREATE TABLE IF NOT EXISTS store_cashiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone_e164 TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Cashier',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id, phone_e164)
);

CREATE INDEX IF NOT EXISTS idx_store_cashiers_store ON store_cashiers(store_id);

ALTER TABLE store_cashiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners manage their own store cashiers" ON store_cashiers;
CREATE POLICY "Owners manage their own store cashiers"
  ON store_cashiers
  FOR ALL
  USING (
    store_id IN (
      SELECT id FROM stores WHERE owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    store_id IN (
      SELECT id FROM stores WHERE owner_user_id = auth.uid()
    )
  );
