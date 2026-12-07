-- ============================================
-- CORREÇÃO DEFINITIVA - PROFILES + ADMIN TOTAL
-- Execute no SQL Editor do Supabase
-- ============================================

-- ============================================
-- 1. DROP DE TODAS POLICIES EXISTENTES
-- ============================================
DROP POLICY IF EXISTS "Usuário vê seu perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuário atualiza seu perfil" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Own Select" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Own Update" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Admin Select" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Admin Update" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Admin All" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Own" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Admin All" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Admin Update" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Own" ON public.profiles;
DROP POLICY IF EXISTS "Perfil - Select" ON public.profiles;
DROP POLICY IF EXISTS "Perfil - Update" ON public.profiles;
DROP POLICY IF EXISTS "Perfil - Admin" ON public.profiles;
DROP POLICY IF EXISTS "Perfil - Admin All" ON public.profiles;
DROP POLICY IF EXISTS "Perfil - Admin Update" ON public.profiles;

-- ============================================
-- 2. FUNÇÃO SEGURA PARA VERIFICAR ADMIN
-- ============================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT role = 'admin' FROM public.profiles WHERE id = auth.uid();
$$;

-- ============================================
-- 3. POLICIES LIMPAS E SIMPLES
-- ============================================

-- Usuário vê/edita próprio perfil
CREATE POLICY "Profiles - Own Select" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

CREATE POLICY "Profiles - Own Update" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Admin vê/edita todos os perfis
CREATE POLICY "Profiles - Admin Select" ON public.profiles
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Profiles - Admin Update" ON public.profiles
  FOR UPDATE TO authenticated USING (public.is_admin());

-- ============================================
-- 4. ATUALIZA PERFIL DO ADMIN (gabrielrc)
-- ============================================
UPDATE public.profiles
SET
  role = 'admin',
  ativo = true,
  username = 'gabrielrc',
  cidade_id = COALESCE(cidade_id, (SELECT id FROM public.cidades WHERE ativa = true ORDER BY nome LIMIT 1))
WHERE id = 'b6914992-a709-4c1f-acbb-76e6a3677abc';

-- ============================================
-- 5. POLICIES ADMIN TOTAL PARA OUTRAS TABELAS
-- ============================================

-- Remove policies antigas das outras tabelas
DROP POLICY IF EXISTS "Parquímetros - All" ON public.parquimetros;
DROP POLICY IF EXISTS "Tipos Erro - All" ON public.tipos_erro;
DROP POLICY IF EXISTS "Estoque - All" ON public.estoque_pecas;
DROP POLICY IF EXISTS "Movimentações - All" ON public.estoque_movimentacoes;
DROP POLICY IF EXISTS "Relatórios - All" ON public.relatorios;

-- Parquímetros - Admin total
CREATE POLICY "Parquímetros - Admin All" ON public.parquimetros FOR ALL TO authenticated
USING (public.is_admin() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())))
WITH CHECK (public.is_admin() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())));

-- Tipos Erro
CREATE POLICY "Tipos Erro - Admin All" ON public.tipos_erro FOR ALL TO authenticated
USING (public.is_admin() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())))
WITH CHECK (public.is_admin() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())));

-- Estoque
CREATE POLICY "Estoque - Admin All" ON public.estoque_pecas FOR ALL TO authenticated
USING (public.is_admin() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())))
WITH CHECK (public.is_admin() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())));

-- Movimentações
CREATE POLICY "Movimentações - Admin All" ON public.estoque_movimentacoes FOR ALL TO authenticated
USING (public.is_admin() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())))
WITH CHECK (public.is_admin() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())));

-- Relatórios
DROP POLICY IF EXISTS "Relatórios - All" ON public.relatorios;
CREATE POLICY "Relatórios - Admin All" ON public.relatorios FOR ALL TO authenticated
USING (public.is_admin() OR user_id = auth.uid() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())))
WITH CHECK (public.is_admin() OR user_id = auth.uid() OR cidade_id = public.get_user_cidade_id() OR (public.get_user_role() = 'gerente' AND cidade_id IN (SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id())));

-- ============================================
-- ATUALIZA PERFIL DO ADMIN
-- ============================================
UPDATE public.profiles
SET
  role = 'admin',
  ativo = true,
  username = 'gabrielrc',
  cidade_id = COALESCE(cidade_id, (SELECT id FROM public.cidades WHERE ativa = true ORDER BY nome LIMIT 1))
WHERE id = 'b6914992-a709-4c1f-acbb-76e6a3677abc';

-- ============================================
-- VERIFICAÇÃO FINAL
-- ============================================
SELECT id, username, role, cidade_id, ativo
FROM public.profiles WHERE id = 'b6914992-a709-4c1f-acbb-76e6a3677abc';