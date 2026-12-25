-- Add optional email column to store_cashiers so cashiers can also log in with their own Gmail + Cashier PIN
ALTER TABLE public.store_cashiers
  ADD COLUMN IF NOT EXISTS email TEXT;

CREATE INDEX IF NOT EXISTS idx_store_cashiers_email
  ON public.store_cashiers (email)
  WHERE email IS NOT NULL;
