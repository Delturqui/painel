// src/shared/notifications.js
import { supabase } from './supabaseClient.js'
import { getUserRole, getUserCidadeId, onAuthStateChange } from './supabaseClient.js'
import { showToast as toast } from './ui.js'

let notificationsChannel = null
let notificationPermission = 'default'
let pushSubscription = null
let swRegistration = null

// VAPID Public Key - gerar com: npx web-push generate-vapid-keys
// Coloque a chave pública aqui (ex: 'BEl62iUYg...')
const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY || null

/**
 * Registra o Service Worker
 */
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    console.warn('[Notifications] Service Worker não suportado')
    return null
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    console.log('[Notifications] Service Worker registrado:', registration.scope)

    // Aguarda SW ficar ativo (necessário para push)
    if (registration.installing) {
      await new Promise(resolve => {
        registration.installing.addEventListener('statechange', e => {
          if (e.target.state === 'activated') resolve()
        })
      })
    } else if (registration.waiting) {
      await new Promise(resolve => {
        registration.waiting.addEventListener('statechange', e => {
          if (e.target.state === 'activated') resolve()
        })
      })
    } else if (registration.active) {
      // Já ativo
    } else {
      // Fallback: aguarda navigator.serviceWorker.ready
      await navigator.serviceWorker.ready
    }

    return registration
  } catch (error) {
    console.error('[Notifications] Erro ao registrar SW:', error)
    return null
  }
}

/**
 * Converte VAPID key para Uint8Array
 */
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  return Uint8Array.from([...rawData].map(char => char.charCodeAt(0)))
}

/**
 * Inscreve no Push API para notificações em background
 */
async function subscribeToPush(registration) {
  if (!VAPID_PUBLIC_KEY) {
    console.log('[Notifications] VAPID key não configurada, push desabilitado')
    return null
  }

  try {
    // Verifica se já tem subscription
    let subscription = await registration.pushManager.getSubscription()

    if (!subscription) {
      // Cria nova subscription
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      })
      console.log('[Notifications] Nova push subscription criada')
    } else {
      console.log('[Notifications] Push subscription já existe')
    }

    // Salva subscription no banco (para o backend enviar pushes)
    await savePushSubscription(subscription)

    return subscription
  } catch (error) {
    console.error('[Notifications] Erro ao inscrever no push:', error)
    return null
  }
}

/**
 * Salva push subscription no Supabase
 */
async function savePushSubscription(subscription) {
  const user = await (await import('./supabaseClient.js')).getUser()
  if (!user) return

  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({
      user_id: user.id,
      subscription: subscription.toJSON(),
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' })

  if (error) console.error('[Notifications] Erro ao salvar subscription:', error)
}

/**
 * Inicializa o sistema de notificações para técnicos
 * Deve ser chamado após login bem-sucedido
 */
export async function initNotifications() {
  const role = await getUserRole()
  const cidadeId = await getUserCidadeId()

  // Só técnicos recebem notificações de novas ocorrências
  if (role !== 'tecnico') {
    console.log('[Notifications] Usuário não é técnico, notificações desativadas')
    return { success: false, reason: 'not_tecnico' }
  }

  if (!cidadeId) {
    console.warn('[Notifications] Técnico sem cidade atribuída')
    return { success: false, reason: 'no_cidade' }
  }

  // 1. Registra Service Worker (para PWA + Push)
  swRegistration = await registerServiceWorker()

  // 2. Solicita permissão de notificação do navegador
  await requestNotificationPermission()

  // 3. Inscreve no Push API (para notificações com app fechado)
  if (swRegistration) {
    pushSubscription = await subscribeToPush(swRegistration)
  }

  // 4. Inscreve no canal Realtime para novos relatórios da cidade do técnico
  subscribeToNewRelatorios(cidadeId)

  console.log('[Notifications] Sistema de notificações iniciado para técnico na cidade:', cidadeId)
  return { success: true, cidadeId, pushEnabled: !!pushSubscription }
}

/**
 * Solicita permissão para notificações do sistema
 */
async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    console.warn('[Notifications] Navegador não suporta notificações')
    return
  }

  if (Notification.permission === 'default') {
    const permission = await Notification.requestPermission()
    notificationPermission = permission
    console.log('[Notifications] Permissão:', permission)
  } else {
    notificationPermission = Notification.permission
  }
}

