-- ============================================
-- CORREÇÃO: VISIBILIDADE POR CIDADE PARA TODOS OS USUÁRIOS
-- Garante que usuários da mesma cidade vejam todos os dados (relatórios, parquímetros, erros, estoque)
-- Execute no SQL Editor do Supabase
-- ============================================

-- ============================================
-- 1. VERIFICAÇÃO DOS PERFIS (não força admin para cidade específica)
-- ============================================
SELECT id, username, role, cidade_id, ativo
FROM public.profiles
WHERE username IN ('gabrielrc', 'marcelorc');
-- Admin NÃO precisa de cidade_id fixa (pode ser NULL)
-- Técnico DEVE ter cidade_id = Rio Claro

-- ============================================
-- 2. REMOVER TODAS POLICIES DE RELATÓRIOS (nomes conhecidos + genéricos)
-- ============================================
DROP POLICY IF EXISTS "Relatórios - Admin All" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - All" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Select por escopo" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Insert próprio" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Update por role" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Select por cidade" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Insert por cidade" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Update por role" ON public.relatorios;

-- Remove qualquer policy restante na tabela relatorios (limpeza total)
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'relatorios' AND schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.relatorios', pol.policyname);
  END LOOP;
END $$;

-- ============================================
-- 3. NOVAS POLICIES DE RELATÓRIOS - SIMPLES E CLARAS
-- ============================================

-- SELECT: Admin vê tudo | Gerente vê regional | Técnico vê sua cidade
CREATE POLICY "Relatórios - Select por cidade" ON public.relatorios
FOR SELECT TO authenticated
USING (
  public.is_admin()
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR cidade_id = public.get_user_cidade_id()
);

-- INSERT:
-- - Admin: pode inserir em QUALQUER cidade (cidade_id é opcional no payload, mas deve ser válida se fornecida)
-- - Gerente: pode inserir nas cidades da sua regional
-- - Técnico: só pode inserir na sua cidade
CREATE POLICY "Relatórios - Insert por cidade" ON public.relatorios
FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin()  -- Admin insere em qualquer cidade
  OR (public.get_user_role() = 'gerente' AND cidade_id IN (
    SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
  ))
  OR (public.get_user_role() = 'tecnico' AND cidade_id = public.get_user_cidade_id())
);

-- UPDATE:
-- - Admin/Gerente: pode atualizar qualquer relatório em aberto na sua cidade/regional
-- - Técnico: só pode atualizar SEU PRÓPRIO relatório em aberto
CREATE POLICY "Relatórios - Update por role" ON public.relatorios
FOR UPDATE TO authenticated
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
-- 4. LIMPAR POLICIES DAS OUTRAS TABELAS TAMBÉM (evita erro "already exists")
-- ============================================
DO $$
DECLARE
  pol RECORD;
  tbl TEXT;
BEGIN
  FOR tbl IN SELECT * FROM unnest(ARRAY['parquimetros','tipos_erro','estoque_pecas','estoque_movimentacoes'])
  LOOP
    FOR pol IN EXECUTE format('SELECT policyname FROM pg_policies WHERE tablename = %L AND schemaname = ''public''', tbl)
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;
END $$;

-- ============================================
-- 5. RECRIAR POLICIES CORRETAS PARA TODAS AS TABELAS
-- ============================================

-- PARQUÍMETROS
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

-- TIPOS DE ERRO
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

-- ESTOQUE PEÇAS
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

-- MOVIMENTAÇÕES ESTOQUE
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
-- 6. VERIFICAÇÃO FINAL
-- ============================================
SELECT '=== PERFIS ===' as info;
SELECT id, username, role, cidade_id, ativo
FROM public.profiles
WHERE username IN ('gabrielrc', 'marcelorc');

SELECT '=== POLICIES RELATORIOS ===' as info;
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'relatorios' AND schemaname = 'public';

SELECT '=== TESTE VISIBILIDADE (execute como marcelorc) ===' as info;
-- SELECT * FROM public.relatorios WHERE cidade_id = (SELECT cidade_id FROM public.profiles WHERE username = 'marcelorc');

-- ============================================
-- RESUMO DO QUE ISSO CORRIGE:
-- ============================================
-- 1. Remove TODAS policies antigas (evita erro "already exists")
-- 2. Recria policies com hierarquia correta:
--    - Admin: vê/insere em TUDO
--    - Gerente: vê/insere na sua REGIONAL
--    - Técnico: vê/insere apenas na sua CIDADE
-- 3. Aplica a TODAS as tabelas: relatorios, parquimetros, tipos_erro, estoque_pecas, estoque_movimentacoes
-- 4. Técnico (marcelorc) DEVE ter cidade_id = Rio Claro no perfil
-- ============================================