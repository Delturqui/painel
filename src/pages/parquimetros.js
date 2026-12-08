import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getUserCidadeId, getProfile, fetchCidades } from '../shared/supabaseClient.js'
import {
  fetchParquimetros, createParquimetro, updateParquimetro, deleteParquimetro, toggleParquimetroAtivo,
  fetchTiposErro, createTipoErro, updateTipoErro, deleteTipoErro, toggleTipoErroAtivo
} from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, formatDateTime, escapeHtml } from '../shared/ui.js'

// Protege a página
requireAuth('login.html')
setupGlobalAuthListener()

// Estado
let currentCidadeId = null
let editingParquimetroId = null
let editingErroId = null
let isAdmin = false  // Escopo do módulo para acesso em todas as funções

// Elementos
const userInfoEl = document.getElementById('userInfo')
const btnLogout = document.getElementById('btnLogout')

// Tabs
const tabBtns = document.querySelectorAll('.tab-btn')
const tabPanels = document.querySelectorAll('.tab-panel')

// Parquimetros
const btnNovoParquimetro = document.getElementById('btnNovoParquimetro')
const parquimetroFormSection = document.getElementById('parquimetroFormSection')
const parquimetroFormTitle = document.getElementById('parquimetroFormTitle')
const formParquimetro = document.getElementById('formParquimetro')
const parquimetroIdInput = document.getElementById('parquimetroId')
const btnCancelarParquimetro = document.getElementById('btnCancelarParquimetro')
const tabelaParquimetros = document.querySelector('#tabelaParquimetros tbody')
const emptyParquimetros = document.getElementById('emptyParquimetros')

// Erros
const btnNovoErro = document.getElementById('btnNovoErro')
const erroFormSection = document.getElementById('erroFormSection')
const erroFormTitle = document.getElementById('erroFormTitle')
const formErro = document.getElementById('formErro')
const erroIdInput = document.getElementById('erroId')
const btnCancelarErro = document.getElementById('btnCancelarErro')
const tabelaErros = document.querySelector('#tabelaErros tbody')
const emptyErros = document.getElementById('emptyErros')

// Inicialização
async function init() {
  // Admin não precisa de cidade_id - pega do perfil se não for admin
  const { data: profile } = await getProfile()
  isAdmin = profile?.data?.role === 'admin'

  if (!isAdmin) {
    currentCidadeId = await getUserCidadeId()
    if (!currentCidadeId) {
      showToast('Erro: cidade não definida no perfil', 'error')
      return
    }
  }

  // Carrega info do usuário
  const user = await getUser()
  if (user) {
    const { data: profile } = await getProfile()
    if (profile?.data) {
      const p = profile.data
      userInfoEl.textContent = `${p.username} (${p.role})`
    }
  }

  // Carrega dados (se admin, carrega todos; senão filtra por cidade)
  await loadParquimetros()
  await loadErros()

  // Event listeners
  setupTabs()
  setupParquimetroEvents()
  setupErroEvents()
  setupLogout()
}

function setupTabs() {
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab
      tabBtns.forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false') })
      tabPanels.forEach(p => p.classList.remove('active'))
      btn.classList.add('active')
      btn.setAttribute('aria-selected', 'true')
      document.getElementById(`tab-${tab}`).classList.add('active')
      hideAllForms()
    })
  })
}

function hideAllForms() {
  parquimetroFormSection.classList.add('hidden')
  erroFormSection.classList.add('hidden')
}

function setupLogout() {
  btnLogout.addEventListener('click', async () => {
    setButtonLoading(btnLogout, true, 'Sair')
    const { error } = await signOut()
    setButtonLoading(btnLogout, false, 'Sair')
    if (error) showToast('Erro ao sair: ' + error.message, 'error')
  })
}

// ========== PARQUÍMETROS ==========
async function loadParquimetros() {
  // Admin vê todos, outros filtram por cidade
  const { data, error } = isAdmin
    ? await fetchParquimetros({})
    : await fetchParquimetros({ cidadeId: currentCidadeId })

  if (error) {
    showToast('Erro ao carregar parquímetros: ' + error.message, 'error')
    return
  }
  renderParquimetros(data || [])
}

