-- ============================================
-- MIGRAÇÃO LIMPA E COMPLETA - PAINEL MANUTENÇÃO
-- Execute TODO este script no Supabase SQL Editor
-- ============================================

-- ============================================
-- 1. LIMPAR TUDO - REMOVER TODAS POLICIES EXISTENTES
-- ============================================
DO $$
DECLARE
  pol RECORD;
  tbl TEXT;
BEGIN
  FOR tbl IN SELECT * FROM unnest(ARRAY['relatorios','parquimetros','tipos_erro','estoque_pecas','estoque_movimentacoes','profiles','cidades','regionais','cidade_regional'])
  LOOP
    FOR pol IN EXECUTE format('SELECT policyname FROM pg_policies WHERE tablename = %L AND schemaname = ''public''', tbl)
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;
END $$;

-- ============================================
-- 2. FUNÇÕES HELPER (SECURITY DEFINER = BYPASS RLS)
-- ============================================

-- Função para verificar se é admin (bypass RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT COALESCE((SELECT role = 'admin' FROM public.profiles WHERE id = auth.uid()), false);
$$;

-- Obter role do usuário (bypass RLS)
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS public.user_role LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT COALESCE(role::public.user_role, 'tecnico') FROM public.profiles WHERE id = auth.uid();
$$;

-- Obter cidade_id do usuário (bypass RLS)
CREATE OR REPLACE FUNCTION public.get_user_cidade_id()
RETURNS UUID LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT cidade_id FROM public.profiles WHERE id = auth.uid();
$$;

-- Obter regional_id do usuário (bypass RLS)
CREATE OR REPLACE FUNCTION public.get_user_regional_id()
RETURNS UUID LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT regional_id FROM public.profiles WHERE id = auth.uid();
$$;

-- ============================================
-- 3. PROFILES - RLS SIMPLES (SEM DEPENDÊNCIA CIRCULAR)
-- ============================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Usuário vê/edita SEU PRÓPRIO perfil
CREATE POLICY "Profiles - Own Select" ON public.profiles
FOR SELECT TO authenticated USING (auth.uid() = id);

CREATE POLICY "Profiles - Own Update" ON public.profiles
FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Admin NÃO usa RLS para ver todos (usa is_admin() nas outras tabelas)
-- Para admin gerenciar usuários, usar service_role ou função SECURITY DEFINER

-- ============================================
-- 4. CIDADES - RLS
-- ============================================
ALTER TABLE public.cidades ENABLE ROW LEVEL SECURITY;

-- Admin vê/gerencia todas
CREATE POLICY "Cidades - Admin All" ON public.cidades FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Usuário autenticado vê sua cidade
CREATE POLICY "Cidades - User Own" ON public.cidades FOR SELECT TO authenticated
USING (id = public.get_user_cidade_id() AND public.get_user_role() IN ('gerente', 'tecnico'));

-- Login (anon) lê cidades ativas para preencher dropdown
CREATE POLICY "Cidades - Login Public" ON public.cidades FOR SELECT TO anon
USING (ativa = true);

-- ============================================
-- 5. REGIONAIS - RLS
-- ============================================
ALTER TABLE public.regionais ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Regionais - Admin All" ON public.regionais FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Regionais - Gerente Own" ON public.regionais FOR SELECT TO authenticated
USING (id = public.get_user_regional_id() AND public.get_user_role() = 'gerente');

-- ============================================
-- 6. PARQUÍMETROS - RLS POR CIDADE
-- ============================================
ALTER TABLE public.parquimetros ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Parquímetros - Select" ON public.parquimetros FOR SELECT TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

CREATE POLICY "Parquímetros - All" ON public.parquimetros FOR ALL TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
)
WITH CHECK (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

-- ============================================
-- 7. TIPOS DE ERRO - RLS POR CIDADE
-- ============================================
ALTER TABLE public.tipos_erro ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tipos Erro - Select" ON public.tipos_erro FOR SELECT TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

CREATE POLICY "Tipos Erro - All" ON public.tipos_erro FOR ALL TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
)
WITH CHECK (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

-- ============================================
-- 8. ESTOQUE PEÇAS - RLS POR CIDADE
-- ============================================
ALTER TABLE public.estoque_pecas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Estoque - Select" ON public.estoque_pecas FOR SELECT TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

CREATE POLICY "Estoque - All" ON public.estoque_pecas FOR ALL TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
)
WITH CHECK (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

-- ============================================
-- 9. MOVIMENTAÇÕES ESTOQUE - RLS POR CIDADE
-- ============================================
ALTER TABLE public.estoque_movimentacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Movimentações - Select" ON public.estoque_movimentacoes FOR SELECT TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

CREATE POLICY "Movimentações - Insert" ON public.estoque_movimentacoes FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

-- ============================================
-- 10. RELATÓRIOS - RLS POR CIDADE
-- ============================================
ALTER TABLE public.relatorios ENABLE ROW LEVEL SECURITY;

-- SELECT: Admin tudo | Gerente regional | Técnico sua cidade
CREATE POLICY "Relatórios - Select" ON public.relatorios FOR SELECT TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

-- INSERT: Admin qualquer | Gerente regional | Técnico sua cidade
CREATE POLICY "Relatórios - Insert" ON public.relatorios FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR (public.get_user_role() = 'tecnico' AND cidade_id = public.get_user_cidade_id())
);

