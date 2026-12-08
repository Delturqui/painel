import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getUserCidadeId, fetchCidades, getProfile } from '../shared/supabaseClient.js'
import {
  fetchEstoque, createPecaEstoque, updatePecaEstoque, deletePecaEstoque,
  adjustEstoqueQuantidade, fetchEstoqueMovimentacoes
} from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, formatDateTime, escapeHtml } from '../shared/ui.js'

// Protege a página
requireAuth('login.html')
setupGlobalAuthListener()

// Estado
let currentCidadeId = null
let editingPecaId = null
let ajustandoPecaId = null
let isAdmin = false  // Escopo do módulo

// Elementos
const userInfoEl = document.getElementById('userInfo')
const btnLogout = document.getElementById('btnLogout')
const btnNovaPeca = document.getElementById('btnNovaPeca')
const btnVerMovimentacoes = document.getElementById('btnVerMovimentacoes')
const pecaFormSection = document.getElementById('pecaFormSection')
const pecaFormTitle = document.getElementById('pecaFormTitle')
const formPeca = document.getElementById('formPeca')
const pecaIdInput = document.getElementById('pecaId')
const btnCancelarPeca = document.getElementById('btnCancelarPeca')
const tabelaEstoque = document.querySelector('#tabelaEstoque tbody')
const emptyEstoque = document.getElementById('emptyEstoque')
const alertasEstoqueBaixo = document.getElementById('alertasEstoqueBaixo')

// Modais
const modalMovimentacoes = document.getElementById('modalMovimentacoes')
const btnFecharModalMov = document.getElementById('btnFecharModalMov')
const tbodyMovimentacoes = document.getElementById('tbodyMovimentacoes')
const modalAjuste = document.getElementById('modalAjuste')
const btnFecharModalAjuste = document.getElementById('btnFecharModalAjuste')
const ajustePecaInfo = document.getElementById('ajustePecaInfo')
const ajusteQuantidade = document.getElementById('ajusteQuantidade')
const ajusteObservacao = document.getElementById('ajusteObservacao')
const btnCancelarAjuste = document.getElementById('btnCancelarAjuste')
const btnConfirmarAjuste = document.getElementById('btnConfirmarAjuste')

// Inicialização
async function init() {
  // Admin não precisa de cidade_id
  const { data: profile, error } = await getProfile()
  console.log('Estoque init profile:', { profile, error })
  isAdmin = profile?.role === 'admin'

  if (!isAdmin) {
    currentCidadeId = await getUserCidadeId()
    if (!currentCidadeId) {
      showToast('Erro: cidade não definida no perfil', 'error')
      return
    }
  }

  // Carrega info do usuário
  const user = await getUser()
  if (user && profile && !error) {
    userInfoEl.textContent = `${profile.username} (${profile.role})`
  }

  await loadEstoque()

  // Event listeners
  setupEvents()
  setupModals()
  setupLogout()
}

