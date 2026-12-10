import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// web-push via esm.sh - funciona no Deno Edge Runtime
import webPush from 'https://esm.sh/web-push@3.6.6'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@painelmanutencao.com'

if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.warn('VAPID keys não configuradas - push notifications não funcionarão')
}

// Configura web-push (biblioteca cuida de VAPID/JWT/crypto)
webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
  icon?: string;
  badge?: string;
  tag?: string;
  actions?: Array<{ action: string; title: string }>
}
interface RequestBody {
  userIds?: string[];
  cidadeId?: string;
  payload: PushPayload
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: { ...corsHeaders, 'Access-Control-Max-Age': '86400' } })

  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { userIds, cidadeId, payload }: RequestBody = await req.json()

    if (!payload?.title || !payload?.body) {
      return new Response(JSON.stringify({ error: 'title e body obrigatórios' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    let query = supabase.from('push_subscriptions').select('user_id, subscription')

    if (userIds?.length) {
      query = query.in('user_id', userIds)
    } else if (cidadeId) {
      const { data: tecnicos, error: techError } = await supabase
        .from('profiles')
        .select('id')
        .in('role', ['tecnico', 'admin'])
        .eq('cidade_id', cidadeId)

      if (techError) {
        console.error('Erro ao buscar técnicos:', techError)
        return new Response(JSON.stringify({ error: 'Erro ao buscar técnicos' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }

      if (tecnicos?.length) {
        query = query.in('user_id', tecnicos.map(t => t.id))
      } else {
        return new Response(JSON.stringify({ success: true, sent: 0, message: 'Nenhum técnico/admin na cidade' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }
    } else {
      return new Response(JSON.stringify({ error: 'Forneça userIds ou cidadeId' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    const { data: subscriptions, error: subError } = await query
    if (subError) throw subError
    if (!subscriptions?.length) {
      return new Response(JSON.stringify({ success: true, sent: 0, message: 'Sem subscriptions' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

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

    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          // web-push.sendNotification cuida de tudo (VAPID, crypto, headers)
          await webPush.sendNotification(sub.subscription, JSON.stringify(notification))
          return { userId: sub.user_id, success: true }
        } catch (pushError) {
          console.error('Push error:', pushError)
          if (pushError.statusCode === 410 || pushError.statusCode === 404) {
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
    console.error('Erro:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})