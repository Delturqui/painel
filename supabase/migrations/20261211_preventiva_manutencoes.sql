-- Tabela para manutenções preventivas
CREATE TABLE IF NOT EXISTS public.preventiva_manutencoes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  cidade_id UUID NOT NULL REFERENCES public.cidades(id) ON DELETE CASCADE,
  parquimetro_id UUID NOT NULL REFERENCES public.parquimetros(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('interna', 'externa')),
  semana INT NOT NULL CHECK (semana BETWEEN 1 AND 4),
  mes INT NOT NULL CHECK (mes BETWEEN 1 AND 12),
  ano INT NOT NULL,
  servicos_realizados TEXT[], -- ex: ['wd', 'limpa_contato']
  foto_url TEXT, -- apenas para externa
  observacao TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(parquimetro_id, tipo, semana, mes, ano) -- uma por parquimetro/tipo/semana/mês/ano
);

-- RLS
ALTER TABLE public.preventiva_manutencoes ENABLE ROW LEVEL SECURITY;

-- Técnico vê/insere apenas da sua cidade
CREATE POLICY "Técnico preventiva - Select" ON public.preventiva_manutencoes
  FOR SELECT TO authenticated
  USING (
    public.get_user_role() = 'admin'
    OR cidade_id = public.get_user_cidade_id()
    OR (public.get_user_role() = 'gerente' AND cidade_id IN (
      SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
    ))
  );

CREATE POLICY "Técnico preventiva - Insert/Update" ON public.preventiva_manutencoes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_user_role() = 'admin'
    OR (cidade_id = public.get_user_cidade_id() AND user_id = auth.uid())
    OR (public.get_user_role() = 'gerente' AND cidade_id IN (
      SELECT cidade_id FROM public.cidade_regional WHERE regional_id = public.get_user_regional_id()
    ))
  );

-- Admin total
CREATE POLICY "Admin preventiva - All" ON public.preventiva_manutencoes
  FOR ALL TO authenticated
  USING (public.get_user_role() = 'admin')
  WITH CHECK (public.get_user_role() = 'admin');

-- Trigger updated_at
CREATE TRIGGER update_preventiva_manutencoes_updated_at
  BEFORE UPDATE ON public.preventiva_manutencoes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Comentários
COMMENT ON TABLE public.preventiva_manutencoes IS 'Manutenções preventivas semanais (interna/externa) por parquímetro';
COMMENT ON COLUMN public.preventiva_manutencoes.tipo IS 'interna ou externa';
COMMENT ON COLUMN public.preventiva_manutencoes.semana IS 'Semana do mês (1 a 4)';
COMMENT ON COLUMN public.preventiva_manutencoes.ano IS 'Ano da manutenção';
COMMENT ON COLUMN public.preventiva_manutencoes.servicos_realizados IS 'Array de serviços: wd, limpa_contato, etc';
COMMENT ON COLUMN public.preventiva_manutencoes.foto_url IS 'URL da foto (apenas para tipo externa)';

-- Storage bucket para fotos da preventiva
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('preventiva-fotos', 'preventiva-fotos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Políticas de storage para preventiva-fotos
CREATE POLICY "Preventiva fotos - Select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'preventiva-fotos');

CREATE POLICY "Preventiva fotos - Insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'preventiva-fotos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Preventiva fotos - Update/Delete" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'preventiva-fotos' AND auth.uid()::text = (storage.foldername(name))[1]);