-- Katalogo — Script SQL opcional para habilitar Sync em Nuvem via Supabase (Fase 2)
-- Execute no SQL Editor do seu projeto Supabase e crie o bucket "katalogo-photos" no Storage.

create table if not exists public.katalogo_backups (
  sync_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- Exemplo básico de políticas (ajuste conforme sua política de autenticação RLS):
alter table public.katalogo_backups enable row level security;

create policy "katalogo_backups_select" on public.katalogo_backups
  for select using (true);

create policy "katalogo_backups_upsert" on public.katalogo_backups
  for insert with check (true);

create policy "katalogo_backups_update" on public.katalogo_backups
  for update using (true);
