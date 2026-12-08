import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getProfile, insertRelatorio, fetchParquimetros, fetchTiposErro, fetchCidadeById, fetchCidades } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, clearFieldErrors } from '../shared/ui.js'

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
    const { data: profile, error } = await getProfile()
    console.log('Enviar relatório profile:', { profile, error })
    if (profile && !error) {
      userInfoEl.textContent = `${profile.username} (${profile.role})`
      isAdmin = profile.role === 'admin'
      currentCidadeId = profile.cidade_id
    }
  }

  if (isAdmin) {
    await createCidadeSelector()
    // Carrega dados da cidade do perfil (padrão)
    if (currentCidadeId) {
      await loadCidadeData(currentCidadeId)
    }
  } else {
    // Técnico/Gerente: usa cidade do perfil (fixo)
    if (!currentCidadeId) {
      showToast('Erro: cidade não definida no perfil. Contate o admin.', 'error')
      return
    }
    await loadCidadeData(currentCidadeId)
  }

  form.addEventListener('submit', handleSubmit)
  setupLogout()
}

async function createCidadeSelector() {
  const { data: cidades, error } = await fetchCidades({ ativas: true })
  console.log('createCidadeSelector:', { cidades, error, currentCidadeId })
  if (error || !cidades?.length) return

  cidadeSelectEl = document.createElement('select')
  cidadeSelectEl.id = 'adminCidadeSelect'
  cidadeSelectEl.className = 'form-select'
  cidadeSelectEl.innerHTML = '<option value="">Selecione a cidade...</option>'
  cidades.forEach(c => {
    const opt = document.createElement('option')
    opt.value = c.id
    opt.textContent = `${c.nome}/${c.uf}`
    if (c.id === currentCidadeId) opt.selected = true
    cidadeSelectEl.appendChild(opt)
  })

  cidadeInfoEl.parentNode.insertBefore(cidadeSelectEl, cidadeInfoEl)

  cidadeSelectEl.addEventListener('change', async () => {
    console.log('Cidade selector changed:', { selectedValue: cidadeSelectEl.value, currentCidadeId })
    currentCidadeId = cidadeSelectEl.value
    if (currentCidadeId) {
      await loadCidadeData(currentCidadeId)
    } else {
      clearCidadeData()
    }
  })
}

async function loadCidadeData(cidadeId) {
  const { data: cidade } = await fetchCidadeById(cidadeId)
  if (cidade) {
    cidadeInfoEl.textContent = `Cidade: ${cidade.nome}/${cidade.uf}`
  }
  await loadParquimetros(cidadeId)
  await loadTiposErro(cidadeId)
}

function clearCidadeData() {
  cidadeInfoEl.textContent = ''
  parquimetroSelect.innerHTML = '<option value="">Selecione a cidade...</option>'
  tipoErroSelect.innerHTML = '<option value="">Selecione a cidade...</option>'
}

async function loadParquimetros(cidadeId) {
  console.log('loadParquimetros called with:', { cidadeId, isAdmin, currentCidadeId })
  const { data, error } = await fetchParquimetros({ cidadeId, status: true })
  console.log('fetchParquimetros result:', { data, error, cidadeId })
  if (error) {
    showToast('Erro ao carregar parquímetros: ' + error.message, 'error')
    parquimetroSelect.innerHTML = '<option value="">Erro ao carregar</option>'
    return
  }
  renderSelect(parquimetroSelect, data || [], 'Selecione o parquímetro...', 'numero', 'identificador', 'localizacao')
}

async function loadTiposErro(cidadeId) {
  console.log('loadTiposErro called with:', { cidadeId, isAdmin, currentCidadeId })
  const { data, error } = await fetchTiposErro({ cidadeId, status: true })
  console.log('fetchTiposErro result:', { data, error, cidadeId })
  if (error) {
    showToast('Erro ao carregar tipos de erro: ' + error.message, 'error')
    tipoErroSelect.innerHTML = '<option value="">Erro ao carregar</option>'
    return
  }
  renderSelect(tipoErroSelect, data || [], 'Selecione o tipo de erro...', 'codigo', 'descricao')
}

function renderSelect(selectEl, items, placeholder, valueField, ...labelFields) {
  selectEl.innerHTML = `<option value="">${placeholder}</option>`
  items.forEach(item => {
    const opt = document.createElement('option')
    opt.value = item.id
    const labels = labelFields.map(f => item[f]).filter(Boolean)
    opt.textContent = labels.join(' — ')
    selectEl.appendChild(opt)
  })
}

async function handleSubmit(e) {
  e.preventDefault()
  clearFieldErrors(form)

  const formData = new FormData(form)
  const parquimetroId = formData.get('parquimetro_id')
  const tipoErroId = formData.get('tipo_erro_id')

  console.log('handleSubmit:', { currentCidadeId, parquimetroId, tipoErroId, isAdmin })

  if (!currentCidadeId) {
    showToast('Selecione a cidade', 'warning')
    return
  }
  if (!parquimetroId || !tipoErroId) {
    showToast('Selecione parquímetro e tipo de erro', 'warning')
    return
  }

  setButtonLoading(btnEnviar, true)

  const { data, error } = await insertRelatorio({
    cidadeId: currentCidadeId,
    parquimetroId,
    tipoErroId
  })

  setButtonLoading(btnEnviar, false)

  if (error) {
    console.error('Erro ao salvar:', error)
    showToast('Erro ao enviar ocorrência. Tente novamente.', 'error')
  } else {
    showToast('Ocorrência enviada com sucesso!', 'success')
    form.reset()
    if (isAdmin && cidadeSelectEl) {
      cidadeSelectEl.value = ''
      currentCidadeId = null
      clearCidadeData()
    }
    setTimeout(() => window.location.href = 'ver-relatorios.html', 1200)
  }
}

function setupLogout() {
  btnLogout.addEventListener('click', async () => {
    setButtonLoading(btnLogout, true, 'Sair')
    const { error } = await signOut()
    setButtonLoading(btnLogout, false, 'Sair')
    if (error) showToast('Erro ao sair: ' + error.message, 'error')
  })
}

init()