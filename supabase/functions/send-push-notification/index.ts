// supabase/functions/send-push-notification/index.ts
// Edge Function para enviar Push Notifications via Web Push Protocol
// Deploy: supabase functions deploy send-push-notification --no-verify-jwt

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// Use esm.sh for web-push (proper ESM exports for Deno Edge Runtime)
import webPush from 'https://esm.sh/web-push@3.6.6'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

// Configuração do Web Push
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@painelmanutencao.com'

if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.warn('VAPID keys não configuradas - push notifications não funcionarão')
}

// FIX: esm.sh exports WebPush class as default
const pushClient = new webPush()
pushClient.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

interface PushPayload {
  title: string
  body: string
  data?: Record<string, any>
  icon?: string
  badge?: string
  tag?: string
  actions?: Array<{ action: string; title: string }>
}

interface RequestBody {
  userIds?: string[]        // Enviar para usuários específicos
  cidadeId?: string         // Enviar para todos técnicos de uma cidade
  payload: PushPayload
}

serve(async (req) => {
  // CORS preflight - deve retornar 200 OK
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Access-Control-Max-Age': '86400'
      }
    })
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { userIds, cidadeId, payload }: RequestBody = await req.json()

    if (!payload || !payload.title || !payload.body) {
      return new Response(
        JSON.stringify({ error: 'Payload inválido: title e body são obrigatórios' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Busca subscriptions
    let query = supabase.from('push_subscriptions').select('user_id, subscription')

    if (userIds && userIds.length > 0) {
      query = query.in('user_id', userIds)
    } else if (cidadeId) {
      // Busca técnicos da cidade
      const { data: tecnicos } = await supabase
        .from('profiles')
        .select('id')
        .eq('role', 'tecnico')
        .eq('cidade_id', cidadeId)

      if (tecnicos && tecnicos.length > 0) {
        query = query.in('user_id', tecnicos.map(t => t.id))
      } else {
        return new Response(
          JSON.stringify({ success: true, sent: 0, message: 'Nenhum técnico encontrado na cidade' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    } else {
      return new Response(
        JSON.stringify({ error: 'Forneça userIds ou cidadeId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { data: subscriptions, error: subError } = await query

    if (subError) throw subError

    if (!subscriptions || subscriptions.length === 0) {
      return new Response(
        JSON.stringify({ success: true, sent: 0, message: 'Nenhuma subscription encontrada' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Prepara notificação
    const notification = {
      title: payload.title,
      body: payload.body,
      icon: payload.icon || '/icons/icon-192.png',
      badge: payload.badge || '/icons/icon-72.png',
      vibrate: [200, 100, 200],
      tag: payload.tag || `relatorio-${Date.now()}`,
      data: payload.data || {},
      requireInteraction: true,
      actions: payload.actions || [
        { action: 'open', title: 'Ver Ocorrência' },
        { action: 'dismiss', title: 'Dispensar' }
      ]
    }

    // Envia para cada subscription
    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await pushClient.sendNotification(
            sub.subscription,
            JSON.stringify(notification)
          )
          return { userId: sub.user_id, success: true }
        } catch (pushError) {
          // Se subscription expirada (410), remove do banco
          if (pushError.statusCode === 410) {
            await supabase.from('push_subscriptions').delete().eq('user_id', sub.user_id)
            console.log(`Subscription expirada removida: ${sub.user_id}`)
          }
          return { userId: sub.user_id, success: false, error: pushError.message }
        }
      })
    )

    const sent = results.filter(r => r.status === 'fulfilled' && r.value.success).length
    const failed = results.length - sent

    console.log(`Push enviado: ${sent} sucessos, ${failed} falhas`)

    return new Response(
      JSON.stringify({ success: true, sent, failed, total: results.length }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Erro ao enviar push:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})