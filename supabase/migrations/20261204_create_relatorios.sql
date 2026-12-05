-- Migração inicial: Tabela de relatórios de manutenção
-- Execute no SQL Editor do Supabase Dashboard ou via: supabase db push

-- 1. Cria a tabela principal
create table public.relatorios (
  id bigint generated always as identity primary key,
  created_at timestamptz default now() not null,
  numero int not null check (numero >= 1 and numero <= 40),
  tipo_erro text not null,
  status text default 'Em aberto' not null check (status in ('Em aberto', 'Resolvido')),
  resposta text,
  user_id uuid references auth.users(id) on delete set null
);

-- 2. Habilita Row Level Security (RLS)
alter table public.relatorios enable row level security;

-- 3. Políticas de acesso - usuários autenticados veem/gerenciam apenas seus próprios relatórios
create policy "Usuário vê seus relatórios"
  on public.relatorios for select
  using (auth.uid() = user_id);

create policy "Usuário insere seus relatórios"
  on public.relatorios for insert
  with check (auth.uid() = user_id);

create policy "Usuário atualiza seus relatórios"
  on public.relatorios for update
  using (auth.uid() = user_id);

create policy "Usuário deleta seus relatórios"
  on public.relatorios for delete
  using (auth.uid() = user_id);

-- 4. Índices para performance
create index idx_relatorios_user_id on public.relatorios(user_id);
create index idx_relatorios_created_at on public.relatorios(created_at desc);
create index idx_relatorios_status on public.relatorios(status);
create index idx_relatorios_numero on public.relatorios(numero);

-- 5. Função helper para contar relatórios por status (opcional, para dashboard)
create or replace function public.get_relatorios_stats(p_user_id uuid)
returns table (
  total bigint,
  abertos bigint,
  resolvidos bigint
) language sql security definer as $$
  select
    count(*) as total,
    count(*) filter (where status = 'Em aberto') as abertos,
    count(*) filter (where status = 'Resolvido') as resolvidos
  from public.relatorios
  where user_id = p_user_id;
$$;