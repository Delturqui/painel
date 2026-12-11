import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { fetchRelatorios, updateRelatorio, fetchCidades, getProfile } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, formatDateTime, formatDate, getStatusBadge, escapeHtml } from '../shared/ui.js'

requireAuth('login.html')
setupGlobalAuthListener()

const container = document.getElementById('listaRelatorios')
const cidadeSelectorContainer = document.getElementById('cidadeSelectorContainer')

let currentCidadeId = null
let isAdmin = false
let cidadeSelectEl = null

async function init() {
  const { data: profile } = await getProfile()
  if (profile) {
    isAdmin = profile.role === 'admin'
    currentCidadeId = profile.cidade_id
  }

  if (isAdmin) await createCidadeSelector()
  await carregarRelatorios()
}

async function createCidadeSelector() {
  const { data: cidades } = await fetchCidades({ ativas: true })
  if (!cidades?.length) return

  cidadeSelectEl = document.createElement('select')
  cidadeSelectEl.id = 'adminCidadeSelect'
  cidadeSelectEl.className = 'form-select'
  cidadeSelectEl.style.minWidth = '200px'
  cidadeSelectEl.innerHTML = '<option value="">Selecione a cidade...</option>'
  cidades.forEach(c => {
    const opt = new Option(`${c.nome}/${c.uf}`, c.id)
    if (c.id === currentCidadeId) opt.selected = true
    cidadeSelectEl.add(opt)
  })

  cidadeSelectorContainer.appendChild(cidadeSelectEl)

  cidadeSelectEl.addEventListener('change', async () => {
    currentCidadeId = cidadeSelectEl.value
    await carregarRelatorios()
  })

  // Carrega relatórios da cidade inicial se admin
  if (currentCidadeId) await carregarRelatorios()
}

