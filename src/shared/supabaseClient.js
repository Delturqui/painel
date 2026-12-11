// src/shared/supabaseClient.js
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  realtime: {
    params: {
      eventsPerSecond: 10
    }
  }
})

// Debug: log connection state (via channel)
const debugChannel = supabase.channel('debug-realtime')
  .on('system', { event: 'phx_join' }, () => console.log('[Supabase] Realtime conectado'))
  .on('system', { event: 'phx_leave' }, () => console.log('[Supabase] Realtime desconectado'))
  .subscribe()

// ============================================
// AUTH
// ============================================
export async function getUser() {
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession()
  return session
}

export async function signIn(email, password) {
  return await supabase.auth.signInWithPassword({ email, password })
}

export async function signOut() {
  return await supabase.auth.signOut()
}

export async function getEmailByUsername(username) {
  const { data, error } = await supabase.rpc('get_email_by_username', { p_username: username })
  return { data, error }
}

export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange(callback)
}

// ============================================
// PROFILE / ROLE / CIDADE
// ============================================
export async function getProfile() {
  const user = await getUser()
  if (!user) return { data: null, error: { message: 'Não autenticado' } }
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()
  return { data, error }
}

export async function getUserRole() {
  const { data } = await getProfile()
  return data?.role ?? 'tecnico'
}

export async function getUserCidadeId() {
  const { data } = await getProfile()
  return data?.cidade_id ?? null
}

export async function getUserRegionalId() {
  const { data } = await getProfile()
  return data?.regional_id ?? null
}

// ============================================
// CIDADES
// ============================================
export async function fetchCidades({ ativas = true } = {}) {
  let query = supabase.from('cidades').select('*').order('nome')
  if (ativas) query = query.eq('ativa', true)
  return await query
}

export async function fetchCidadeById(id) {
  return await supabase.from('cidades').select('*').eq('id', id).single()
}

// ============================================
// PARQUÍMETROS
// ============================================
export async function fetchParquimetros({ cidadeId, status = true } = {}) {
  let query = supabase.from('parquimetros').select('*').order('numero')
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (status !== undefined) query = query.eq('ativo', status)
  return await query
}

export async function createParquimetro({ cidadeId, numero, identificador, localizacao }) {
  const { data, error } = await supabase
    .from('parquimetros')
    .insert([{ cidade_id: cidadeId, numero, identificador, localizacao }])
    .select()
    .single()
  return { data, error }
}

export async function updateParquimetro(id, updates) {
  return await supabase.from('parquimetros').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', id).select().single()
}

export async function deleteParquimetro(id) {
  return await supabase.from('parquimetros').delete().eq('id', id)
}

// ============================================
// TIPOS ERRO
// ============================================
export async function fetchTiposErro({ cidadeId, status = true } = {}) {
  let query = supabase.from('tipos_erro').select('*').order('codigo')
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (status !== undefined) query = query.eq('ativo', status)
  return await query
}

export async function createTipoErro({ cidadeId, codigo, descricao }) {
  const { data, error } = await supabase
    .from('tipos_erro')
    .insert([{ cidade_id: cidadeId, codigo, descricao }])
    .select()
    .single()
  return { data, error }
}

export async function updateTipoErro(id, updates) {
  return await supabase.from('tipos_erro').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', id).select().single()
}

export async function deleteTipoErro(id) {
  return await supabase.from('tipos_erro').delete().eq('id', id)
}

// ============================================
// ESTOQUE
// ============================================
export async function fetchEstoque({ cidadeId } = {}) {
  let query = supabase.from('estoque_pecas').select('*').order('nome')
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  return await query
}

export async function createPecaEstoque({ cidadeId, nome, identificador, quantidade = 0, estoqueMinimo = 0 }) {
  const { data, error } = await supabase
    .from('estoque_pecas')
    .insert([{ cidade_id: cidadeId, nome, identificador, quantidade, estoque_minimo: estoqueMinimo }])
    .select()
    .single()
  return { data, error }
}

export async function updatePecaEstoque(id, updates) {
  return await supabase.from('estoque_pecas').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', id).select().single()
}

export async function deletePecaEstoque(id) {
  return await supabase.from('estoque_pecas').delete().eq('id', id)
}

