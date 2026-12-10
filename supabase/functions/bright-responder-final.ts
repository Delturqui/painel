import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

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

// ============================================
// WEB PUSH MANUAL (VAPID + HTTP) - Zero deps
// ============================================

function base64urlEncode(buf: Uint8Array): string {
  return btoa(String.fromCharCode(...buf))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

async function generateVapidToken(audience: string): Promise<string> {
  const header = { typ: 'JWT', alg: 'ES256' }
  const now = Math.floor(Date.now() / 1000)
  const claims = { aud: audience, exp: now + 12 * 3600, sub: VAPID_SUBJECT }
  const encoder = new TextEncoder()
  const headerB64 = base64urlEncode(encoder.encode(JSON.stringify(header)))
  const claimsB64 = base64urlEncode(encoder.encode(JSON.stringify(claims)))
  const unsigned = `${headerB64}.${claimsB64}`
  const privateKey = await crypto.subtle.importKey(
    'pkcs8', base64urlToBuffer(VAPID_PRIVATE_KEY),
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']
  )
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, privateKey, encoder.encode(unsigned)
  )
  const sig = new Uint8Array(signature)
  const r = sig.slice(0, 32), s = sig.slice(32, 64)
  const rawSig = new Uint8Array(64); rawSig.set(r, 0); rawSig.set(s, 32)
  return `${unsigned}.${base64urlEncode(rawSig)}`
}

function base64urlToBuffer(str: string): Uint8Array {
  const padding = '='.repeat((4 - str.length % 4) % 4)
  const base64 = (str + padding).replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64)
  return Uint8Array.from([...binary].map(c => c.charCodeAt(0)))
}

async function sendPush(subscription: any, payload: any): Promise<boolean | 'expired'> {
  try {
    const endpoint = new URL(subscription.endpoint)
    const audience = `${endpoint.protocol}//${endpoint.host}`
    const vapidToken = await generateVapidToken(audience)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'TTL': '86400',
      'Authorization': `vapid t=${vapidToken}, k=${VAPID_PUBLIC_KEY}`
    }
    if (subscription.keys?.p256dh) headers['Encryption'] = `keyid=p256dh;dh=${subscription.keys.p256dh}`
    if (subscription.keys?.auth) headers['Crypto-Key'] = `auth=${subscription.keys.auth}`
    const response = await fetch(subscription.endpoint, { method: 'POST', headers, body: JSON.stringify(payload) })
    if (response.status === 410 || response.status === 404) return 'expired'
    return response.ok
  } catch (e) { console.error('Push error:', e); return false }
}

interface PushPayload { title: string; body: string; data?: Record<string, any>; icon?: string; badge?: string; tag?: string; actions?: Array<{ action: string; title: string }> }
interface RequestBody { userIds?: string[]; cidadeId?: string; payload: PushPayload }

serve(async (req) => {
  // CORS preflight - OBRIGATÓRIO 200 OK
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: { ...corsHeaders, 'Access-Control-Max-Age': '86400' }
    })
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { userIds, cidadeId, payload }: RequestBody = await req.json()

    if (!payload?.title || !payload?.body) {
      return new Response(
        JSON.stringify({ error: 'title e body obrigatórios' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    let query = supabase.from('push_subscriptions').select('user_id, subscription')

    if (userIds?.length) {
      query = query.in('user_id', userIds)
    } else if (cidadeId) {
      // DEBUG: lista TODOS perfis na cidade
      const { data: todosPerfis } = await supabase
        .from('profiles')
        .select('id, username, role, cidade_id')
        .eq('cidade_id', cidadeId)
      console.log('🔍 DEBUG - TODOS perfis na cidade:', JSON.stringify(todosPerfis))

      // Busca técnicos E admins
      const { data: tecnicos, error: techError } = await supabase
        .from('profiles')
        .select('id')
        .in('role', ['tecnico', 'admin'])
        .eq('cidade_id', cidadeId)

      console.log('🔍 DEBUG - Técnicos/admin IDs:', JSON.stringify(tecnicos))
      console.log('🔍 DEBUG - Tech error:', techError)

      if (tecnicos?.length) {
        query = query.in('user_id', tecnicos.map(t => t.id))
      } else {
        return new Response(
          JSON.stringify({ success: true, sent: 0, message: 'Nenhum técnico/admin na cidade' }),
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

    if (!subscriptions?.length) {
      return new Response(
        JSON.stringify({ success: true, sent: 0, message: 'Nenhuma subscription encontrada' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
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
          const result = await sendPush(sub.subscription, notification)
          if (result === 'expired') {
            await supabase.from('push_subscriptions').delete().eq('user_id', sub.user_id)
            console.log(`Subscription expirada removida: ${sub.user_id}`)
            return { userId: sub.user_id, success: false, error: 'expired' }
          }
          return { userId: sub.user_id, success: result }
        } catch (e) {
          return { userId: sub.user_id, success: false, error: e.message }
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