-- Adiciona coluna mes que está faltando
ALTER TABLE public.preventiva_manutencoes 
ADD COLUMN IF NOT EXISTS mes INT NOT NULL DEFAULT 1 CHECK (mes BETWEEN 1 AND 12);

-- Recria a UNIQUE constraint incluindo mes
ALTER TABLE public.preventiva_manutencoes 
DROP CONSTRAINT IF EXISTS preventiva_manutencoes_parquimetro_id_tipo_semana_mes_ano_key;

ALTER TABLE public.preventiva_manutencoes 
ADD CONSTRAINT preventiva_manutencoes_parquimetro_id_tipo_semana_mes_ano_key 
UNIQUE (parquimetro_id, tipo, semana, mes, ano);
