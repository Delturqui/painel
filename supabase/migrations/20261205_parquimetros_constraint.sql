-- Migração: Atualiza constraint dos parquímetros para lista específica
-- Execute no SQL Editor do Supabase Dashboard

-- 1. Remove constraint antiga (1-40)
alter table public.relatorios
drop constraint if exists relatorios_numero_check;

-- 2. Adiciona constraint com números válidos reais
-- Parquímetros: 1-28, 30, 31, 32, 34, 35, 36, 38, 39, 40
-- (não existem: 29, 33, 37)
alter table public.relatorios
add constraint relatorios_numero_check
check (numero in (
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  21, 22, 23, 24, 25, 26, 27, 28,
  30, 31, 32,
  34, 35, 36,
  38, 39, 40
));

-- 3. Recria índice (opcional, garante estatísticas atualizadas)
drop index if exists idx_relatorios_numero;
create index idx_relatorios_numero on public.relatorios(numero);

-- 4. Comentário para documentação
comment on constraint relatorios_numero_check on public.relatorios is
'Parquímetros válidos: 1-28, 30-32, 34-36, 38-40 (não existem 29, 33, 37)';