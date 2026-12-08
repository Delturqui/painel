-- Trigger para enviar Push Notification quando novo relatório é criado
-- Requer: Edge Function "send-push-notification" deployada
-- Execute no Supabase SQL Editor APÓS deployar a Edge Function

-- Função para chamar Edge Function via HTTP
CREATE OR REPLACE FUNCTION public.notify_new_relatorio()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_cidade_id UUID;
  v_payload JSONB;
  v_response JSONB;
BEGIN
  -- Só executa no INSERT
  IF TG_OP <> 'INSERT' THEN
    RETURN NEW;
  END IF;

  v_cidade_id := NEW.cidade_id;

  -- Prepara payload da notificação
  v_payload := jsonb_build_object(
    'cidadeId', v_cidade_id,
    'payload', jsonb_build_object(
      'title', '🔔 Nova Ocorrência Recebida',
      'body', 'Parquímetro ' || COALESCE(NEW.parquimetro_id::text, 'N/A') || ' - Nova ocorrência registrada',
      'tag', 'relatorio-' || NEW.id,
      'data', jsonb_build_object(
        'relatorioId', NEW.id,
        'cidadeId', v_cidade_id,
        'url', '/ver-relatorios.html'
      ),
      'actions', jsonb_build_array(
        jsonb_build_object('action', 'open', 'title', 'Ver Ocorrência'),
        jsonb_build_object('action', 'dismiss', 'title', 'Dispensar')
      )
    )
  );

  -- Chama Edge Function via pg_net (requer extensão pg_net habilitada)
  -- NOTA: Se pg_net não estiver disponível, use um cron job ou processe via aplicação
  BEGIN
    -- Tentativa com pg_net (se disponível)
    PERFORM net.http_post(
      url := current_setting('app.edge_function_url', true) || '/functions/v1/send-push-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || current_setting('app.service_role_key', true)
      ),
      body := v_payload,
      timeout_milliseconds := 5000
    );
  EXCEPTION WHEN OTHERS THEN
    -- Log do erro mas não falha a transação
    RAISE NOTICE 'Falha ao enviar push notification: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

-- Trigger na tabela relatorios
DROP TRIGGER IF EXISTS trigger_notify_new_relatorio ON public.relatorios;
CREATE TRIGGER trigger_notify_new_relatorio
  AFTER INSERT ON public.relatorios
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_new_relatorio();

-- Configurações necessárias (execute uma vez no SQL Editor):
-- 1. Habilite extensão pg_net: CREATE EXTENSION IF NOT EXISTS pg_net;
-- 2. Configure as variáveis de ambiente do projeto Supabase:
--    - app.edge_function_url = https://SEU_PROJETO.supabase.co
--    - app.service_role_key = SUA_SERVICE_ROLE_KEY
--    (Settings > Edge Functions > Environment Variables)

-- ALTERNATIVA SIMPLES (sem pg_net):
-- Use o Supabase Realtime no cliente + Service Worker
-- O Service Worker recebe o evento 'push' quando o servidor envia
-- Para isso, chame a Edge Function diretamente do cliente após insert:
/*
const { data } = await supabase.from('relatorios').insert([...]).select().single()
await fetch('https://SEU_PROJETO.supabase.co/functions/v1/send-push-notification', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ANON_KEY' },
  body: JSON.stringify({
    cidadeId: data.cidade_id,
    payload: { title: '...', body: '...' }
  })
})
*/