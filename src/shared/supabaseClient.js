import { createClient } from '@supabase/supabase-js'

/**
 * Cliente Supabase singleton com configuração de autenticação persistente
 * Variáveis de ambiente devem ser definidas no .env (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)
 */

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    '❌ Variáveis de ambiente VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY são obrigatórias.\n' +
    'Copie .env.example para .env e preencha com suas credenciais do Supabase Dashboard.'
  )
}

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
})

/**
 * Helpers de autenticação
 */

// Obtém sessão atual (null se não logado)
export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession()
  return session
}

// Obtém usuário atual (null se não logado)
export async function getUser() {
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

// Login com email/senha
export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  return { data, error }
}

// Logout
export async function signOut() {
  const { error } = await supabase.auth.signOut()
  return { error }
}

// Listener de mudanças de auth (login, logout, refresh token)
export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange(callback)
}

/**
 * Helpers de dados (tabela relatorios)
 */

// Inserir relatório
export async function insertRelatorio({ numero, tipoErro }) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  const { data, error } = await supabase
    .from('relatorios')
    .insert([{ numero, tipo_erro: tipoErro, user_id: user.id }])
    .select()
    .single()

  return { data, error }
}

// Buscar relatórios (colaborativo: todos logados veem tudo)
export async function fetchRelatorios({ status, limit = 100, offset = 0 } = {}) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  let query = supabase
    .from('relatorios')
    .select('*')
    // SEM .eq('user_id', user.id) - RLS policy "Logados veem todos os relatórios" já filtra
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (status) {
    query = query.eq('status', status)
  }

  const { data, error } = await query
  return { data, error }
}

// Atualizar relatório (resposta + status)
export async function updateRelatorio(id, { status, resposta }) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  const { data, error } = await supabase
    .from('relatorios')
    .update({ status, resposta })
    .eq('id', id)
    .eq('user_id', user.id) // Garante que só atualiza o próprio
    .select()
    .single()

  return { data, error }
}

// Deletar relatório (opcional)
export async function deleteRelatorio(id) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  const { error } = await supabase
    .from('relatorios')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)

  return { error }
}

// Estatísticas do usuário
export async function getRelatoriosStats() {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  const { data, error } = await supabase.rpc('get_relatorios_stats', {
    p_user_id: user.id
  })

  return { data, error }
}

/**
 * Helpers de perfil/username
 */

// Busca email pelo username (para login com username)
export async function getEmailByUsername(username) {
  const { data, error } = await supabase.rpc('get_email_by_username', {
    p_username: username
  })
  return { data, error }
}

// Busca perfil do usuário logado
export async function getProfile() {
  const user = await getUser()
  if (!user) return { data: null, error: null }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  return { data, error }
}

// Atualiza perfil (username, full_name)
export async function updateProfile({ username, fullName }) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  const { data, error } = await supabase
    .from('profiles')
    .update({ username, full_name: fullName, updated_at: new Date().toISOString() })
    .eq('id', user.id)
    .select()
    .single()

  return { data, error }
}