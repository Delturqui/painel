-- ============================================
-- CRIA PERFIL DE TÉCNICO: marcelorc (Rio Claro)
-- Execute TUDO no SQL Editor do Supabase
-- ============================================

-- PASSO 1: Crie o usuário no Auth PRIMEIRO (via Dashboard ou SQL)
-- Opção A: Via Dashboard (recomendado)
--   Supabase Dashboard > Authentication > Users > Add User
--   Email: marcelorc@painel.local
--   Password: Marcel0rc@2024
--   Desmarque "Auto Confirm User"
--   Copie o UUID gerado e substitua abaixo

-- Opção B: Via SQL (requer service_role key - use com cuidado)
-- SELECT auth.create_user('marcelorc@painel.local', 'Marcel0rc@2024', '{"username": "marcelorc"}');

-- PASSO 2: Substitua 'UUID_DO_USUARIO_AUTH' pelo UUID real do passo 1
-- PASSO 3: Execute este INSERT

INSERT INTO public.profiles (
  id,
  username,
  role,
  ativo,
  cidade_id,
  created_at,
  updated_at
) VALUES (
  'UUID_DO_USUARIO_AUTH',  -- <<< SUBSTITUA PELO UUID DO AUTH (ex: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890')
  'marcelorc',
  'tecnico',
  true,
  (SELECT id FROM public.cidades WHERE nome ILIKE 'rio claro' AND ativa = true LIMIT 1),  -- Cidade: Rio Claro
  now(),
  now()
) ON CONFLICT (id) DO UPDATE SET
  username = EXCLUDED.username,
  role = EXCLUDED.role,
  ativo = EXCLUDED.ativo,
  cidade_id = EXCLUDED.cidade_id,
  updated_at = now();

-- PASSO 4: Verificação
SELECT id, username, role, cidade_id, ativo
FROM public.profiles
WHERE username = 'marcelorc';

-- ============================================
-- RESUMO RÁPIDO:
-- 1. Dashboard > Auth > Users > Add User
--    Email: marcelorc@painel.local
--    Senha: Marcel0rc@2024
-- 2. Copie o UUID (ex: a1b2c3d4-e5f6-7890-abcd-ef1234567890)
-- 3. Substitua 'UUID_DO_USUARIO_AUTH' acima
-- 4. Execute este script no SQL Editor
-- ============================================