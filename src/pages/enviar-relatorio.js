import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getUserCidadeId, insertRelatorio, fetchParquimetros, fetchTiposErro, fetchCidadeById, getProfile, fetchCidades } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, validateRequired, clearFieldErrors } from '../shared/ui.js'

// Protege a página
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
  // Carrega info do usuário e verifica role
  const user = await getUser()
  if (user) {
    const { data: profile } = await getProfile()
    if (profile?.data) {
      const p = profile.data
      userInfoEl.textContent = `${p.username} (${p.role})`
      isAdmin = p.role === 'admin'
      currentCidadeId = p.cidade_id
    }
  }

  console.log('Init enviar-relatorio:', { isAdmin, currentCidadeId })

  // Se admin, cria seletor de cidade (usa perfil como padrão, pode mudar)
  if (isAdmin) {
    await createCidadeSelector()
    // Carrega parquímetros/erros da cidade do perfil (padrão)
    if (currentCidadeId) {
      const { data: cidade } = await fetchCidadeById(currentCidadeId)
      if (cidade) {
        cidadeInfoEl.textContent = `Cidade: ${cidade.nome}/${cidade.uf}`
      }
      await loadParquimetros()
      await loadTiposErro()
    }
  } else {
    // Técnico/gerente: usa sua cidade do perfil (não pode mudar)
    if (!currentCidadeId) {
      showToast('Erro: cidade não definida no seu perfil. Contate o admin.', 'error')
      return
    }
    // Carrega cidade info
    const { data: cidade } = await fetchCidadeById(currentCidadeId)
    if (cidade) {
      cidadeInfoEl.textContent = `Cidade: ${cidade.nome}/${cidade.uf}`
    }
    // Carrega parquímetros e erros da cidade
    await loadParquimetros()
    await loadTiposErro()
  }

  // Event listeners
  form.addEventListener('submit', handleSubmit)
  setupLogout()
}

async function createCidadeSelector() {
  // Cria select de cidade para admin
  const { data: cidades, error } = await fetchCidades({ ativas: true })
  if (error || !cidades?.length) {
    showToast('Erro ao carregar cidades', 'error')
    return
  }

  cidadeSelectEl = document.createElement('select')
  cidadeSelectEl.id = 'adminCidadeSelect'
  cidadeSelectEl.className = 'form-select'
  cidadeSelectEl.innerHTML = '<option value="">Selecione a cidade...</option>'
  cidades.forEach(c => {
    const opt = document.createElement('option')
    opt.value = c.id
    opt.textContent = `${c.nome}/${c.uf}`
    if (c.id === currentCidadeId) opt.selected = true // Pré-seleciona cidade do perfil
    cidadeSelectEl.appendChild(opt)
  })

  // Insere antes do cidadeInfo
  cidadeInfoEl.parentNode.insertBefore(cidadeSelectEl, cidadeInfoEl)

  // Event: quando admin troca a cidade
  cidadeSelectEl.addEventListener('change', async () => {
    currentCidadeId = cidadeSelectEl.value
    if (currentCidadeId) {
      const cidade = cidades.find(c => c.id === currentCidadeId)
      if (cidade) {
        cidadeInfoEl.textContent = `Cidade: ${cidade.nome}/${cidade.uf}`
      }
      await loadParquimetros()
      await loadTiposErro()
    } else {
      cidadeInfoEl.textContent = ''
      parquimetroSelect.innerHTML = '<option value="">Selecione a cidade...</option>'
      tipoErroSelect.innerHTML = '<option value="">Selecione a cidade...</option>'
    }
  })
}

async function loadParquimetros() {
  if (!currentCidadeId) {
    parquimetroSelect.innerHTML = '<option value="">Selecione a cidade primeiro...</option>'
    return
  }
  const { data, error } = await fetchParquimetros({ cidadeId: currentCidadeId, status: true })
  if (error) {
    showToast('Erro ao carregar parquímetros: ' + error.message, 'error')
    parquimetroSelect.innerHTML = '<option value="">Erro ao carregar</option>'
    return
  }
  renderSelect(parquimetroSelect, data || [], 'Selecione o parquímetro...', 'numero', 'identificador', 'localizacao')
}

async function loadTiposErro() {
  if (!currentCidadeId) {
    tipoErroSelect.innerHTML = '<option value="">Selecione a cidade primeiro...</option>'
    return
  }
  const { data, error } = await fetchTiposErro({ cidadeId: currentCidadeId, status: true })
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
    // Reset city selector for admin
    if (isAdmin && cidadeSelectEl) {
      cidadeSelectEl.value = ''
      currentCidadeId = null
      cidadeInfoEl.style.display = 'none'
      parquimetroSelect.innerHTML = '<option value="">Selecione a cidade primeiro...</option>'
      tipoErroSelect.innerHTML = '<option value="">Selecione a cidade primeiro...</option>'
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