-- ============================================
-- SCHEMA COMPLETO MULTI-CITY + RBAC + ESTOQUE
-- Execute no SQL Editor do Supabase Dashboard
-- ============================================

-- ============================================
-- 1. EXTENSÕES
-- ============================================
create extension if not exists "uuid-ossp";

-- ============================================
-- 2. ENUMS
-- ============================================
create type public.user_role as enum ('admin', 'gerente', 'tecnico');
create type public.estoque_movimento_tipo as enum ('entrada', 'saida', 'ajuste');

-- ============================================
-- 3. TABELAS BASE
-- ============================================

-- CIDADES
create table public.cidades (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  uf char(2) not null,
  codigo_ibge text unique, -- opcional
  ativa boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (nome, uf)
);

-- REGIONAIS (agrupamento de cidades)
create table public.regionais (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  descricao text,
  ativa boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- CIDADE ↔ REGIONAL (N:M)
create table public.cidade_regional (
  cidade_id uuid references public.cidades(id) on delete cascade,
  regional_id uuid references public.regionais(id) on delete cascade,
  primary key (cidade_id, regional_id)
);

-- PARQUÍMETROS (por cidade)
create table public.parquimetros (
  id uuid primary key default gen_random_uuid(),
  cidade_id uuid not null references public.cidades(id) on delete cascade,
  numero int not null,
  identificador text not null, -- ID do equipamento (ex: "PQM-001")
  localizacao text not null, -- Endereço/ponto de referência
  ativo boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (cidade_id, numero),
  unique (cidade_id, identificador)
);

-- TIPOS DE ERRO (por cidade - cada cidade cadastra seus códigos)
create table public.tipos_erro (
  id uuid primary key default gen_random_uuid(),
  cidade_id uuid not null references public.cidades(id) on delete cascade,
  codigo text not null, -- Ex: "EE", "EC", "E0", "E1"
  descricao text not null, -- Ex: "Porta Aberta", "Bateria Baixa"
  ativo boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (cidade_id, codigo)
);

-- ESTOQUE DE PEÇAS (por cidade)
create table public.estoque_pecas (
  id uuid primary key default gen_random_uuid(),
  cidade_id uuid not null references public.cidades(id) on delete cascade,
  nome text not null,
  identificador text not null, -- ID da peça (ex: "PEC-001", "SENSOR-01")
  quantidade int not null default 0,
  unidade text default 'un', -- un, kg, m, etc
  estoque_minimo int default 0, -- alerta de reposição
  localizacao_estoque text, -- Onde fica guardado (ex: "Almoxarifado A - Prateleira 3")
  ativo boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (cidade_id, identificador)
);

-- MOVIMENTAÇÕES DE ESTOQUE (auditoria)
create table public.estoque_movimentacoes (
  id uuid primary key default gen_random_uuid(),
  cidade_id uuid not null references public.cidades(id) on delete cascade,
  peca_id uuid not null references public.estoque_pecas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete set null,
  tipo public.estoque_movimento_tipo not null,
  quantidade int not null, -- positivo para entrada, negativo para saída
  quantidade_anterior int not null,
  quantidade_nova int not null,
  observacao text,
  created_at timestamptz default now()
);

-- RELATÓRIOS (atualizado com cidade_id)
create table public.relatorios (
  id bigint generated always as identity primary key,
  created_at timestamptz default now() not null,
  cidade_id uuid not null references public.cidades(id) on delete restrict,
  parquimetro_id uuid references public.parquimetros(id) on delete set null,
  tipo_erro_id uuid references public.tipos_erro(id) on delete set null,
  -- Campos legados para compatibilidade (podem ser removidos depois)
  numero int, -- número do parquímetro (legacy)
  tipo_erro text, -- código do erro (legacy)
  status text default 'Em aberto' not null check (status in ('Em aberto', 'Resolvido')),
  resposta text,
  user_id uuid references auth.users(id) on delete set null
);

-- ============================================
-- 4. PROFILES EXPANDIDO
-- ============================================
alter table public.profiles
  add column if not exists role public.user_role not null default 'tecnico',
  add column if not exists cidade_id uuid references public.cidades(id) on delete set null,
  add column if not exists regional_id uuid references public.regionais(id) on delete set null,
  add column if not exists ativo boolean default true;

-- ============================================
-- 5. ROW LEVEL SECURITY
-- ============================================

-- Habilita RLS em todas as tabelas
alter table public.cidades enable row level security;
alter table public.regionais enable row level security;
alter table public.cidade_regional enable row level security;
alter table public.parquimetros enable row level security;
alter table public.tipos_erro enable row level security;
alter table public.estoque_pecas enable row level security;
alter table public.estoque_movimentacoes enable row level security;
alter table public.relatorios enable row level security;

-- ============================================
-- 6. POLICIES POR ROLE
-- ============================================

-- Função helper para pegar role do usuário atual
create or replace function public.get_user_role()
returns public.user_role language sql security definer as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.get_user_cidade_id()
returns uuid language sql security definer as $$
  select cidade_id from public.profiles where id = auth.uid();
$$;

create or replace function public.get_user_regional_id()
returns uuid language sql security definer as $$
  select regional_id from public.profiles where id = auth.uid();
$$;

-- CIDADES: Admin vê todas, Gerente/Técnico veem sua cidade
create policy "Cidades - Admin vê todas" on public.cidades for select to authenticated
using (public.get_user_role() = 'admin');

create policy "Cidades - Gerente/Técnico veem sua" on public.cidades for select to authenticated
using (id = public.get_user_cidade_id() and public.get_user_role() in ('gerente', 'tecnico'));

-- REGIONAIS: Admin vê todas, Gerente vê sua regional
create policy "Regionais - Admin vê todas" on public.regionais for select to authenticated
using (public.get_user_role() = 'admin');

create policy "Regionais - Gerente vê sua" on public.regionais for select to authenticated
using (id = public.get_user_regional_id() and public.get_user_role() = 'gerente');

-- PARQUÍMETROS: Por cidade do usuário
create policy "Parquímetros - Por cidade" on public.parquimetros for select to authenticated
using (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

create policy "Parquímetros - Insert/Update/Delete por cidade" on public.parquimetros
for all to authenticated
using (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
)
with check (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

-- TIPOS DE ERRO: Por cidade
create policy "Tipos Erro - Por cidade" on public.tipos_erro for select to authenticated
using (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

create policy "Tipos Erro - Gerenciar por cidade" on public.tipos_erro
for all to authenticated
using (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
)
with check (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

-- ESTOQUE PEÇAS: Por cidade
create policy "Estoque - Por cidade" on public.estoque_pecas for select to authenticated
using (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

create policy "Estoque - Gerenciar por cidade" on public.estoque_pecas
for all to authenticated
using (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
)
with check (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

-- MOVIMENTAÇÕES ESTOQUE: Por cidade
create policy "Movimentações - Por cidade" on public.estoque_movimentacoes for select to authenticated
using (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

create policy "Movimentações - Insert por cidade" on public.estoque_movimentacoes for insert to authenticated
with check (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

-- RELATÓRIOS: Por escopo (cidade/regional)
create policy "Relatórios - Select por escopo" on public.relatorios for select to authenticated
using (
  case
    when public.get_user_role() = 'admin' then true
    when public.get_user_role() = 'gerente' then cidade_id in (
      select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
    )
    else cidade_id = public.get_user_cidade_id()
  end
);

create policy "Relatórios - Insert próprio" on public.relatorios for insert to authenticated
with check (
  case
    when public.get_user_role() = 'admin' then true
    else cidade_id = public.get_user_cidade_id()
  end
);

create policy "Relatórios - Update por role" on public.relatorios for update to authenticated
using (
  case
    when public.get_user_role() in ('admin', 'gerente') then
      status = 'Em aberto' and (
        case
          when public.get_user_role() = 'admin' then true
          else cidade_id in (
            select cidade_id from public.cidade_regional where regional_id = public.get_user_regional_id()
          )
        end
      )
    else
      user_id = auth.uid() and status = 'Em aberto'
  end
)
with check (status = 'Resolvido');

-- ============================================
-- 7. ÍNDICES DE PERFORMANCE
-- ============================================
create index idx_parquimetros_cidade on public.parquimetros(cidade_id);
create index idx_tipos_erro_cidade on public.tipos_erro(cidade_id);
create index idx_estoque_cidade on public.estoque_pecas(cidade_id);
create index idx_estoque_mov_peca on public.estoque_movimentacoes(peca_id);
create index idx_estoque_mov_cidade on public.estoque_movimentacoes(cidade_id);
create index idx_relatorios_cidade on public.relatorios(cidade_id);
create index idx_relatorios_user on public.relatorios(user_id);
create index idx_profiles_cidade on public.profiles(cidade_id);
create index idx_profiles_regional on public.profiles(regional_id);

-- ============================================
-- 8. TRIGGER ATUALIZA updated_at
-- ============================================
create or replace function public.update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger trigger_cidades_updated before update on public.cidades
  for each row execute function public.update_updated_at();
create trigger trigger_regionais_updated before update on public.regionais
  for each row execute function public.update_updated_at();
create trigger trigger_parquimetros_updated before update on public.parquimetros
  for each row execute function public.update_updated_at();
create trigger trigger_tipos_erro_updated before update on public.tipos_erro
  for each row execute function public.update_updated_at();
create trigger trigger_estoque_pecas_updated before update on public.estoque_pecas
  for each row execute function public.update_updated_at();

-- ============================================
-- 9. DADOS INICIAIS - CIDADES
-- ============================================
insert into public.cidades (nome, uf) values
  ('Americana', 'SP'),
  ('Araraquara', 'SP'),
  ('Jacareí', 'SP'),
  ('Juiz de Fora', 'MG'),
  ('Limeira', 'SP'),
  ('Mogi das Cruzes', 'SP'),
  ('Rio Claro', 'SP'),
  ('Santa Bárbara d''Oeste', 'SP'),
  ('Santo André', 'SP'),
  ('São Bernardo do Campo', 'SP'),
  ('São Carlos', 'SP'),
  ('São Gabriel', 'RS'),
  ('São João da Boa Vista', 'SP'),
  ('Taubaté', 'SP')
on conflict (nome, uf) do nothing;

-- ============================================
-- 10. GRANTS
-- ============================================
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;
grant usage, select on all sequences in schema public to authenticated, anon;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant select on tables to anon;