import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getProfile, fetchCidades, fetchParquimetros, createParquimetro, updateParquimetro, deleteParquimetro, fetchTiposErro, createTipoErro, updateTipoErro, deleteTipoErro } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, escapeHtml } from '../shared/ui.js'

requireAuth('login.html')
setupGlobalAuthListener()

let currentCidadeId = null
let isAdmin = false
let editingParquimetroId = null
let editingErroId = null
let cidadeSelectEl = null

const userInfoEl = document.getElementById('userInfo')
const btnLogout = document.getElementById('btnLogout')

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

  if (isAdmin) await createCidadeSelector('parquimetros')
  await loadParquimetros()
  await loadErros()

  setupTabs()
  setupParquimetroEvents()
  setupErroEvents()
  btnLogout.onclick = async () => { await signOut(); window.location.href = 'login.html' }
}

function setupTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn')
  const tabPanels = document.querySelectorAll('.tab-panel')

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab
      tabBtns.forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false') })
      tabPanels.forEach(p => p.classList.remove('active'))
      btn.classList.add('active')
      btn.setAttribute('aria-selected', 'true')
      document.getElementById(`tab-${tab}`).classList.add('active')

      // Esconde ambos formulários ao trocar de aba
      document.getElementById('parquimetroFormSection').classList.add('hidden')
      document.getElementById('erroFormSection').classList.add('hidden')
    })
  })
}

async function createCidadeSelector(tab) {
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

  const container = document.getElementById(`${tab}FormSection`) || document.querySelector('.panel-header')
  container.parentNode.insertBefore(cidadeSelectEl, container)

  cidadeSelectEl.addEventListener('change', async () => {
    currentCidadeId = cidadeSelectEl.value
    if (currentCidadeId) { await loadParquimetros(); await loadErros() }
    else { clearTables() }
  })
}

async function loadParquimetros() {
  if (!currentCidadeId) return clearTables()
  const { data, error } = await fetchParquimetros({ cidadeId: currentCidadeId, status: true })
  if (error) return showToast('Erro: ' + error.message, 'error')
  renderParquimetros(data || [])
}

async function loadErros() {
  if (!currentCidadeId) return
  const { data, error } = await fetchTiposErro({ cidadeId: currentCidadeId, status: true })
  if (error) return showToast('Erro: ' + error.message, 'error')
  renderErros(data || [])
}

function clearTables() {
  document.querySelector('#tabelaParquimetros tbody').innerHTML = ''
  document.querySelector('#tabelaErros tbody').innerHTML = ''
}

function renderParquimetros(items) {
  const tbody = document.querySelector('#tabelaParquimetros tbody')
  tbody.innerHTML = items.map(p => `
    <tr>
      <td>${p.numero}</td>
      <td>${escapeHtml(p.identificador)}</td>
      <td>${escapeHtml(p.localizacao)}</td>
      <td><span class="status-badge ${p.ativo ? 'status-badge--resolvido' : 'status-badge--aberto'}">${p.ativo ? 'Ativo' : 'Inativo'}</span></td>
      <td>
        <button class="btn btn-sm btn-outline" onclick="editParquimetro('${p.id}', ${p.numero}, '${escapeHtml(p.identificador)}', '${escapeHtml(p.localizacao)}', ${p.ativo})">Editar</button>
        <button class="btn btn-sm btn-danger" onclick="deleteParquimetro('${p.id}')">Excluir</button>
      </td>
    </tr>
  `).join('')
}

function renderErros(items) {
  const tbody = document.querySelector('#tabelaErros tbody')
  tbody.innerHTML = items.map(e => `
    <tr>
      <td><strong>${escapeHtml(e.codigo)}</strong></td>
      <td>${escapeHtml(e.descricao)}</td>
      <td><span class="status-badge ${e.ativo ? 'status-badge--resolvido' : 'status-badge--aberto'}">${e.ativo ? 'Ativo' : 'Inativo'}</span></td>
      <td>
        <button class="btn btn-sm btn-outline" onclick="editErro('${e.id}', '${escapeHtml(e.codigo)}', '${escapeHtml(e.descricao)}', ${e.ativo})">Editar</button>
        <button class="btn btn-sm btn-danger" onclick="deleteErro('${e.id}')">Excluir</button>
      </td>
    </tr>
  `).join('')
}