function setupEvents() {
  btnNovaPeca.addEventListener('click', () => openPecaForm())
  btnCancelarPeca.addEventListener('click', () => {
    pecaFormSection.classList.add('hidden')
    formPeca.reset()
    pecaIdInput.value = ''
    editingPecaId = null
  })

  formPeca.addEventListener('submit', async (e) => {
    e.preventDefault()
    const formData = new FormData(formPeca)

    // DEBUG
    console.log('DEBUG estoque submit:', { isAdmin, currentCidadeId, editingPecaId })

    // Para admin criando nova peça, precisa de cidadeId
    let cidadeId = currentCidadeId
    if (isAdmin && !editingPecaId && !cidadeId) {
      // Busca a primeira cidade ativa
      const { data: cidades, error: cidadesError } = await fetchCidades()
      console.log('DEBUG fetchCidades:', { cidades, cidadesError })
      if (cidades && cidades.length > 0) {
        cidadeId = cidades[0].id
      }
    }

    if (!cidadeId) {
      showToast('Erro: cidade não definida. Ver console (F12).', 'error')
      console.error('ERRO: cidadeId indefinido', { isAdmin, currentCidadeId })
      return
    }

    const payload = {
      cidadeId,
      nome: formData.get('nome').trim(),
      identificador: formData.get('identificador').trim().toUpperCase(),
      quantidade: parseInt(formData.get('quantidade')) || 0,
      estoqueMinimo: parseInt(formData.get('estoqueMinimo')) || 0
    }

    console.log('DEBUG payload:', payload)

    if (!payload.nome || !payload.identificador) {
      showToast('Preencha nome e ID da peça', 'warning')
      return
    }

    const btn = document.getElementById('btnSalvarPeca')
    setButtonLoading(btn, true)

    let result
    if (editingPecaId) {
      result = await updatePecaEstoque(editingPecaId, payload)
    } else {
      result = await createPecaEstoque(payload)
    }

    console.log('DEBUG result:', result)

    setButtonLoading(btn, false)

    if (result.error) {
      showToast('Erro ao salvar: ' + result.error.message, 'error')
    } else {
      showToast(editingPecaId ? 'Peça atualizada!' : 'Peça criada!', 'success')
      pecaFormSection.classList.add('hidden')
      formPeca.reset()
      pecaIdInput.value = ''
      editingPecaId = null
      await loadEstoque()
    }
  })

  btnVerMovimentacoes.addEventListener('click', async () => {
    const { data, error } = isAdmin
      ? await fetchEstoqueMovimentacoes({ limit: 100 })
      : await fetchEstoqueMovimentacoes({ cidadeId: currentCidadeId, limit: 100 })
    if (error) {
      showToast('Erro ao carregar movimentações: ' + error.message, 'error')
      return
    }
    renderMovimentacoes(data || [])
    modalMovimentacoes.classList.remove('hidden')
  })
}

function setupModals() {
  btnFecharModalMov.addEventListener('click', () => modalMovimentacoes.classList.add('hidden'))
  btnFecharModalAjuste.addEventListener('click', () => {
    modalAjuste.classList.add('hidden')
    ajustandoPecaId = null
    ajusteQuantidade.value = ''
    ajusteObservacao.value = ''
  })
  btnCancelarAjuste.addEventListener('click', () => {
    modalAjuste.classList.add('hidden')
    ajustandoPecaId = null
  })

  btnConfirmarAjuste.addEventListener('click', async () => {
    const delta = parseInt(ajusteQuantidade.value)
    if (isNaN(delta) || delta === 0) {
      showToast('Informe uma quantidade válida (ex: 5 ou -3)', 'warning')
      return
    }

    const obs = ajusteObservacao.value.trim()
    const btn = document.getElementById('btnConfirmarAjuste')
    setButtonLoading(btn, true)

    const user = await getUser()
    const { error } = await adjustEstoqueQuantidade(ajustandoPecaId, delta, user.id, obs)

    setButtonLoading(btn, false)

    if (error) {
      showToast('Erro ao ajustar: ' + error.message, 'error')
    } else {
      showToast('Quantidade ajustada!', 'success')
      modalAjuste.classList.add('hidden')
      ajustandoPecaId = null
      ajusteQuantidade.value = ''
      ajusteObservacao.value = ''
      await loadEstoque()
    }
  })

  // Fecha modal clicando no overlay
  modalMovimentacoes.addEventListener('click', (e) => {
    if (e.target === modalMovimentacoes) modalMovimentacoes.classList.add('hidden')
  })
  modalAjuste.addEventListener('click', (e) => {
    if (e.target === modalAjuste) {
      modalAjuste.classList.add('hidden')
      ajustandoPecaId = null
    }
  })
}

function setupLogout() {
  btnLogout.addEventListener('click', async () => {
    setButtonLoading(btnLogout, true, 'Sair')
    const { error } = await signOut()
    setButtonLoading(btnLogout, false, 'Sair')
    if (error) showToast('Erro ao sair: ' + error.message, 'error')
  })
}

