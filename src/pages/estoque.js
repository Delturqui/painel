import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getProfile, fetchCidades, fetchEstoque, createPecaEstoque, updatePecaEstoque, deletePecaEstoque, adjustEstoqueQuantidade, fetchEstoqueMovimentacoes } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, formatDateTime, escapeHtml } from '../shared/ui.js'

requireAuth('login.html')
setupGlobalAuthListener()

let currentCidadeId = null
let isAdmin = false
let editingPecaId = null
let ajustandoPecaId = null
let ajustandoQtdAtual = 0
let cidadeSelectEl = null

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

const modalMovimentacoes = document.getElementById('modalMovimentacoes')
const btnFecharModalMov = document.getElementById('btnFecharModalMov')
const tbodyMovimentacoes = document.getElementById('tbodyMovimentacoes')
const modalAjuste = document.getElementById('modalAjuste')
const btnFecharModalAjuste = document.getElementById('btnFecharModalAjuste')
const ajustePecaInfo = document.getElementById('ajustePecaInfo')
const ajusteQuantidade = document.getElementById('ajusteQuantidade')
const ajusteObservacao = document.getElementById('ajusteObservacao')
const btnCancelarAjuste = document.getElementById('btnCancelarAjuste')
const btnRetirarAjuste = document.getElementById('btnRetirarAjuste')
const btnAdicionarAjuste = document.getElementById('btnAdicionarAjuste')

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
  await loadEstoque()

  setupEvents()
  setupModals()
  btnLogout.onclick = async () => { await signOut(); window.location.href = 'login.html' }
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

  const container = document.querySelector('.page-header')
  container.parentNode.insertBefore(cidadeSelectEl, container)

  cidadeSelectEl.addEventListener('change', async () => {
    currentCidadeId = cidadeSelectEl.value
    if (currentCidadeId) await loadEstoque()
    else { tabelaEstoque.innerHTML = ''; emptyEstoque.hidden = false }
  })
}

async function loadEstoque() {
  if (!currentCidadeId) { tabelaEstoque.innerHTML = ''; emptyEstoque.hidden = false; return }
  const { data, error } = await fetchEstoque({ cidadeId: currentCidadeId })
  if (error) return showToast('Erro: ' + error.message, 'error')
  renderEstoque(data || [])
  checkEstoqueBaixo(data || [])
}