/**
 * Inscreve no canal Realtime para INSERTs na tabela relatorios
 * Filtrado pela cidade do técnico
 */
function subscribeToNewRelatorios(cidadeId) {
  // Remove canal anterior se existir
  if (notificationsChannel) {
    supabase.removeChannel(notificationsChannel)
  }

  console.log('[Notifications] Tentando conectar Realtime para cidade:', cidadeId)
  console.log('[Notifications] Supabase URL:', import.meta.env.VITE_SUPABASE_URL)

  notificationsChannel = supabase
    .channel(`notifications:tecnico:${cidadeId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'relatorios',
        filter: `cidade_id=eq.${cidadeId}`
      },
      (payload) => {
        console.log('[Notifications] 🔔 EVENTO INSERT RECEBIDO:', JSON.stringify(payload, null, 2))
        handleNewRelatorio(payload)
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'relatorios',
        filter: `cidade_id=eq.${cidadeId}`
      },
      (payload) => {
        console.log('[Notifications] 📡 QUALQUER evento realtime:', payload.eventType, payload.new?.id)
      }
    )
    .subscribe((status, err) => {
      console.log('[Notifications] Status Realtime:', status, err ? `Erro: ${err.message}` : '')
      if (status === 'SUBSCRIBED') {
        toast('Notificações em tempo real ativadas', 'success', 3000)
      } else if (status === 'CHANNEL_ERROR') {
        const msg = err?.message || 'Erro de conexão Realtime'
        console.error('[Notifications] Erro Realtime:', err)
        toast(`Erro Realtime: ${msg}`, 'error')
      } else if (status === 'TIMED_OUT') {
        console.error('[Notifications] Timeout na conexão Realtime')
        toast('Timeout ao conectar notificações', 'error')
      } else if (status === 'CLOSED') {
        console.log('[Notifications] Canal fechado')
      }
    })

  console.log('[Notifications] Canal criado, aguardando SUBSCRIBED...')
}

/**
 * Handler para novo relatório recebido via Realtime
 */
async function handleNewRelatorio(payload) {
  console.log('[Notifications] handleNewRelatorio CHAMADO', payload)

  const novoRelatorio = payload.new
  if (!novoRelatorio) {
    console.warn('[Notifications] payload.new é undefined', payload)
    return
  }

  console.log('[Notifications] Nova ocorrência recebida:', novoRelatorio)

  // Busca detalhes do parquímetro para mostrar número
  let parquimetroInfo = `Parquímetro ${novoRelatorio.parquimetro_id}`
  let tipoErroInfo = novoRelatorio.tipo_erro_id || 'Erro não especificado'

  try {
    const { data: parquimetro } = await supabase
      .from('parquimetros')
      .select('numero, localizacao')
      .eq('id', novoRelatorio.parquimetro_id)
      .single()

    if (parquimetro) {
      parquimetroInfo = `Parquímetro ${parquimetro.numero} (${parquimetro.localizacao || 'sem localização'})`
    }
  } catch (e) {
    console.debug('[Notifications] Não buscou parquímetro:', e)
  }

  try {
    const { data: tipoErro } = await supabase
      .from('tipos_erro')
      .select('codigo, descricao')
      .eq('id', novoRelatorio.tipo_erro_id)
      .single()

    if (tipoErro) {
      tipoErroInfo = `${tipoErro.codigo} - ${tipoErro.descricao}`
    }
  } catch (e) {
    console.debug('[Notifications] Não buscou tipo erro:', e)
  }

  // Notificação do sistema (fora do app)
  showSystemNotification(novoRelatorio, parquimetroInfo, tipoErroInfo)

  // Toast dentro do app
  showInAppNotification(parquimetroInfo, tipoErroInfo)

  // Som de notificação (opcional)
  playNotificationSound()
}

/**
 * Mostra notificação nativa do sistema operacional
 */
function showSystemNotification(relatorio, parquimetroInfo, tipoErroInfo) {
  if (notificationPermission !== 'granted') return

  const title = '🔔 Nova Ocorrência Recebida'
  const options = {
    body: `${parquimetroInfo} - ${tipoErroInfo}`,
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag: `relatorio-${relatorio.id}`,
    requireInteraction: true,
    data: {
      relatorioId: relatorio.id,
      url: window.location.origin + '/ver-relatorios.html'
    }
  }

  const notification = new Notification(title, options)

  notification.onclick = () => {
    window.focus()
    window.location.href = '/ver-relatorios.html'
    notification.close()
  }

  // Auto-fechar após 10 segundos se não interagir
  setTimeout(() => notification.close(), 10000)
}

/**
 * Mostra toast dentro da aplicação
 */
function showInAppNotification(parquimetroInfo, tipoErroInfo) {
  const msg = `🆕 Nova ocorrência: ${parquimetroInfo} - ${tipoErroInfo}`
  toast(msg, 'info', 8000)

  updateNotificationBadge(1)
}

/**
 * Toca som de notificação sutil
 */
function playNotificationSound() {
  try {
    // Usa Web Audio API para som simples (sem arquivo externo)
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    const oscillator = audioCtx.createOscillator()
    const gainNode = audioCtx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(audioCtx.destination)

    oscillator.frequency.value = 800
    oscillator.type = 'sine'

    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime)
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5)

    oscillator.start(audioCtx.currentTime)
    oscillator.stop(audioCtx.currentTime + 0.5)
  } catch (e) {
    // Silencioso se falhar (navegador pode bloquear AudioContext)
    console.debug('[Notifications] Não foi possível tocar som:', e)
  }
}

/**
 * Atualiza badge de notificação na UI (ex: no header/dashboard)
 */
function updateNotificationBadge(increment = 1) {
  const badge = document.getElementById('notification-badge')
  if (badge) {
    const current = parseInt(badge.textContent || '0', 10)
    badge.textContent = current + increment
    badge.hidden = false
  }

  // Dispara evento customizado para outros componentes reagirem
  window.dispatchEvent(new CustomEvent('notification:new', {
    detail: { count: increment }
  }))
}

/**
 * Limpa o badge de notificação
 */
export function clearNotificationBadge() {
  const badge = document.getElementById('notification-badge')
  if (badge) {
    badge.textContent = '0'
    badge.hidden = true
  }
}

/**
 * Desinscreve e limpa recursos (chamar no logout)
 */
export async function cleanupNotifications() {
  if (notificationsChannel) {
    supabase.removeChannel(notificationsChannel)
    notificationsChannel = null
    console.log('[Notifications] Canal removido, notificações limpas')
  }

  // Remove push subscription do banco
  if (pushSubscription) {
    try {
      const user = await (await import('./supabaseClient.js')).getUser()
      if (user) {
        await supabase.from('push_subscriptions').delete().eq('user_id', user.id)
      }
    } catch (e) {
      console.error('[Notifications] Erro ao remover subscription:', e)
    }
    pushSubscription = null
  }
}

/**
 * Verifica se notificações estão ativas
 */
export function isNotificationsActive() {
  return notificationsChannel !== null
}

// Listener global de auth para limpar no logout
onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') {
    cleanupNotifications()
  }
})

// Exporta para uso em console/debug
window.__notifications = {
  init: initNotifications,
  cleanup: cleanupNotifications,
  isActive: isNotificationsActive,
  clearBadge: clearNotificationBadge
}