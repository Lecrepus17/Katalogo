-- Katalogo — Script SQL opcional para habilitar Sync em Nuvem via Supabase (Fase 2)
-- Execute no SQL Editor do seu projeto Supabase e crie o bucket "katalogo-photos" no Storage.

create table if not exists public.katalogo_backups (
  sync_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- Exemplo básico de políticas para uso pessoal inicial.
-- ⚠️ IMPORTANTE DE SEGURANÇA (Produção / Multi-dispositivo):
-- As políticas abaixo com `using (true)` permitem leitura/escrita para qualquer cliente com a `anon key`.
-- Antes de usar em produção:
--   1. Substitua a `Chave de Sync` padrão ('default_collector') nos Ajustes por um token aleatório longo (ex.: UUID/32+ chars).
--   2. Ou habilite Supabase Auth e restrinja RLS para o usuário autenticado (ex.: `using (auth.uid() = owner_id)`).
alter table public.katalogo_backups enable row level security;

create policy "katalogo_backups_select" on public.katalogo_backups
  for select using (true);

create policy "katalogo_backups_upsert" on public.katalogo_backups
  for insert with check (true);

create policy "katalogo_backups_update" on public.katalogo_backups
  for update using (true);

-- Exemplo recomendado caso adicione uma coluna `owner_id uuid references auth.users(id)`:
-- create policy "katalogo_backups_owner_all" on public.katalogo_backups
--   for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