export async function adjustEstoqueQuantidade(pecaId, delta, userId, observacao) {
  const { data: peca } = await supabase.from('estoque_pecas').select('*').eq('id', pecaId).single()
  if (!peca) return { data: null, error: { message: 'Peça não encontrada' } }
  const nova = peca.quantidade + delta
  if (nova < 0) return { data: null, error: { message: 'Quantidade não pode ser negativa' } }
  const { error: upErr } = await supabase.from('estoque_pecas').update({ quantidade: nova }).eq('id', pecaId)
  if (upErr) return { data: null, error: upErr }
  const { error: movErr } = await supabase.from('estoque_movimentacoes').insert([{
    cidade_id: peca.cidade_id, peca_id: peca.id, user_id: userId,
    tipo: delta > 0 ? 'entrada' : 'saida', quantidade: delta,
    quantidade_anterior: peca.quantidade, quantidade_nova: nova, observacao
  }])
  return { data: { ...peca, quantidade: nova }, error: movErr }
}

export async function fetchEstoqueMovimentacoes({ cidadeId, pecaId, limit = 50 } = {}) {
  // Busca movimentações e faz join manual com profiles para pegar username
  let query = supabase
    .from('estoque_movimentacoes')
    .select(`
      *,
      user:profiles!inner(username)
    `)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (pecaId) query = query.eq('peca_id', pecaId)
  return await query
}

// ============================================
// PREVENTIVA
// ============================================
export async function fetchPreventivaManutencoes({ cidadeId, tipo, semana, ano, limit = 200 } = {}) {
  let query = supabase
    .from('preventiva_manutencoes')
    .select(`
      *,
      parquimetro:parquimetros(numero, identificador, localizacao),
      user:profiles(username)
    `)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (tipo) query = query.eq('tipo', tipo)
  if (semana) query = query.eq('semana', semana)
  if (ano) query = query.eq('ano', ano)
  return await query
}

export async function upsertPreventivaManutencao({
  cidadeId,
  parquimetroId,
  tipo,
  semana,
  mes,
  ano,
  servicosRealizados,
  fotoUrl,
  observacao
}) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  const { data, error } = await supabase
    .from('preventiva_manutencoes')
    .upsert({
      cidade_id: cidadeId,
      parquimetro_id: parquimetroId,
      tipo,
      semana,
      mes,
      ano,
      servicos_realizados: servicosRealizados || [],
      foto_url: fotoUrl,
      observacao,
      user_id: user.id
    }, { onConflict: 'parquimetro_id,tipo,semana,mes,ano' })
    .select()
    .single()

  return { data, error }
}

export async function fetchPreventivaParquimetrosComStatus({ cidadeId, tipo, semana, mes, ano } = {}) {
  const { data: parquimetros, error: pError } = await supabase
    .from('parquimetros')
    .select('id, numero, identificador, localizacao')
    .eq('cidade_id', cidadeId)
    .eq('ativo', true)
    .order('numero')

  if (pError) return { data: null, error: pError }

  const { data: preventivas, error: prError } = await supabase
    .from('preventiva_manutencoes')
    .select('parquimetro_id, servicos_realizados, foto_url, observacao, created_at, updated_at')
    .eq('cidade_id', cidadeId)
    .eq('tipo', tipo)
    .eq('semana', semana)
    .eq('mes', mes)
    .eq('ano', ano)

  if (prError) return { data: null, error: prError }

  const prevMap = new Map((preventivas || []).map(p => [p.parquimetro_id, p]))

  const result = (parquimetros || []).map(p => ({
    ...p,
    preventiva: prevMap.get(p.id) || null,
    feito: !!prevMap.get(p.id)
  }))

  return { data: result, error: null }
}

// ============================================
// RELATÓRIOS
// ============================================
export async function insertRelatorio({ cidadeId, parquimetroId, tipoErroId }) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')
  const { data, error } = await supabase
    .from('relatorios')
    .insert([{ cidade_id: cidadeId, parquimetro_id: parquimetroId, tipo_erro_id: tipoErroId, user_id: user.id }])
    .select()
    .single()
  return { data, error }
}

export async function fetchRelatorios({ cidadeId, status, limit = 100, offset = 0 } = {}) {
  let query = supabase
    .from('relatorios')
    .select(`
      *,
      parquimetro:parquimetros(numero, identificador, localizacao),
      tipo_erro_obj:tipos_erro(codigo, descricao)
    `)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (status) query = query.eq('status', status)
  return await query
}

export async function updateRelatorio(id, { status, resposta }) {
  return await supabase.from('relatorios').update({ status, resposta }).eq('id', id).select().single()
}

export async function fetchRelatoriosStats(cidadeId = null) {
  let query = supabase.from('relatorios').select('status', { count: 'exact', head: true })
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  const [total, abertos, resolvidos] = await Promise.all([
    query, query.eq('status', 'Em aberto'), query.eq('status', 'Resolvido')
  ])
  return { data: { total: total.count ?? 0, abertos: abertos.count ?? 0, resolvidos: resolvidos.count ?? 0 }, error: null }
}