-- UPDATE: Admin/Gerente qualquer em aberto na área | Técnico só seu próprio
CREATE POLICY "Relatórios - Update" ON public.relatorios FOR UPDATE TO authenticated
USING (
  CASE
    WHEN public.is_admin() OR public.get_user_role() = 'gerente' THEN
      status = 'Em aberto' AND (
        public.is_admin()
        OR cidade_id IN (
          SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
        )
      )
    ELSE
      user_id = auth.uid() AND status = 'Em aberto'
  END
)
WITH CHECK (status = 'Resolvido');

-- ============================================
-- 11. CORRIGIR PERFIS DOS USUÁRIOS EXISTENTES
-- ============================================

-- Admin (gabrielrc): role=admin, cidade=Rio Claro
UPDATE public.profiles
SET
  role = 'admin',
  ativo = true,
  username = 'gabrielrc',
  cidade_id = (SELECT id FROM public.cidades WHERE nome ILIKE 'rio claro' AND ativa = true LIMIT 1),
  updated_at = now()
WHERE username = 'gabrielrc';

-- Técnico (marcelorc): role=tecnico, cidade=Rio Claro
UPDATE public.profiles
SET
  role = 'tecnico',
  ativo = true,
  username = 'marcelorc',
  cidade_id = (SELECT id FROM public.cidades WHERE nome ILIKE 'rio claro' AND ativa = true LIMIT 1),
  updated_at = now()
WHERE username = 'marcelorc';

-- ============================================
-- 12. VERIFICAÇÃO FINAL
-- ============================================
SELECT '=== PERFIS ===' as check;
SELECT id, username, role, cidade_id, ativo
FROM public.profiles
WHERE username IN ('gabrielrc', 'marcelorc');

SELECT '=== CIDADE RIO CLARO ===' as check;
SELECT id, nome, uf FROM public.cidades WHERE nome ILIKE 'rio claro' AND ativa = true;

SELECT '=== POLICIES CRIADAS ===' as check;
SELECT tablename, policyname, cmd
FROM pg_policies
WHERE schemaname = 'public'
AND tablename IN ('profiles','cidades','relatorios','parquimetros','tipos_erro','estoque_pecas','estoque_movimentacoes')
ORDER BY tablename, policyname;

-- ============================================
-- RESUMO DE ACESSOS:
-- ============================================
-- ADMIN (gabrielrc): is_admin()=true → VÊ/FAZ TUDO em TODAS as cidades
-- GERENTE: role=gerente + regional_id → VÊ/FAZ na SUA REGIONAL (várias cidades)
-- TÉCNICO (marcelorc): role=tecnico + cidade_id=Rio Claro → VÊ/FAZ SÓ EM RIO CLARO
--
-- TODAS as tabelas (relatorios, parquimetros, tipos_erro, estoque_pecas,
-- estoque_movimentacoes) seguem a mesma regra de visibilidade por cidade.
-- ============================================