function renderParquimetros(parquimetros) {
  if (!parquimetros || parquimetros.length === 0) {
    tabelaParquimetros.innerHTML = ''
    emptyParquimetros.classList.remove('hidden')
    return
  }
  emptyParquimetros.classList.add('hidden')
  tabelaParquimetros.innerHTML = parquimetros.map(p => `
    <tr>
      <td>${p.numero}</td>
      <td>${escapeHtml(p.identificador)}</td>
      <td>${escapeHtml(p.localizacao)}</td>
      <td><span class="status-badge ${p.ativo ? 'status-badge--resolvido' : 'status-badge--aberto'}">${p.ativo ? 'Ativo' : 'Inativo'}</span></td>
      <td>
        <button class="btn btn-sm btn-outline btn-edit-parquimetro" data-id="${p.id}" data-numero="${p.numero}" data-identificador="${escapeHtml(p.identificador)}" data-localizacao="${escapeHtml(p.localizacao)}" data-ativo="${p.ativo}">Editar</button>
        <button class="btn btn-sm btn-danger btn-delete-parquimetro" data-id="${p.id}" data-numero="${p.numero}">Excluir</button>
      </td>
    </tr>
  `).join('')

  // Event listeners para botões da tabela
  tabelaParquimetros.querySelectorAll('.btn-edit-parquimetro').forEach(btn => {
    btn.addEventListener('click', () => openParquimetroForm(btn.dataset))
  })
  tabelaParquimetros.querySelectorAll('.btn-delete-parquimetro').forEach(btn => {
    btn.addEventListener('click', () => confirmDeleteParquimetro(btn.dataset.id, btn.dataset.numero))
  })
}

function setupParquimetroEvents() {
  btnNovoParquimetro.addEventListener('click', () => openParquimetroForm())
  btnCancelarParquimetro.addEventListener('click', () => {
    parquimetroFormSection.classList.add('hidden')
    formParquimetro.reset()
    parquimetroIdInput.value = ''
    editingParquimetroId = null
  })

  formParquimetro.addEventListener('submit', async (e) => {
    e.preventDefault()
    const formData = new FormData(formParquimetro)
    const numero = parseInt(formData.get('numero'))
    const identificador = formData.get('identificador').trim()
    const localizacao = formData.get('localizacao').trim()

    if (!numero || !identificador || !localizacao) {
      showToast('Preencha todos os campos obrigatórios', 'warning')
      return
    }

    // Para admin, precisa selecionar a cidade (por enquanto usa a primeira cidade do perfil ou primeira ativa)
    let cidadeId = currentCidadeId
    if (isAdmin && !cidadeId) {
      // Busca a primeira cidade ativa
      const { data: cidades } = await fetchCidades()
      if (cidades && cidades.length > 0) {
        cidadeId = cidades[0].id
      }
    }

    if (!cidadeId) {
      showToast('Erro: cidade não definida', 'error')
      return
    }

    const btn = document.getElementById('btnSalvarParquimetro')
    setButtonLoading(btn, true)

    let result
    if (editingParquimetroId) {
      result = await updateParquimetro(editingParquimetroId, { numero, identificador, localizacao })
    } else {
      result = await createParquimetro({ cidadeId, numero, identificador, localizacao })
    }

    setButtonLoading(btn, false)

    if (result.error) {
      showToast('Erro ao salvar: ' + result.error.message, 'error')
    } else {
      showToast(editingParquimetroId ? 'Parquímetro atualizado!' : 'Parquímetro criado!', 'success')
      parquimetroFormSection.classList.add('hidden')
      formParquimetro.reset()
      parquimetroIdInput.value = ''
      editingParquimetroId = null
      await loadParquimetros()
    }
  })
}

function openParquimetroForm(data = null) {
  parquimetroFormSection.classList.remove('hidden')
  erroFormSection.classList.add('hidden')

  if (data) {
    editingParquimetroId = data.id
    parquimetroFormTitle.textContent = 'Editar Parquímetro'
    parquimetroIdInput.value = data.id
    document.getElementById('pNumero').value = data.numero
    document.getElementById('pIdentificador').value = data.identificador
    document.getElementById('pLocalizacao').value = data.localizacao
  } else {
    editingParquimetroId = null
    parquimetroFormTitle.textContent = 'Novo Parquímetro'
    parquimetroIdInput.value = ''
    formParquimetro.reset()
  }
  document.getElementById('pNumero').focus()
}

async function confirmDeleteParquimetro(id, numero) {
  if (!confirm(`Excluir parquímetro ${numero}? Esta ação não pode ser desfeita.`)) return

  const { error } = await deleteParquimetro(id)
  if (error) {
    showToast('Erro ao excluir: ' + error.message, 'error')
  } else {
    showToast('Parquímetro excluído', 'success')
    await loadParquimetros()
  }
}

