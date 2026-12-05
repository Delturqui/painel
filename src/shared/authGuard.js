import { getSession, onAuthStateChange } from './supabaseClient.js'

/**
 * Guards de autenticação para proteger páginas
 * Uso: importe e chame no topo do script de cada página
 */

/**
 * Páginas que EXIGEM login (index, enviar-relatorio, ver-relatorios)
 * Redireciona para login.html se não autenticado
 */
export async function requireAuth(redirectTo = 'login.html') {
  const session = await getSession()
  if (!session) {
    window.location.href = redirectTo
    return null
  }
  return session
}

/**
 * Página de login - redireciona para index.html se JÁ logado
 */
export async function redirectIfAuthenticated(to = 'index.html') {
  const session = await getSession()
  if (session) {
    window.location.href = to
    return session
  }
  return null
}

/**
 * Listener global opcional - redireciona automaticamente no logout
 * Chame uma vez no app (ex: no index.html principal)
 */
export function setupGlobalAuthListener() {
  onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      // Evita loop se já estiver na login
      if (!window.location.pathname.endsWith('login.html')) {
        window.location.href = 'login.html'
      }
    }
  })
}

/**
 * Obtém usuário atual de forma síncrona (após requireAuth)
 */
export function getCurrentUser() {
  const session = getSession()
  return session?.user ?? null
}