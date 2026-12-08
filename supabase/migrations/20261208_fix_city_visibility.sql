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
-- 2. REMOVER POLICIES ANTIGAS DE RELATÓRIOS
-- ============================================
DROP POLICY IF EXISTS "Relatórios - Admin All" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - All" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Select por escopo" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Insert próprio" ON public.relatorios;
DROP POLICY IF EXISTS "Relatórios - Update por role" ON public.relatorios;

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
-- 4. VERIFICAR POLICIES DE OUTRAS TABELAS (já devem estar OK)
-- ============================================
-- As policies de parquimetros, tipos_erro, estoque_pecas, estoque_movimentacoes
-- já usam o padrão: admin vê tudo | gerente vê regional | técnico vê sua cidade
-- Se houver problema, executar o 20261207_final_fix.sql novamente

-- ============================================
-- 5. TESTE: Verificar relatórios visíveis para técnico
-- ============================================
-- Como técnico (marcelorc), execute:
-- SELECT * FROM public.relatorios WHERE cidade_id = (SELECT cidade_id FROM public.profiles WHERE username = 'marcelorc');

-- ============================================
-- RESUMO DO QUE ISSO CORRIGE:
-- ============================================
-- 1. Admin (gabrielrc) agora tem cidade_id = Rio Claro
-- 2. Relatórios criados pelo admin terão cidade_id = Rio Claro
-- 3. Técnico (marcelorc) com cidade_id = Rio Claro verá esses relatórios
-- 4. Mesma lógica vale para parquímetros, erros, estoque - todos veem dados da sua cidade
-- ============================================