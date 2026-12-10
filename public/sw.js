// public/sw.js - Service Worker para Push Notifications
// Versão do cache - incrementar para forçar atualização
const CACHE_VERSION = 'v1.0.1'
const CACHE_NAME = `manutencao-${CACHE_VERSION}`

// Arquivos para cache offline (apenas HTMLs e manifest - CSS/JS são hashed)
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/login.html',
  '/enviar-relatorio.html',
  '/ver-relatorios.html',
  '/parquimetros.html',
  '/estoque.html',
  '/manifest.json'
]

// ============================================
// INSTALL - Cache assets estáticos
// ============================================
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Cacheando assets estáticos')
        // Cacheia individualmente para não falhar se um der 404
        return Promise.allSettled(
          STATIC_ASSETS.map(url =>
            cache.add(new Request(url, { cache: 'reload' }))
              .catch(err => console.warn('[SW] Falha ao cachear:', url, err))
          )
        )
      })
      .then(() => self.skipWaiting())
  )
})

// ============================================
// ACTIVATE - Limpa caches antigos
// ============================================
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      })
      .then(() => self.clients.claim())
  )
})

// ============================================
// FETCH - Network first, fallback to cache
// ============================================
self.addEventListener('fetch', (event) => {
  // Ignora requests não-GET
  if (event.request.method !== 'GET') return

  // Ignora requests do Supabase (API) - sempre network
  if (event.request.url.includes('supabase.co')) return

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Cacheia respostas válidas
        if (response.ok) {
          const responseClone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone))
        }
        return response
      })
      .catch(() => caches.match(event.request))
  )
})

// ============================================
// PUSH - Recebe notificações do servidor (Push API)
// ============================================
self.addEventListener('push', (event) => {
  if (!event.data) return

  let data
  try {
    data = event.data.json()
  } catch {
    data = { body: event.data.text() }
  }
  console.log('[SW] Push recebido:', data)

  const options = {
    body: data.body || 'Nova ocorrência recebida',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-72.png',
    vibrate: [200, 100, 200],
    tag: data.tag || `relatorio-${data.relatorioId || Date.now()}`,
    data: {
      url: data.url || '/ver-relatorios.html',
      relatorioId: data.relatorioId
    },
    requireInteraction: true,
    actions: [
      { action: 'open', title: 'Ver Ocorrência' },
      { action: 'dismiss', title: 'Dispensar' }
    ]
  }

  event.waitUntil(
    self.registration.showNotification(data.title || '🔔 Nova Ocorrência', options)
  )
})

// ============================================
// NOTIFICATIONCLICK - Abre app ao clicar
// ============================================
self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  if (event.action === 'dismiss') return

  const url = event.notification.data?.url || '/ver-relatorios.html'

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Se já tem janela aberta, foca nela
        for (const client of clientList) {
          if (client.url.includes(self.location.origin) && 'focus' in client) {
            return client.focus()
          }
        }
        // Senão abre nova janela
        return clients.openWindow(url)
      })
  )
})

// ============================================
// NOTIFICATIONCLOSE - Analytics opcional
// ============================================
self.addEventListener('notificationclose', (event) => {
  console.log('[SW] Notificação fechada:', event.notification.tag)
})

// ============================================
// MESSAGE - Comunicação com app principal
// ============================================
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting()
  }

  if (event.data === 'getVersion') {
    event.ports[0].postMessage({ version: CACHE_VERSION })
  }
})

console.log('[SW] Service Worker carregado:', CACHE_VERSION)