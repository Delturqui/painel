import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getProfile, insertRelatorio, fetchParquimetros, fetchTiposErro, fetchCidadeById, fetchCidades, supabase } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, clearFieldErrors } from '../shared/ui.js'

const EDGE_FUNCTION_URL = 'https://hfpdwtovixgnyztircfv.supabase.co/functions/v1/bright-responder'

requireAuth('login.html')
setupGlobalAuthListener()

const userInfoEl = document.getElementById('userInfo')
const btnLogout = document.getElementById('btnLogout')
const cidadeInfoEl = document.getElementById('cidadeInfo')
const parquimetroSelect = document.getElementById('parquimetroId')
const tipoErroSelect = document.getElementById('tipoErroId')
const form = document.getElementById('formRelatorio')
const btnEnviar = document.getElementById('btnEnviar')

let currentCidadeId = null
let isAdmin = false
let cidadeSelectEl = null

async function init() {
  const user = await getUser()
  if (user) {
    const { data: profile } = await getProfile()
    if (profile) {
      userInfoEl.textContent = `${profile.username} (${profile.role})`
      isAdmin = profile.role === 'admin'
      currentCidadeId = profile.cidade_id
    }
  }

  if (isAdmin) await createCidadeSelector()
  if (currentCidadeId) await loadCidadeData(currentCidadeId)

  form.addEventListener('submit', handleSubmit)
  btnLogout.addEventListener('click', async () => {
    setButtonLoading(btnLogout, true, 'Sair')
    await signOut()
    setButtonLoading(btnLogout, false, 'Sair')
  })
}

async function createCidadeSelector() {
  const { data: cidades } = await fetchCidades({ ativas: true })
  if (!cidades?.length) return

  cidadeSelectEl = document.createElement('select')
  cidadeSelectEl.id = 'adminCidadeSelect'
  cidadeSelectEl.className = 'form-select'
  cidadeSelectEl.innerHTML = '<option value="">Selecione a cidade...</option>'
  cidades.forEach(c => {
    const opt = new Option(`${c.nome}/${c.uf}`, c.id)
    if (c.id === currentCidadeId) opt.selected = true
    cidadeSelectEl.add(opt)
  })
  cidadeInfoEl.parentNode.insertBefore(cidadeSelectEl, cidadeInfoEl)

  cidadeSelectEl.addEventListener('change', async () => {
    currentCidadeId = cidadeSelectEl.value
    if (currentCidadeId) await loadCidadeData(currentCidadeId)
    else clearCidadeData()
  })
}

async function loadCidadeData(cidadeId) {
  const { data: cidade } = await fetchCidadeById(cidadeId)
  if (cidade) cidadeInfoEl.textContent = `Cidade: ${cidade.nome}/${cidade.uf}`
  await loadParquimetros(cidadeId)
  await loadTiposErro(cidadeId)
}

// Mostra número e localização do parquímetro (sem ID)
function renderParquimetroOption(parquimetro) {
  return `${parquimetro.numero} — ${parquimetro.localizacao}`
}

function renderTipoErroOption(tipoErro) {
  return `${tipoErro.codigo} — ${tipoErro.descricao}`
}

function clearCidadeData() {
  cidadeInfoEl.textContent = ''
  parquimetroSelect.innerHTML = '<option value="">Selecione a cidade...</option>'
  tipoErroSelect.innerHTML = '<option value="">Selecione a cidade...</option>'
}

async function loadParquimetros(cidadeId) {
  const { data, error } = await fetchParquimetros({ cidadeId, status: true })
  if (error) {
    showToast('Erro ao carregar parquímetros: ' + error.message, 'error');
    console.error('[EnviarRelatorio] Erro fetchParquimetros:', error)
    return
  }
  console.log('[EnviarRelatorio] Parquímetros carregados:', data?.length || 0)
  parquimetroSelect.innerHTML = '<option value="">Selecione o parquímetro...</option>'
  if (!data || data.length === 0) {
    const opt = new Option('Nenhum parquímetro cadastrado nesta cidade', '')
    opt.disabled = true
    parquimetroSelect.add(opt)
    return
  }
  ;(data || []).forEach(p => {
    const opt = new Option(renderParquimetroOption(p), p.id)
    parquimetroSelect.add(opt)
  })
}

async function loadTiposErro(cidadeId) {
  const { data, error } = await fetchTiposErro({ cidadeId, status: true })
  if (error) { showToast('Erro: ' + error.message, 'error'); return }
  tipoErroSelect.innerHTML = '<option value="">Selecione o tipo de erro...</option>'
  ;(data || []).forEach(e => {
    const opt = new Option(renderTipoErroOption(e), e.id)
    tipoErroSelect.add(opt)
  })
}

// Envia push notification via Edge Function para técnicos da cidade
async function sendPushNotification(cidadeId, parquimetroId, tipoErroId) {
  try {
    // Busca detalhes para mensagem bonita
    const [{ data: parquimetro }, { data: tipoErro }] = await Promise.all([
      supabase.from('parquimetros').select('numero, localizacao').eq('id', parquimetroId).single(),
      supabase.from('tipos_erro').select('codigo, descricao').eq('id', tipoErroId).single()
    ])

    const parquimetroInfo = parquimetro
      ? `Parquímetro ${parquimetro.numero} (${parquimetro.localizacao || 'sem localização'})`
      : `Parquímetro ${parquimetroId}`

    const tipoErroInfo = tipoErro
      ? `${tipoErro.codigo} - ${tipoErro.descricao}`
      : `Tipo erro ${tipoErroId}`

    const response = await fetch(EDGE_FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
      },
      body: JSON.stringify({
        cidadeId,
        payload: {
          title: '🔔 Nova Ocorrência Recebida',
          body: `${parquimetroInfo} - ${tipoErroInfo}`,
          tag: `relatorio-${Date.now()}`,
          data: { url: '/ver-relatorios.html' },
          actions: [
            { action: 'open', title: 'Ver Ocorrência' },
            { action: 'dismiss', title: 'Dispensar' }
          ]
        }
      })
    })

    const result = await response.json()
    console.log('[Push] Enviado:', result)
    return result
  } catch (e) {
    console.error('[Push] Erro ao enviar:', e)
    // Não falha o fluxo principal se push falhar
  }
}

async function handleSubmit(e) {
  e.preventDefault()
  clearFieldErrors(form)
  const formData = new FormData(form)
  const parquimetroId = formData.get('parquimetro_id')
  const tipoErroId = formData.get('tipo_erro_id')

  if (!currentCidadeId || !parquimetroId || !tipoErroId) return showToast('Complete todos.', 'warning')

  setButtonLoading(btnEnviar, true)
  const { error } = await insertRelatorio({ cidadeId: currentCidadeId, parquimetroId, tipoErroId })
  setButtonLoading(btnEnviar, false)

  if (error) showToast('Erro: ' + error.message, 'error')
  else {
    showToast('Ocorrência enviada com sucesso!', 'success')

    // Envia push notification para técnicos da cidade (não bloqueia UI)
    sendPushNotification(currentCidadeId, parquimetroId, tipoErroId)

    form.reset()
    // Limpa seleção de cidade para admin (opcional)
    if (isAdmin && cidadeSelectEl) {
      cidadeSelectEl.value = ''
      currentCidadeId = null
      clearCidadeData()
    }
    // Fica na mesma página - usuário pode enviar outra ou ir ao dashboard
  }
}

init()