// ========== ERROS ==========
async function loadErros() {
  const { data, error } = isAdmin
    ? await fetchTiposErro({})
    : await fetchTiposErro({ cidadeId: currentCidadeId })

  if (error) {
    showToast('Erro ao carregar erros: ' + error.message, 'error')
    return
  }
  renderErros(data || [])
}

function renderErros(erros) {
  if (!erros || erros.length === 0) {
    tabelaErros.innerHTML = ''
    emptyErros.classList.remove('hidden')
    return
  }
  emptyErros.classList.add('hidden')
  tabelaErros.innerHTML = erros.map(e => `
    <tr>
      <td><strong>${escapeHtml(e.codigo)}</strong></td>
      <td>${escapeHtml(e.descricao)}</td>
      <td><span class="status-badge ${e.ativo ? 'status-badge--resolvido' : 'status-badge--aberto'}">${e.ativo ? 'Ativo' : 'Inativo'}</span></td>
      <td>
        <button class="btn btn-sm btn-outline btn-edit-erro" data-id="${e.id}" data-codigo="${escapeHtml(e.codigo)}" data-descricao="${escapeHtml(e.descricao)}" data-ativo="${e.ativo}">Editar</button>
        <button class="btn btn-sm btn-danger btn-delete-erro" data-id="${e.id}" data-codigo="${escapeHtml(e.codigo)}">Excluir</button>
      </td>
    </tr>
  `).join('')

  tabelaErros.querySelectorAll('.btn-edit-erro').forEach(btn => {
    btn.addEventListener('click', () => openErroForm(btn.dataset))
  })
  tabelaErros.querySelectorAll('.btn-delete-erro').forEach(btn => {
    btn.addEventListener('click', () => confirmDeleteErro(btn.dataset.id, btn.dataset.codigo))
  })
}

function setupErroEvents() {
  btnNovoErro.addEventListener('click', () => openErroForm())
  btnCancelarErro.addEventListener('click', () => {
    erroFormSection.classList.add('hidden')
    formErro.reset()
    erroIdInput.value = ''
    editingErroId = null
  })

  formErro.addEventListener('submit', async (e) => {
    e.preventDefault()
    const formData = new FormData(formErro)
    const codigo = formData.get('codigo').trim().toUpperCase()
    const descricao = formData.get('descricao').trim()

    if (!codigo || !descricao) {
      showToast('Preencha todos os campos obrigatórios', 'warning')
      return
    }

    let cidadeId = currentCidadeId
    if (isAdmin && !cidadeId) {
      const { data: cidades } = await fetchCidades()
      if (cidades && cidades.length > 0) {
        cidadeId = cidades[0].id
      }
    }

    if (!cidadeId) {
      showToast('Erro: cidade não definida', 'error')
      return
    }

    const btn = document.getElementById('btnSalvarErro')
    setButtonLoading(btn, true)

    let result
    if (editingErroId) {
      result = await updateTipoErro(editingErroId, { codigo, descricao })
    } else {
      result = await createTipoErro({ cidadeId, codigo, descricao })
    }

    setButtonLoading(btn, false)

    if (result.error) {
      showToast('Erro ao salvar: ' + result.error.message, 'error')
    } else {
      showToast(editingErroId ? 'Tipo de erro atualizado!' : 'Tipo de erro criado!', 'success')
      erroFormSection.classList.add('hidden')
      formErro.reset()
      erroIdInput.value = ''
      editingErroId = null
      await loadErros()
    }
  })
}

function openErroForm(data = null) {
  erroFormSection.classList.remove('hidden')
  parquimetroFormSection.classList.add('hidden')

  if (data) {
    editingErroId = data.id
    erroFormTitle.textContent = 'Editar Tipo de Erro'
    erroIdInput.value = data.id
    document.getElementById('eCodigo').value = data.codigo
    document.getElementById('eDescricao').value = data.descricao
  } else {
    editingErroId = null
    erroFormTitle.textContent = 'Novo Tipo de Erro'
    erroIdInput.value = ''
    formErro.reset()
  }
  document.getElementById('eCodigo').focus()
}

async function confirmDeleteErro(id, codigo) {
  if (!confirm(`Excluir tipo de erro "${codigo}"? Esta ação não pode ser desfeita.`)) return

  const { error } = await deleteTipoErro(id)
  if (error) {
    showToast('Erro ao excluir: ' + error.message, 'error')
  } else {
    showToast('Tipo de erro excluído', 'success')
    await loadErros()
  }
}

// Inicia
init()