-- ============================================
-- CORREÇÃO COMPLETA DE RLS - VERSÃO FINAL
-- Execute no SQL Editor do Supabase
-- ============================================

-- ============================================
-- 1. LIMPAR TODAS POLICIES DE TODAS AS TABELAS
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
-- 2. FUNÇÕES HELPER (security definer para bypass RLS)
-- ============================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT role = 'admin' FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS public.user_role LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT role::public.user_role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_user_cidade_id()
RETURNS UUID LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT cidade_id FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_user_regional_id()
RETURNS UUID LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT regional_id FROM public.profiles WHERE id = auth.uid();
$$;

-- ============================================
-- 3. PROFILES - Admin vê tudo, usuário vê próprio
-- ============================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles - Own Select" ON public.profiles
FOR SELECT TO authenticated USING (auth.uid() = id);

CREATE POLICY "Profiles - Own Update" ON public.profiles
FOR UPDATE TO authenticated USING (auth.uid() = id);

CREATE POLICY "Profiles - Admin Select" ON public.profiles
FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Profiles - Admin Update" ON public.profiles
FOR UPDATE TO authenticated USING (public.is_admin());

-- ============================================
-- 4. CIDADES - Admin vê todas, usuário vê sua, login vê ativas
-- ============================================
ALTER TABLE public.cidades ENABLE ROW LEVEL SECURITY;

-- Admin: vê/gerencia todas
CREATE POLICY "Cidades - Admin All" ON public.cidades FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Gerente/Técnico autenticado: vê apenas sua cidade
CREATE POLICY "Cidades - User Own" ON public.cidades FOR SELECT TO authenticated
USING (
  id = public.get_user_cidade_id()
  AND public.get_user_role() IN ('gerente', 'tecnico')
);

-- Página de login (não autenticado): pode ler cidades ATIVAS para preencher o select
CREATE POLICY "Cidades - Login Public" ON public.cidades FOR SELECT TO anon
USING (ativa = true);

-- ============================================
-- 5. REGIONAIS - Admin vê todas, gerente vê sua
-- ============================================
ALTER TABLE public.regionais ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Regionais - Admin All" ON public.regionais FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "Regionais - Gerente Own" ON public.regionais FOR SELECT TO authenticated
USING (
  id = public.get_user_regional_id()
  AND public.get_user_role() = 'gerente'
);

-- ============================================
-- 6. PARQUÍMETROS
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
-- 7. TIPOS DE ERRO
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
-- 8. ESTOQUE PEÇAS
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
-- 9. MOVIMENTAÇÕES ESTOQUE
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
-- 10. RELATÓRIOS
-- ============================================
ALTER TABLE public.relatorios ENABLE ROW LEVEL SECURITY;

-- SELECT: Admin tudo | Gerente regional | Técnico própria cidade
CREATE POLICY "Relatórios - Select" ON public.relatorios FOR SELECT TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

-- INSERT: Admin qualquer cidade | Gerente regional | Técnico própria cidade
CREATE POLICY "Relatórios - Insert" ON public.relatorios FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR (public.get_user_role() = 'tecnico' AND cidade_id = public.get_user_cidade_id())
);

-- UPDATE: Admin/Gerente qualquer em aberto na cidade/regional | Técnico só seu próprio em aberto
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
-- 11. CORRIGIR PERFIS EXISTENTES
-- ============================================

-- Admin (gabrielrc): TEM cidade_id = Rio Claro (padrão), mas is_admin() dá acesso a TUDO
UPDATE public.profiles
SET
  role = 'admin',
  ativo = true,
  username = 'gabrielrc',
  cidade_id = (SELECT id FROM public.cidades WHERE nome ILIKE 'rio claro' AND ativa = true LIMIT 1),
  updated_at = now()
WHERE username = 'gabrielrc';

-- Técnico (marcelorc): cidade_id = Rio Claro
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
SELECT '=== PERFIS ===' as info;
SELECT id, username, role, cidade_id, ativo
FROM public.profiles
WHERE username IN ('gabrielrc', 'marcelorc');

SELECT '=== POLICIES RELATORIOS ===' as info;
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'relatorios' AND schemaname = 'public';

SELECT '=== POLICIES PARQUIMETROS ===' as info;
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'parquimetros' AND schemaname = 'public';

SELECT '=== POLICIES TIPOS_ERRO ===' as info;
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'tipos_erro' AND schemaname = 'public';

SELECT '=== POLICIES ESTOQUE_PECAS ===' as info;
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'estoque_pecas' AND schemaname = 'public';

SELECT '=== CIDADE RIO CLARO ===' as info;
SELECT id, nome, uf FROM public.cidades WHERE nome ILIKE 'rio claro' AND ativa = true;

-- ============================================
-- RESUMO:
-- ============================================
-- Admin (gabrielrc): role=admin, cidade_id=NULL -> vê TUDO, cria em QUALQUER cidade
-- Técnico (marcelorc): role=tecnico, cidade_id=Rio Claro -> vê APENAS Rio Claro
-- Login bloqueia técnico em cidade errada
-- Admin SEMPRE deve selecionar cidade ao criar relatório
-- ============================================