async function carregarRelatorios() {
  if (!currentCidadeId && !isAdmin) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">⚠️</div>
        <p>Selecione uma cidade para ver os relatórios.</p>
      </div>
    `
    return
  }

  container.innerHTML = `
    <div class="empty-state">
      <div class="empty-state-icon">📋</div>
      <p>Carregando ocorrências...</p>
    </div>
  `

  const { data: relatorios, error } = await fetchRelatorios({
    cidadeId: currentCidadeId || undefined,
    limit: 100
  })

  if (error) {
    console.error('Erro ao buscar:', error)
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">⚠️</div>
        <p style="color: var(--color-danger);">Erro ao carregar dados. <button class="btn btn-primary btn-sm" onclick="carregarRelatorios()">Tentar novamente</button></p>
      </div>
    `
    return
  }

  if (!relatorios || relatorios.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📭</div>
        <p>Nenhum relatório enviado até o momento.</p>
        <a href="enviar-relatorio.html" class="btn btn-primary mt-md">Enviar primeiro relatório</a>
      </div>
    `
    return
  }

  const gruposPorDia = agruparPorDia(relatorios)

  let html = ''
  let diaIndex = 0
  for (const [dia, data] of Object.entries(gruposPorDia)) {
    const rels = data.rels
    const firstDate = data.firstDate
    const diaFormatado = formatDate(firstDate)
    const isHoje = new Date(firstDate).toDateString() === new Date().toDateString()
    const labelDia = isHoje ? `${diaFormatado} (Hoje)` : diaFormatado
    const totalDia = rels.length
    const resolvidosDia = rels.filter(r => r.status === 'Resolvido').length
    const abertosDia = totalDia - resolvidosDia

    html += `
      <section class="day-section" data-day="${dia}">
        <header class="day-header" onclick="toggleDay(${diaIndex})" style="cursor: pointer;">
          <div class="day-title">
            <span class="day-expand" id="expand-${diaIndex}">▼</span>
            <strong>${labelDia}</strong>
          </div>
          <div class="day-stats">
            <span class="stat total">${totalDia} total</span>
            <span class="stat aberto">${abertosDia} abertos</span>
            <span class="stat resolvido">${resolvidosDia} resolvidos</span>
          </div>
        </header>
        <div class="day-content" id="day-content-${diaIndex}" style="display: block;">
    `

    rels.forEach(rel => {
      const dataFormatada = formatDateTime(rel.created_at)

      html += `
        <article class="report-card" data-id="${rel.id}">
          <header class="report-header">
            <div class="report-info">
              <span class="report-parquimetro">Parquímetro nº ${escapeHtml(String(rel.parquimetro?.numero ?? rel.parquimetro?.identificador ?? '—'))}</span>
              <span class="report-datetime">${dataFormatada}</span>
            </div>
            ${getStatusBadge(rel.status)}
          </header>
          <div class="report-body">
            <div class="report-field">
              <span class="report-field-label">Tipo de Erro:</span>
              <span class="report-field-value">${escapeHtml(rel.tipo_erro_obj ? `${rel.tipo_erro_obj.codigo} - ${rel.tipo_erro_obj.descricao}` : (rel.tipo_erro || '—'))}</span>
            </div>
      `

      if (rel.status === 'Resolvido') {
        html += `
          <div class="report-response">
            <strong>O que foi feito:</strong>
            <div class="report-response-text">${escapeHtml(rel.resposta || 'Sem descrição.')}</div>
          </div>
        `
      } else {
        html += `
          <div class="response-form" id="response-form-${rel.id}">
            <button type="button" class="btn btn-info btn-sm" onclick="mostrarResposta('${rel.id}')">Responder Relatório</button>
            <div id="form-resp-${rel.id}" style="display: none; margin-top: var(--space-md);">
              <label for="texto-resp-${rel.id}"><strong>Descreva o que foi feito:</strong></label>
              <textarea id="texto-resp-${rel.id}" rows="3" placeholder="Digite a solução aplicada..."></textarea>
              <div class="response-form-actions">
                <button type="button" class="btn btn-secondary btn-sm" onclick="esconderResposta('${rel.id}')">Cancelar</button>
                <button type="button" class="btn btn-success btn-sm" onclick="salvarResposta('${rel.id}')">Enviar Resposta</button>
              </div>
            </div>
          </div>
        `
      }

      html += `
          </div>
        </article>
      `
    })

    html += `
        </div>
      </section>
    `
    diaIndex++
  }

  container.innerHTML = html

  window.mostrarResposta = mostrarResposta
  window.esconderResposta = esconderResposta
  window.salvarResposta = salvarResposta
  window.toggleDay = toggleDay
}

function agruparPorDia(relatorios) {
  const grupos = {}
  relatorios.forEach(rel => {
    const date = new Date(rel.created_at)
    const dia = date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-')
    if (!grupos[dia]) grupos[dia] = { rels: [], firstDate: rel.created_at }
    grupos[dia].rels.push(rel)
  })
  return Object.fromEntries(
    Object.entries(grupos)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dia, data]) => [dia, { rels: data.rels, firstDate: data.firstDate }])
  )
}

function toggleDay(index) {
  const content = document.getElementById(`day-content-${index}`)
  const expand = document.getElementById(`expand-${index}`)
  if (content.style.display === 'none') {
    content.style.display = 'block'
    expand.textContent = '▼'
  } else {
    content.style.display = 'none'
    expand.textContent = '▶'
  }
}

function mostrarResposta(id) {
  document.getElementById(`form-resp-${id}`).style.display = 'block'
  document.querySelector(`#response-form-${id} .btn-info`).style.display = 'none'
  document.getElementById(`texto-resp-${id}`).focus()
}

function esconderResposta(id) {
  document.getElementById(`form-resp-${id}`).style.display = 'none'
  document.querySelector(`#response-form-${id} .btn-info`).style.display = 'inline-block'
  document.getElementById(`texto-resp-${id}`).value = ''
}

async function salvarResposta(id) {
  const textarea = document.getElementById(`texto-resp-${id}`)
  const resposta = textarea.value.trim()

  if (!resposta) {
    showToast('Descreva o que foi feito antes de enviar.', 'warning')
    textarea.focus()
    return
  }

  const btn = document.querySelector(`#form-resp-${id} .btn-success`)
  setButtonLoading(btn, true)

  const { error } = await updateRelatorio(id, { status: 'Resolvido', resposta })

  setButtonLoading(btn, false)

  if (error) {
    console.error('Erro ao atualizar:', error)
    showToast('Não foi possível salvar a resposta.', 'error')
  } else {
    showToast('Relatório marcado como resolvido!', 'success')
    carregarRelatorios()
  }
}

init()
