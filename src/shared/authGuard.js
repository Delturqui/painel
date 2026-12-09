import { getSession, getUserRole, getUserCidadeId, onAuthStateChange } from './supabaseClient.js'
import { initNotifications, cleanupNotifications, isNotificationsActive } from './notifications.js'

/**
 * Guards de autenticação e autorização
 */

// Páginas que EXIGEM login
export async function requireAuth(redirectTo = 'login.html') {
  const session = await getSession()
  if (!session) {
    window.location.href = redirectTo
    return null
  }
  return session
}

// Login page - redireciona se JÁ logado
export async function redirectIfAuthenticated(to = 'index.html') {
  const session = await getSession()
  if (session) {
    window.location.href = to
    return session
  }
  return null
}

// Evita inicialização duplicada
let notificationsInitialized = false

// Listener global de auth (login/logout)
export function setupGlobalAuthListener() {
  onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_OUT') {
      cleanupNotifications()
      notificationsInitialized = false
      if (!window.location.pathname.endsWith('login.html')) {
        window.location.href = 'login.html'
      }
    }

    if (event === 'SIGNED_IN' && session) {
      // Inicializa notificações para técnicos automaticamente (apenas uma vez)
      if (!notificationsInitialized && !isNotificationsActive()) {
        notificationsInitialized = true
        await initNotifications()
      }
    }
  })
}

// Verifica se usuário tem role específica
export async function requireRole(allowedRoles, redirectTo = 'index.html') {
  const role = await getUserRole()
  if (!allowedRoles.includes(role)) {
    window.location.href = redirectTo
    return false
  }
  return true
}

// Verifica se usuário tem acesso à cidade (para páginas de cidade específica)
export async function requireCidadeAccess(cidadeId, redirectTo = 'index.html') {
  const role = await getUserRole()
  const userCidadeId = await getUserCidadeId()
  const userRegionalId = await getUserRegionalId()

  // Admin acessa tudo
  if (role === 'admin') return true

  // Gerente acessa cidades da sua regional
  if (role === 'gerente') {
    // A verificação real é via RLS, mas podemos checar aqui para UX
    return true // RLS vai bloquear se não tiver acesso
  }

  // Técnico só acessa sua cidade
  if (role === 'tecnico') {
    if (userCidadeId !== cidadeId) {
      window.location.href = redirectTo
      return false
    }
    return true
  }

  return false
}

// Retorna info do usuário atual para exibição
export async function getCurrentUserInfo() {
  const [role, cidadeId, regionalId] = await Promise.all([
    getUserRole(),
    getUserCidadeId(),
    getUserRegionalId()
  ])
  return { role, cidadeId, regionalId }
}

// Debug global - expõe funções para Console
if (typeof window !== 'undefined') {
  window.__debugAuth = {
    getUserRole,
    getUserCidadeId,
    getProfile: async () => {
      const { getProfile } = await import('./supabaseClient.js')
      return getProfile()
    },
    refreshSession: async () => {
      const { supabase } = await import('./supabaseClient.js')
      return supabase.auth.refreshSession()
    },
    getSupabase: async () => {
      const { supabase } = await import('./supabaseClient.js')
      return supabase
    }
  }
}