function setupParquimetroEvents() {
  const form = document.getElementById('formParquimetro')
  const btnCancel = document.getElementById('btnCancelarParquimetro')
  const btnNovo = document.getElementById('btnNovoParquimetro')

  btnNovo.onclick = () => openParquimetroForm()
  btnCancel.onclick = () => { form.reset(); form.querySelector('#parquimetroId').value = ''; editingParquimetroId = null; form.closest('.form-section').classList.add('hidden') }

  form.onsubmit = async (e) => {
    e.preventDefault()
    const fd = new FormData(form)
    const numero = parseInt(fd.get('numero'))
    const identificador = fd.get('identificador').trim()
    const localizacao = fd.get('localizacao').trim()
    if (!numero || !identificador || !localizacao) return showToast('Complete tudo.', 'warning')

    if (!currentCidadeId) return showToast('Selecione a cidade.', 'warning')

    setButtonLoading(document.getElementById('btnSalvarParquimetro'), true)
    const { error } = editingParquimetroId
      ? await updateParquimetro(editingParquimetroId, { numero, identificador, localizacao })
      : await createParquimetro({ cidadeId: currentCidadeId, numero, identificador, localizacao })
    setButtonLoading(document.getElementById('btnSalvarParquimetro'), false)

    if (error) showToast('Erro: ' + error.message, 'error')
    else { showToast(editingParquimetroId ? 'Atualizado!' : 'Criado!', 'success'); form.reset(); editingParquimetroId = null; form.closest('.form-section').classList.add('hidden'); await loadParquimetros() }
  }

  function openParquimetroForm(data = null) {
    form.closest('.form-section').classList.remove('hidden')
    if (data) {
      editingParquimetroId = data.id
      form.querySelector('#parquimetroId').value = data.id
      document.getElementById('pNumero').value = data.numero
      document.getElementById('pIdentificador').value = data.identificador
      document.getElementById('pLocalizacao').value = data.localizacao
    } else {
      editingParquimetroId = null
      form.querySelector('#parquimetroId').value = ''
      form.reset()
    }
    document.getElementById('pNumero').focus()
  }
  window.openParquimetroForm = openParquimetroForm

  window.editParquimetro = (id, numero, identificador, localizacao, ativo) => {
    openParquimetroForm({ id, numero, identificador, localizacao, ativo })
  }

  window.deleteParquimetro = async (id) => {
    if (!confirm('Excluir?')) return
    const { error } = await deleteParquimetro(id)
    if (error) showToast('Erro: ' + error.message, 'error')
    else { showToast('Excluído', 'success'); await loadParquimetros() }
  }
}

function setupErroEvents() {
  const form = document.getElementById('formErro')
  const btnCancel = document.getElementById('btnCancelarErro')
  const btnNovo = document.getElementById('btnNovoErro')

  console.log('setupErroEvents:', { form, btnCancel, btnNovo })

  if (!btnNovo) { console.error('btnNovoErro NÃO ENCONTRADO'); return }
  if (!form) { console.error('formErro NÃO ENCONTRADO'); return }

  btnNovo.onclick = () => { console.log('clicou Novo Erro'); openErroForm() }
  btnCancel.onclick = () => { form.reset(); form.querySelector('#erroId').value = ''; editingErroId = null; form.closest('.form-section').classList.add('hidden') }

  form.onsubmit = async (e) => {
    e.preventDefault()
    const fd = new FormData(form)
    const codigo = fd.get('codigo').trim().toUpperCase()
    const descricao = fd.get('descricao').trim()
    if (!codigo || !descricao) return showToast('Complete tudo.', 'warning')

    if (!currentCidadeId) return showToast('Selecione a cidade.', 'warning')

    setButtonLoading(document.getElementById('btnSalvarErro'), true)
    const { error } = editingErroId
      ? await updateTipoErro(editingErroId, { codigo, descricao })
      : await createTipoErro({ cidadeId: currentCidadeId, codigo, descricao })
    setButtonLoading(document.getElementById('btnSalvarErro'), false)

    if (error) showToast('Erro: ' + error.message, 'error')
    else { showToast(editingErroId ? 'Atualizado!' : 'Criado!', 'success'); form.reset(); editingErroId = null; form.closest('.form-section').classList.add('hidden'); await loadErros() }
  }

  function openErroForm(data = null) {
    form.closest('.form-section').classList.remove('hidden')
    if (data) {
      editingErroId = data.id
      form.querySelector('#erroId').value = data.id
      document.getElementById('eCodigo').value = data.codigo
      document.getElementById('eDescricao').value = data.descricao
    } else {
      editingErroId = null
      form.querySelector('#erroId').value = ''
      form.reset()
    }
    document.getElementById('eCodigo').focus()
  }
  window.openErroForm = openErroForm

  window.editErro = (id, codigo, descricao, ativo) => {
    openErroForm({ id, codigo, descricao, ativo })
  }

  window.deleteErro = async (id) => {
    if (!confirm('Excluir?')) return
    const { error } = await deleteTipoErro(id)
    if (error) showToast('Erro: ' + error.message, 'error')
    else { showToast('Excluído', 'success'); await loadErros() }
  }
}

init()