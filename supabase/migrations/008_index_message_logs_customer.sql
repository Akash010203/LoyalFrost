-- Add covering index on message_logs.customer_id foreign key
CREATE INDEX IF NOT EXISTS idx_message_logs_customer_id ON public.message_logs (customer_id);