async function loadEstoque() {
  const { data, error } = isAdmin
    ? await fetchEstoque({})
    : await fetchEstoque({ cidadeId: currentCidadeId })
  if (error) {
    showToast('Erro ao carregar estoque: ' + error.message, 'error')
    return
  }
  renderEstoque(data || [])
  checkEstoqueBaixo(data || [])
}

function renderEstoque(pecas) {
  if (!pecas || pecas.length === 0) {
    tabelaEstoque.innerHTML = ''
    emptyEstoque.classList.remove('hidden')
    return
  }
  emptyEstoque.classList.add('hidden')
  tabelaEstoque.innerHTML = pecas.map(p => {
    const isBaixo = p.quantidade <= p.estoque_minimo && p.estoque_minimo > 0
    const isZero = p.quantidade === 0
    let statusClass = 'status-badge--resolvido'
    let statusText = 'OK'
    if (isZero) { statusClass = 'status-badge--danger'; statusText = 'ZERADO' }
    else if (isBaixo) { statusClass = 'status-badge--warning'; statusText = 'BAIXO' }

    return `
      <tr class="${isZero ? 'row-zero' : isBaixo ? 'row-baixo' : ''}">
        <td><strong>${escapeHtml(p.identificador)}</strong></td>
        <td>${escapeHtml(p.nome)}</td>
        <td class="text-center"><strong>${p.quantidade}</strong></td>
        <td class="text-center">${p.estoque_minimo}</td>
        <td class="text-center"><span class="status-badge ${statusClass}">${statusText}</span></td>
        <td>
          <div class="btn-group-horizontal" style="gap: 0.25rem;">
            <button class="btn btn-sm btn-outline btn-ajustar" data-id="${p.id}" data-nome="${escapeHtml(p.nome)}" data-identificador="${escapeHtml(p.identificador)}" data-qtd="${p.quantidade}" title="Ajustar (+/-)">±</button>
            <button class="btn btn-sm btn-outline btn-editar" data-id="${p.id}" data-nome="${escapeHtml(p.nome)}" data-identificador="${escapeHtml(p.identificador)}" data-qtd="${p.quantidade}" data-min="${p.estoque_minimo}" title="Editar">✏️</button>
            <button class="btn btn-sm btn-outline btn-mov" data-id="${p.id}" data-nome="${escapeHtml(p.nome)}" data-identificador="${escapeHtml(p.identificador)}" title="Ver movimentações">📋</button>
            <button class="btn btn-sm btn-danger btn-excluir" data-id="${p.id}" data-nome="${escapeHtml(p.nome)}" title="Excluir">🗑️</button>
          </div>
        </td>
      </tr>
    `}).join('')

  // Event listeners da tabela
  tabelaEstoque.querySelectorAll('.btn-ajustar').forEach(btn => {
    btn.addEventListener('click', () => openAjusteModal(btn.dataset))
  })
  tabelaEstoque.querySelectorAll('.btn-editar').forEach(btn => {
    btn.addEventListener('click', () => openPecaForm(btn.dataset))
  })
  tabelaEstoque.querySelectorAll('.btn-mov').forEach(btn => {
    btn.addEventListener('click', () => openMovimentacoesPeca(btn.dataset))
  })
  tabelaEstoque.querySelectorAll('.btn-excluir').forEach(btn => {
    btn.addEventListener('click', () => confirmDeletePeca(btn.dataset.id, btn.dataset.nome))
  })
}

function checkEstoqueBaixo(pecas) {
  const baixas = pecas.filter(p => p.quantidade <= p.estoque_minimo && p.estoque_minimo > 0)
  const zeradas = pecas.filter(p => p.quantidade === 0)

  if (baixas.length === 0 && zeradas.length === 0) {
    alertasEstoqueBaixo.classList.add('hidden')
    return
  }

  let html = ''
  if (zeradas.length > 0) {
    html += `<div class="alerta-item alerta-zero">⚠️ <strong>${zeradas.length}</strong> peça(s) com estoque <strong>ZERADO</strong>: ${zeradas.map(p => `${p.nome} (${p.identificador})`).join(', ')}</div>`
  }
  if (baixas.length > 0) {
    html += `<div class="alerta-item alerta-baixo">⚡ <strong>${baixas.length}</strong> peça(s) com estoque <strong>BAIXO</strong>: ${baixas.map(p => `${p.nome} (${p.identificador}) - Qtd: ${p.quantidade}/${p.estoque_minimo}`).join(', ')}</div>`
  }
  alertasEstoqueBaixo.innerHTML = html
  alertasEstoqueBaixo.classList.remove('hidden')
}