function renderEstoque(pecas) {
  if (!pecas?.length) { tabelaEstoque.innerHTML = ''; emptyEstoque.hidden = false; return }
  emptyEstoque.hidden = true
  tabelaEstoque.innerHTML = pecas.map(p => {
    const isBaixo = p.quantidade <= p.estoque_minimo && p.estoque_minimo > 0
    const isZero = p.quantidade === 0
    let statusClass = 'status-badge--resolvido', statusText = 'OK'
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
            <button class="btn btn-sm btn-outline" onclick="openAjusteModal('${p.id}', '${escapeHtml(p.nome)}', '${escapeHtml(p.identificador)}', ${p.quantidade})" title="Adicionar / Retirar">±</button>
            <button class="btn btn-sm btn-outline" onclick="openPecaForm('${p.id}', '${escapeHtml(p.nome)}', '${escapeHtml(p.identificador)}', ${p.quantidade}, ${p.estoque_minimo})" title="Editar">✏️</button>
            <button class="btn btn-sm btn-outline" onclick="openMovimentacoesPeca('${p.id}', '${escapeHtml(p.nome)}', '${escapeHtml(p.identificador)}')" title="Movimentações">📋</button>
            <button class="btn btn-sm btn-danger" onclick="confirmDeletePeca('${p.id}', '${escapeHtml(p.nome)}')" title="Excluir">🗑️</button>
          </div>
        </td>
      </tr>
    `}).join('')
}

function checkEstoqueBaixo(pecas) {
  const baixas = pecas.filter(p => p.quantidade <= p.estoque_minimo && p.estoque_minimo > 0)
  const zeradas = pecas.filter(p => p.quantidade === 0)
  if (!baixas.length && !zeradas.length) return alertasEstoqueBaixo.hidden = true
  let html = ''
  if (zeradas.length) html += `<div class="alerta-item alerta-zero">⚠️ <strong>${zeradas.length}</strong> peça(s) ZERADA(s): ${zeradas.map(p => `${p.nome} (${p.identificador})`).join(', ')}</div>`
  if (baixas.length) html += `<div class="alerta-item alerta-baixo">⚡ <strong>${baixas.length}</strong> peça(s) BAIXA(s): ${baixas.map(p => `${p.nome} (${p.identificador}) - Qtd: ${p.quantidade}/${p.estoque_minimo}`).join(', ')}</div>`
  alertasEstoqueBaixo.innerHTML = html
  alertasEstoqueBaixo.hidden = false
}

function setupEvents() {
  console.log('setupEvents:', { btnNovaPeca, btnCancelarPeca, btnVerMovimentacoes, pecaFormSection })

  if (!btnNovaPeca) { console.error('btnNovaPeca NÃO ENCONTRADO'); return }
  if (!pecaFormSection) { console.error('pecaFormSection NÃO ENCONTRADO'); return }

  btnNovaPeca.onclick = () => { console.log('clicou Nova Peça'); openPecaForm() }
  btnCancelarPeca.onclick = () => { pecaFormSection.hidden = true; formPeca.reset(); pecaIdInput.value = ''; editingPecaId = null }
  btnVerMovimentacoes.onclick = async () => {
    const { data, error } = await fetchEstoqueMovimentacoes({ cidadeId: currentCidadeId, limit: 100 })
    if (error) return showToast('Erro: ' + error.message, 'error')
    renderMovimentacoes(data || [])
    modalMovimentacoes.hidden = false
  }

  formPeca.onsubmit = async (e) => {
    e.preventDefault()
    const fd = new FormData(formPeca)
    const nome = fd.get('nome').trim()
    const identificador = fd.get('identificador').trim().toUpperCase()
    const quantidade = parseInt(fd.get('quantidade')) || 0
    const estoqueMinimo = parseInt(fd.get('estoqueMinimo')) || 0
    if (!nome || !identificador) return showToast('Complete nome e ID.', 'warning')
    if (!currentCidadeId) return showToast('Selecione a cidade.', 'warning')

    setButtonLoading(document.getElementById('btnSalvarPeca'), true)
    const { error } = editingPecaId
      ? await updatePecaEstoque(editingPecaId, { nome, identificador, quantidade, estoque_minimo: estoqueMinimo })
      : await createPecaEstoque({ cidadeId: currentCidadeId, nome, identificador, quantidade, estoqueMinimo })
    setButtonLoading(document.getElementById('btnSalvarPeca'), false)

    if (error) showToast('Erro: ' + error.message, 'error')
    else { showToast(editingPecaId ? 'Atualizada!' : 'Criada!', 'success'); pecaFormSection.hidden = true; formPeca.reset(); pecaIdInput.value = ''; editingPecaId = null; await loadEstoque() }
  }

  document.getElementById('btnCancelarPeca').onclick = () => { pecaFormSection.hidden = true; formPeca.reset(); pecaIdInput.value = ''; editingPecaId = null }
}

function setupModals() {
  btnFecharModalMov.onclick = () => modalMovimentacoes.hidden = true

  const fecharAjuste = () => { modalAjuste.hidden = true; ajustandoPecaId = null; ajusteQuantidade.value = ''; ajusteObservacao.value = '' }

  async function aplicarAjuste(sinal) {
    const qtd = parseInt(ajusteQuantidade.value, 10)
    if (isNaN(qtd) || qtd <= 0) return showToast('Informe uma quantidade maior que zero.', 'warning')
    if (sinal < 0 && qtd > ajustandoQtdAtual) return showToast(`Só há ${ajustandoQtdAtual} em estoque.`, 'warning')

    const botao = sinal > 0 ? btnAdicionarAjuste : btnRetirarAjuste
    btnRetirarAjuste.disabled = true
    btnAdicionarAjuste.disabled = true
    setButtonLoading(botao, true)
    const user = await getUser()
    const { error } = await adjustEstoqueQuantidade(ajustandoPecaId, sinal * qtd, user.id, ajusteObservacao.value.trim())
    setButtonLoading(botao, false)
    btnRetirarAjuste.disabled = false
    btnAdicionarAjuste.disabled = false

    if (error) return showToast('Erro: ' + error.message, 'error')
    showToast(sinal > 0 ? `Adicionado: +${qtd}` : `Retirado: -${qtd}`, 'success')
    fecharAjuste()
    await loadEstoque()
  }

  btnRetirarAjuste.onclick = () => aplicarAjuste(-1)
  btnAdicionarAjuste.onclick = () => aplicarAjuste(1)

  btnFecharModalAjuste.onclick = fecharAjuste
  btnCancelarAjuste.onclick = fecharAjuste
  modalMovimentacoes.onclick = (e) => { if (e.target === modalMovimentacoes) modalMovimentacoes.hidden = true }
  modalAjuste.onclick = (e) => { if (e.target === modalAjuste) fecharAjuste() }
}

function openPecaForm(id = null, nome = '', identificador = '', quantidade = 0, estoqueMinimo = 0) {
  pecaFormSection.hidden = false
  if (id) {
    editingPecaId = id
    pecaFormTitle.textContent = 'Editar Peça'
    pecaIdInput.value = id
    document.getElementById('pecaNome').value = nome
    document.getElementById('pecaIdentificador').value = identificador
    document.getElementById('pecaQuantidade').value = quantidade
    document.getElementById('pecaEstoqueMinimo').value = estoqueMinimo
  } else {
    editingPecaId = null
    pecaFormTitle.textContent = 'Nova Peça'
    pecaIdInput.value = ''
    formPeca.reset()
  }
  document.getElementById('pecaNome').focus()
  pecaFormSection.scrollIntoView({ behavior: 'smooth' })
}
window.openPecaForm = openPecaForm

function openAjusteModal(id, nome, identificador, qtdAtual) {
  ajustandoPecaId = id
  ajustandoQtdAtual = qtdAtual
  ajustePecaInfo.innerHTML = `<strong>${nome}</strong> (${identificador}) — Estoque atual: <strong>${qtdAtual}</strong>`
  ajusteQuantidade.value = ''
  ajusteQuantidade.focus()
  ajusteObservacao.value = ''
  modalAjuste.hidden = false
}
window.openAjusteModal = openAjusteModal

function openMovimentacoesPeca(id, nome, identificador) {
  fetchEstoqueMovimentacoes({ pecaId: id, limit: 50 }).then(({ data: movs, error }) => {
    if (error) return showToast('Erro: ' + error.message, 'error')
    renderMovimentacoes(movs || [], nome, identificador)
    modalMovimentacoes.hidden = false
  })
}
window.openMovimentacoesPeca = openMovimentacoesPeca

function renderMovimentacoes(movs, pecaNome = null, pecaId = null) {
  document.getElementById('modalMovTitle').textContent = pecaNome ? `Movimentações: ${pecaNome} (${pecaId})` : 'Todas as Movimentações'
  if (!movs?.length) return tbodyMovimentacoes.innerHTML = '<tr><td colspan="7" class="text-center">Nenhuma movimentação</td></tr>'
  tbodyMovimentacoes.innerHTML = movs.map(m => `
    <tr>
      <td>${formatDateTime(m.created_at)}</td>
      <td><span class="badge badge-${m.tipo}">${m.tipo === 'entrada' ? '⬆️ Entrada' : m.tipo === 'saida' ? '⬇️ Saída' : '⚖️ Ajuste'}</span></td>
      <td class="text-center ${m.quantidade > 0 ? 'text-success' : 'text-danger'}">${m.quantidade > 0 ? '+' : ''}${m.quantidade}</td>
      <td class="text-center">${m.quantidade_anterior}</td>
      <td class="text-center"><strong>${m.quantidade_nova}</strong></td>
      <td>${m.user?.raw_user_meta_data?.username || m.user?.email?.split('@')[0] || (m.user_id ? m.user_id.slice(0,8) : '-')}</td>
      <td>${escapeHtml(m.observacao || '-')}</td>
    </tr>
  `).join('')
}

async function confirmDeletePeca(id, nome) {
  if (!confirm(`Excluir "${nome}"?`)) return
  const { error } = await deletePecaEstoque(id)
  if (error) showToast('Erro: ' + error.message, 'error')
  else { showToast('Excluída', 'success'); await loadEstoque() }
}

init()
