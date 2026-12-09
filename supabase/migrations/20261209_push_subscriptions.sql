-- Push Subscriptions para notificações em background (PWA)
-- Execute no Supabase SQL Editor

-- Função helper para updated_at (se não existir)
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Tabela para armazenar push subscriptions dos usuários
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subscription JSONB NOT NULL, -- PushSubscription object
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- RLS
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Usuário só vê/gerencia sua própria subscription
CREATE POLICY "Users can manage own push subscription"
  ON public.push_subscriptions
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Admin vê todas
CREATE POLICY "Admin can view all push subscriptions"
  ON public.push_subscriptions
  FOR SELECT
  USING (public.is_admin());

-- Trigger para updated_at
CREATE TRIGGER update_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Índice para buscas rápidas
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);

-- Comentário
COMMENT ON TABLE public.push_subscriptions IS 'Armazena push subscriptions para notificações PWA em background';
COMMENT ON COLUMN public.push_subscriptions.subscription IS 'Objeto PushSubscription (endpoint, keys p256dh, auth)';