-- Rate limit persistente para Edge Function support-webhook do Katalogo
-- Armazena exclusivamente hash SHA-256 com salt do IP (sem IP bruto / PII persistente)

CREATE TABLE IF NOT EXISTS public.support_rate_limits (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_rate_limits_ip_hash_created_at
  ON public.support_rate_limits (ip_hash, created_at DESC);

ALTER TABLE public.support_rate_limits ENABLE ROW LEVEL SECURITY;

-- Nenhuma policy pública/anônima: acesso exclusivo via service_role da Edge Function.
