-- ⚠️ DESTRUTIVO: Apaga TUDO e recomeça do zero
-- Execute no SQL Editor do Supabase Dashboard ANTES de rodar as migrations
-- ISSO APAGA TODOS OS DADOS EXISTENTES!

-- 1. Remove policies (dependem das tabelas)
drop policy if exists "Usuário vê seus relatórios" on public.relatorios;
drop policy if exists "Logados veem todos os relatórios" on public.relatorios;
drop policy if exists "Usuário insere seus relatórios" on public.relatorios;
drop policy if exists "Usuário atualiza seus relatórios" on public.relatorios;
drop policy if exists "Logados concluem relatórios em aberto" on public.relatorios;
drop policy if exists "Usuário deleta seus relatórios" on public.relatorios;
drop policy if exists "Logados podem deletar qualquer relatório" on public.relatorios;

drop policy if exists "Usuário vê seu perfil" on public.profiles;
drop policy if exists "Usuário atualiza seu perfil" on public.profiles;

-- 2. Remove triggers e funções
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop function if exists public.get_email_by_username(text);
drop function if exists public.get_relatorios_stats(uuid);

-- 3. Remove tabelas (CASCADE remove índices, constraints, etc)
drop table if exists public.relatorios cascade;
drop table if exists public.profiles cascade;

-- 4. Revoga grants (limpeza)
revoke all on schema public from anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

-- Pronto! Agora rode as migrations na ordem:
-- 1. 20261204_create_relatorios.sql
-- 2. 20261204_create_profiles.sql
-- 3. 20261204_grants.sql
-- 4. 20261204_rls_collaborative.sql
-- 5. 20261205_parquimetros_constraint.sql