import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    '❌ Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY obrigatórias.\n' +
    'Copie .env.example para .env e preencha com credenciais do Supabase.'
  )
}

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
})

// ============================================
// HELPERS DE AUTENTICAÇÃO
// ============================================

export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession()
  return session
}

export async function getUser() {
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  return { data, error }
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  return { error }
}

export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange(callback)
}

// ============================================
// HELPERS DE PERFIL / ROLE / CIDADE
// ============================================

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

export async function getUserCidade() {
  const cidadeId = await getUserCidadeId()
  if (!cidadeId) return { data: null, error: null }
  const { data, error } = await supabase
    .from('cidades')
    .select('*')
    .eq('id', cidadeId)
    .single()
  return { data, error }
}

// ============================================
// CIDADES
// ============================================

export async function fetchCidades() {
  const { data, error } = await supabase
    .from('cidades')
    .select('*')
    .eq('ativa', true)
    .order('nome')
  return { data, error }
}

export async function fetchCidadeById(id) {
  const { data, error } = await supabase
    .from('cidades')
    .select('*')
    .eq('id', id)
    .single()
  return { data, error }
}

// ============================================
// PARQUÍMETROS
// ============================================

export async function fetchParquimetros({ cidadeId, status } = {}) {
  let query = supabase.from('parquimetros').select('*').order('numero')
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (status !== undefined) query = query.eq('ativo', status)
  const { data, error } = await query
  return { data, error }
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
  const { data, error } = await supabase
    .from('parquimetros')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  return { data, error }
}

export async function deleteParquimetro(id) {
  const { error } = await supabase.from('parquimetros').delete().eq('id', id)
  return { error }
}

export async function toggleParquimetroAtivo(id, ativo) {
  return updateParquimetro(id, { ativo })
}

// ============================================
// TIPOS DE ERRO
// ============================================

export async function fetchTiposErro({ cidadeId, status } = {}) {
  let query = supabase.from('tipos_erro').select('*').order('codigo')
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (status !== undefined) query = query.eq('ativo', status)
  const { data, error } = await query
  return { data, error }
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
  const { data, error } = await supabase
    .from('tipos_erro')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  return { data, error }
}

export async function deleteTipoErro(id) {
  const { error } = await supabase.from('tipos_erro').delete().eq('id', id)
  return { error }
}

export async function toggleTipoErroAtivo(id, ativo) {
  return updateTipoErro(id, { ativo })
}

// ============================================
// ESTOQUE DE PEÇAS
// ============================================

export async function fetchEstoque({ cidadeId, status, apenasBaixo } = {}) {
  let query = supabase
    .from('estoque_pecas')
    .select('*')
    .order('nome')
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (status !== undefined) query = query.eq('ativo', status)
  const { data, error } = await query
  let result = data ?? []
  if (apenasBaixo) {
    result = result.filter(p => p.quantidade <= p.estoque_minimo)
  }
  return { data: result, error }
}

export async function createPecaEstoque({ cidadeId, nome, identificador, quantidade = 0, unidade = 'un', estoqueMinimo = 0, localizacaoEstoque }) {
  const { data, error } = await supabase
    .from('estoque_pecas')
    .insert([{ cidade_id: cidadeId, nome, identificador, quantidade, unidade, estoque_minimo: estoqueMinimo, localizacao_estoque: localizacaoEstoque }])
    .select()
    .single()
  return { data, error }
}

export async function updatePecaEstoque(id, updates) {
  const { data, error } = await supabase
    .from('estoque_pecas')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  return { data, error }
}

export async function deletePecaEstoque(id) {
  const { error } = await supabase.from('estoque_pecas').delete().eq('id', id)
  return { error }
}

export async function adjustEstoqueQuantidade(pecaId, delta, userId, observacao = '') {
  // Busca peça atual
  const { data: peca, error: fetchError } = await supabase
    .from('estoque_pecas')
    .select('quantidade, cidade_id')
    .eq('id', pecaId)
    .single()
  if (fetchError) return { data: null, error: fetchError }

  const quantidadeAnterior = peca.quantidade
  const quantidadeNova = Math.max(0, quantidadeAnterior + delta)
  const tipo = delta > 0 ? 'entrada' : delta < 0 ? 'saida' : 'ajuste'

  // Atualiza peça e registra movimento em transação (via RPC ou duas chamadas)
  const { data, error } = await supabase
    .from('estoque_pecas')
    .update({ quantidade: quantidadeNova, updated_at: new Date().toISOString() })
    .eq('id', pecaId)
    .select()
    .single()

  if (!error) {
    await supabase.from('estoque_movimentacoes').insert([{
      cidade_id: peca.cidade_id,
      peca_id: pecaId,
      user_id: userId,
      tipo,
      quantidade: delta,
      quantidade_anterior: quantidadeAnterior,
      quantidade_nova: quantidadeNova,
      observacao
    }])
  }

  return { data, error }
}

export async function fetchEstoqueMovimentacoes({ pecaId, cidadeId, limit = 50 } = {}) {
  let query = supabase
    .from('estoque_movimentacoes')
    .select(`
      *,
      peca:estoque_pecas(nome, identificador),
      user:profiles(username)
    `)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (pecaId) query = query.eq('peca_id', pecaId)
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  const { data, error } = await query
  return { data, error }
}

// ============================================
// RELATÓRIOS (atualizado)
// ============================================

export async function insertRelatorio({ cidadeId, parquimetroId, tipoErroId, numero, tipoErro }) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  const payload = {
    cidade_id: cidadeId,
    user_id: user.id
  }
  if (parquimetroId) payload.parquimetro_id = parquimetroId
  if (tipoErroId) payload.tipo_erro_id = tipoErroId
  // Legacy fields
  if (numero !== undefined) payload.numero = numero
  if (tipoErro) payload.tipo_erro = tipoErro

  const { data, error } = await supabase
    .from('relatorios')
    .insert([payload])
    .select()
    .single()
  return { data, error }
}

export async function fetchRelatorios({ cidadeId, status, limit = 100, offset = 0 } = {}) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  let query = supabase
    .from('relatorios')
    .select(`
      *,
      parquimetro:parquimetros(numero, identificador, localizacao),
      tipo_erro_obj:tipos_erro(codigo, descricao)
    `)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  // Filtro por cidade se fornecido (senão RLS cuida)
  if (cidadeId) query = query.eq('cidade_id', cidadeId)
  if (status) query = query.eq('status', status)

  const { data, error } = await query
  return { data, error }
}

export async function updateRelatorio(id, { status, resposta }) {
  const user = await getUser()
  if (!user) throw new Error('Usuário não autenticado')

  const { data, error } = await supabase
    .from('relatorios')
    .update({ status, resposta })
    .eq('id', id)
    .select()
    .single()
  return { data, error }
}

export async function fetchRelatoriosStats(cidadeId = null) {
  let query = supabase.from('relatorios').select('status', { count: 'exact', head: true })
  if (cidadeId) query = query.eq('cidade_id', cidadeId)

  const [total, abertos, resolvidos] = await Promise.all([
    query,
    query.eq('status', 'Em aberto'),
    query.eq('status', 'Resolvido')
  ])

  return {
    data: {
      total: total.count ?? 0,
      abertos: abertos.count ?? 0,
      resolvidos: resolvidos.count ?? 0
    },
    error: null
  }
}

// ============================================
// EMAIL BY USERNAME (para login)
// ============================================

export async function getEmailByUsername(username) {
  const { data, error } = await supabase.rpc('get_email_by_username', { p_username: username })
  return { data, error }
}