-- ============================================
-- CORREÇÃO DE POLICIES PARA ADMIN TOTAL
-- Execute no SQL Editor do Supabase
-- ============================================

-- ============================================
-- 1. GARANTE PERFIL DO ADMIN
-- ============================================
UPDATE public.profiles
SET role = 'admin', ativo = true, username = 'gabrielrc'
WHERE id = 'b6914992-a709-4c1f-acbb-76e6a3677abc';

-- Define cidade padrão para admin (primeira cidade ativa)
UPDATE public.profiles
SET cidade_id = (SELECT id FROM public.cidades WHERE ativa = true ORDER BY nome LIMIT 1)
WHERE id = 'b6914992-a709-4c1f-acbb-76e6a3677abc' AND cidade_id IS NULL;

-- ============================================
-- 2. REMOVE TODAS AS POLICIES ANTIGAS (DROP IF EXISTS)
-- ============================================

-- Parquímetros
DROP POLICY IF EXISTS "Parquímetros - Por cidade" ON public.parquimetros;
DROP POLICY IF EXISTS "Parquímetros - Gerenciar por cidade" ON public.parquimetros;
DROP POLICY IF EXISTS "Parquímetros - Admin total" ON public.parquimetros;

-- Tipos Erro
DROP POLICY IF EXISTS "Tipos Erro - Por cidade" ON public.tipos_erro;
DROP POLICY IF EXISTS "Tipos Erro - Gerenciar por cidade" ON public.tipos_erro;
DROP POLICY IF EXISTS "Tipos Erro - Admin total" ON public.tipos_erro;

-- Estoque Peças
DROP POLICY IF EXISTS "Estoque - Por cidade" ON public.estoque_pecas;
DROP POLICY IF EXISTS "Estoque - Gerenciar por cidade" ON public.estoque_pecas;
DROP POLICY IF EXISTS "Estoque - Admin total" ON public.estoque_pecas;

-- Movimentações Estoque
DROP POLICY IF EXISTS "Movimentações - Por cidade" ON public.estoque_movimentacoes;
DROP POLICY IF EXISTS "Movimentações - Insert por cidade" ON public.estoque_movimentacoes;
DROP POLICY IF EXISTS "Movimentações - Admin total" ON public.estoque_movimentacoes;

-- Relatórios
DROP POLICY IF EXISTS "Relatórios - Select por escopo" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Insert próprio" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Update por role" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Admin total" ON public.relatorios;

-- Profiles
DROP POLICY IF EXISTS "Usuário vê seu perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuário atualiza seu perfil" ON public.profiles;

-- ============================================
-- 3. CRIA POLICIES NOVAS (ADMIN TEM ACESSO TOTAL)
-- ============================================

-- ========== PARQUÍMETROS ==========
CREATE POLICY "Parquímetros - Select" ON public.parquimetros FOR SELECT TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

CREATE POLICY "Parquímetros - All" ON public.parquimetros FOR ALL TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
)
WITH CHECK (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

-- ========== TIPOS ERRO ==========
CREATE POLICY "Tipos Erro - Select" ON public.tipos_erro FOR SELECT TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

CREATE POLICY "Tipos Erro - All" ON public.tipos_erro FOR ALL TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
)
WITH CHECK (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

-- ========== ESTOQUE PEÇAS ==========
CREATE POLICY "Estoque - Select" ON public.estoque_pecas FOR SELECT TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

CREATE POLICY "Estoque - All" ON public.estoque_pecas FOR ALL TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
)
WITH CHECK (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

-- ========== MOVIMENTAÇÕES ESTOQUE ==========
CREATE POLICY "Movimentações - Select" ON public.estoque_movimentacoes FOR SELECT TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

CREATE POLICY "Movimentações - Insert" ON public.estoque_movimentacoes FOR INSERT TO authenticated
WITH CHECK (
  public.get_user_role() = 'admin'
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

-- ========== RELATÓRIOS ==========
DROP POLICY IF EXISTS "Relatórios - Admin total" ON public.relatorios;
CREATE POLICY "Relatórios - All" ON public.relatorios FOR ALL TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR user_id = auth.uid()
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
)
WITH CHECK (
  public.get_user_role() = 'admin'
  OR user_id = auth.uid()
  OR cidade_id = public.get_user_cidade_id()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
);

-- ========== PROFILES ==========
CREATE POLICY "Perfil - Select" ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id OR public.get_user_role() = 'admin');

CREATE POLICY "Perfil - Update" ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = id OR public.get_user_role() = 'admin');

-- ============================================
-- 5. GARANTE PERFIL ADMIN CORRETO
-- ============================================
UPDATE public.profiles
SET role = 'admin', ativo = true, username = 'gabrielrc'
WHERE id = 'b6914992-a709-4c1f-acbb-76e6a3677abc';

UPDATE public.profiles
SET cidade_id = (SELECT id FROM public.cidades WHERE ativa = true ORDER BY nome LIMIT 1)
WHERE id = 'b6914992-a709-4c1f-acbb-76e6a3677abc' AND cidade_id IS NULL;

-- ============================================
-- 6. VERIFICAÇÃO FINAL
-- ============================================
SELECT id, username, role, cidade_id, ativo
FROM public.profiles WHERE id = 'b6914992-a709-4c1f-acbb-76e6a3677abc';