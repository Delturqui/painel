-- Migração: Grants para roles do Supabase (authenticated, anon, service_role)
-- Necessário para que RLS funcione corretamente
-- Execute no SQL Editor do Supabase Dashboard

-- 1. Grants de schema
grant usage on schema public to anon, authenticated, service_role;

-- 2. Grants na tabela relatorios
grant select, insert, update, delete on public.relatorios to authenticated;
grant select on public.relatorios to anon;  -- opcional: leitura pública se necessário

-- 3. Grants na tabela profiles
grant select, insert, update on public.profiles to authenticated;
grant select on public.profiles to anon;  -- opcional: leitura pública se necessário

-- 4. Grants em sequences (para auto-increment/identity)
grant usage, select on all sequences in schema public to authenticated;
grant usage, select on all sequences in schema public to anon;

-- 5. Grants futuros (para tabelas criadas depois)
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;

alter default privileges in schema public
  grant select on tables to anon;

alter default privileges in schema public
  grant usage, select on sequences to authenticated;

alter default privileges in schema public
  grant usage, select on sequences to anon;