function openPecaForm(data = null) {
  pecaFormSection.classList.remove('hidden')
  if (data) {
    editingPecaId = data.id
    pecaFormTitle.textContent = 'Editar Peça'
    pecaIdInput.value = data.id
    document.getElementById('pecaNome').value = data.nome
    document.getElementById('pecaIdentificador').value = data.identificador
    document.getElementById('pecaQuantidade').value = data.qtd ?? data.quantidade
    document.getElementById('pecaEstoqueMinimo').value = data.min ?? data.estoque_minimo
  } else {
    editingPecaId = null
    pecaFormTitle.textContent = 'Nova Peça'
    pecaIdInput.value = ''
    formPeca.reset()
  }
  document.getElementById('pecaNome').focus()
  // Scroll para o form
  pecaFormSection.scrollIntoView({ behavior: 'smooth' })
}

function openAjusteModal(data) {
  ajustandoPecaId = data.id
  const qtdAtual = parseInt(data.qtd)
  ajustePecaInfo.innerHTML = `<strong>${data.nome}</strong> (${data.identificador}) — Estoque atual: <strong>${qtdAtual}</strong>`
  ajusteQuantidade.value = ''
  ajusteQuantidade.focus()
  ajusteObservacao.value = ''
  modalAjuste.classList.remove('hidden')
}

function openMovimentacoesPeca(data) {
  // Carrega movimentações dessa peça específica
  fetchEstoqueMovimentacoes({ pecaId: data.id, limit: 50 }).then(({ data: movs, error }) => {
    if (error) {
      showToast('Erro ao carregar: ' + error.message, 'error')
      return
    }
    renderMovimentacoes(movs || [], data.nome, data.identificador)
    modalMovimentacoes.classList.remove('hidden')
  })
}

function renderMovimentacoes(movs, pecaNome = null, pecaId = null) {
  const title = pecaNome ? `Movimentações: ${pecaNome} (${pecaId})` : 'Todas as Movimentações'
  document.getElementById('modalMovTitle').textContent = title

  if (!movs || movs.length === 0) {
    tbodyMovimentacoes.innerHTML = '<tr><td colspan="7" class="text-center">Nenhuma movimentação registrada</td></tr>'
    return
  }
  tbodyMovimentacoes.innerHTML = movs.map(m => `
    <tr>
      <td>${formatDateTime(m.created_at)}</td>
      <td><span class="badge badge-${m.tipo}">${m.tipo === 'entrada' ? '⬆️ Entrada' : m.tipo === 'saida' ? '⬇️ Saída' : '⚖️ Ajuste'}</span></td>
      <td class="text-center ${m.quantidade > 0 ? 'text-success' : 'text-danger'}">${m.quantidade > 0 ? '+' : ''}${m.quantidade}</td>
      <td class="text-center">${m.quantidade_anterior}</td>
      <td class="text-center"><strong>${m.quantidade_nova}</strong></td>
      <td>${m.user?.username || m.user_id?.slice(0,8) || '-'}</td>
      <td>${escapeHtml(m.observacao || '-')}</td>
    </tr>
  `).join('')
}

async function confirmDeletePeca(id, nome) {
  if (!confirm(`Excluir peça "${nome}"? Esta ação não pode ser desfeita.`)) return

  const { error } = await deletePecaEstoque(id)
  if (error) {
    showToast('Erro ao excluir: ' + error.message, 'error')
  } else {
    showToast('Peça excluída', 'success')
    await loadEstoque()
  }
}

// Inicia
init()