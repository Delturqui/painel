-- Migração: RLS colaborativo - todos logados veem/concluem relatórios
-- Execute no SQL Editor do Supabase Dashboard

-- 1. SELECT: todos logados veem TODOS os relatórios
drop policy if exists "Usuário vê seus relatórios" on public.relatorios;
create policy "Logados veem todos os relatórios"
  on public.relatorios for select
  to authenticated
  using (true);

-- 2. UPDATE: qualquer logado pode marcar "Em aberto" -> "Resolvido"
--    Só permite transição Em aberto -> Resolvido, e só colunas status/resposta
drop policy if exists "Usuário atualiza seus relatórios" on public.relatorios;
create policy "Logados concluem relatórios em aberto"
  on public.relatorios for update
  to authenticated
  using (status = 'Em aberto')
  with check (status = 'Resolvido');

-- 3. Restringe UPDATE apenas às colunas status e resposta
revoke update on public.relatorios from authenticated;
grant update (status, resposta) on public.relatorios to authenticated;

-- 4. DELETE: opção A - só o dono deleta (padrão seguro, mantém política original)
--    Se quiser que QUALQUER logado possa apagar, descomente a opção B abaixo
-- drop policy if exists "Usuário deleta seus relatórios" on public.relatorios;
-- create policy "Logados podem deletar qualquer relatório"
--   on public.relatorios for delete
--   to authenticated
--   using (true);

-- 5. Função de stats: só logados
revoke execute on function public.get_relatorios_stats(uuid) from public, anon;
grant execute on function public.get_relatorios_stats(uuid) to authenticated;

-- 6. Revoga acesso anônimo (público não logado)
revoke select on public.relatorios from anon;
revoke select on public.profiles from anon;

-- 7. INSERT continua: cada um cria os seus (policy existente "Usuário insere seus relatórios" já faz isso)
--    Não precisa mudar.