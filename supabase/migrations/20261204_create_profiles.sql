-- Migração: Tabela de perfis com username
-- Execute no SQL Editor do Supabase Dashboard

-- 1. Cria tabela profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint username_length check (char_length(username) >= 3 and char_length(username) <= 30),
  constraint username_format check (username ~ '^[a-zA-Z0-9_]+$')
);

-- 2. Habilita RLS
alter table public.profiles enable row level security;

-- 3. Políticas: usuário vê/edita apenas seu próprio perfil
create policy "Usuário vê seu perfil"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Usuário atualiza seu perfil"
  on public.profiles for update
  using (auth.uid() = id);

-- 4. Trigger para criar perfil automaticamente no signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, username, full_name)
  values (
    new.id,
    -- Gera username único baseado no email ou 'user_' + id curta
    coalesce(
      nullif(regexp_replace(split_part(new.email, '@', 1), '[^a-zA-Z0-9_]', '', 'g'), ''),
      'user_' || substr(new.id::text, 1, 8)
    ),
    new.raw_user_meta_data->>'full_name'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Função helper: busca email pelo username (para login)
create or replace function public.get_email_by_username(p_username text)
returns text language sql security definer as $$
  select u.email
  from auth.users u
  join public.profiles p on p.id = u.id
  where p.username = p_username
  limit 1;
$$;

-- 6. Índice para busca rápida de username
create index idx_profiles_username on public.profiles(username);