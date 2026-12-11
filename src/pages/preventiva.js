// src/pages/preventiva.js
import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getProfile, fetchCidades, fetchParquimetros, fetchPreventivaParquimetrosComStatus, upsertPreventivaManutencao, fetchPreventivaManutencoes, supabase } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, formatDateTime, escapeHtml } from '../shared/ui.js'

requireAuth('login.html')
setupGlobalAuthListener()

// ============================================
// ESTADO GLOBAL
// ============================================
let currentCidadeId = null
let isAdmin = false
let cidadeSelectEl = null
let currentTipo = 'interna'
let currentSemana = 1
let currentMes = new Date().getMonth() + 1 // 1-12
let currentAno = 2026 // Começa em 2026
let cameraStream = null

// Elementos DOM
const userInfoEl = document.getElementById('userInfo')
const btnLogout = document.getElementById('btnLogout')
const cidadeSelectorContainer = document.getElementById('cidadeSelectorContainer')
const semanaSelect = document.getElementById('semanaSelect')
const mesSelect = document.getElementById('mesSelect')
const anoSelect = document.getElementById('anoSelect')
const semanaAtualInterna = document.getElementById('semanaAtualInterna')
const anoAtualInterna = document.getElementById('anoAtualInterna')
const semanaAtualExterna = document.getElementById('semanaAtualExterna')
const anoAtualExterna = document.getElementById('anoAtualExterna')
const tbodyInterna = document.querySelector('#tabelaInterna tbody')
const tbodyExterna = document.querySelector('#tabelaExterna tbody')
const emptyInterna = document.getElementById('emptyInterna')
const emptyExterna = document.getElementById('emptyExterna')
const internaFormSection = document.getElementById('internaFormSection')
const externaFormSection = document.getElementById('externaFormSection')
const formInterna = document.getElementById('formInterna')
const formExterna = document.getElementById('formExterna')
const internaParquimetroId = document.getElementById('internaParquimetroId')
const externaParquimetroId = document.getElementById('externaParquimetroId')
const internaOutrosContainer = document.getElementById('internaOutrosContainer')
const cameraPreview = document.getElementById('cameraPreview')
const cameraVideo = document.getElementById('cameraVideo')
const cameraCanvas = document.getElementById('cameraCanvas')
const capturedImage = document.getElementById('capturedImage')
const externaFotoBase64 = document.getElementById('externaFotoBase64')
const exportSemana = document.getElementById('exportSemana')
const exportMes = document.getElementById('exportMes')
const exportAno = document.getElementById('exportAno')

// ============================================
// INICIALIZAÇÃO
// ============================================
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

  setupAnoSelect()
  setupTabs()
  setupForms()
  setupCamera()
  setupExport()

  if (isAdmin) await createCidadeSelector()
  await loadData()
}

function setupAnoSelect() {
  // Anos a partir de 2026
  for (let i = 2026; i <= new Date().getFullYear() + 1; i++) {
    const opt = new Option(i, i)
    if (i === currentAno) opt.selected = true
    anoSelect.add(opt.cloneNode(true))
    exportAno.add(opt.cloneNode(true))
  }
  currentAno = 2026

  // Meses (1-12) - popula APENAS os <select> de mês (header + export)
  // internaMes e externaMes são hidden inputs, não selects
  const mesSelectIds = ['mesSelect', 'exportMes']

  for (let i = 1; i <= 12; i++) {
    const mesNome = new Date(2026, i - 1).toLocaleString('pt-BR', { month: 'long' })
    mesSelectIds.forEach(id => {
      const sel = document.getElementById(id)
      if (sel && sel.tagName === 'SELECT' && !Array.from(sel.options).some(o => o.value == i)) {
        const opt = new Option(mesNome, i)
        sel.add(opt)
      }
    })
  }
  currentMes = new Date().getMonth() + 1

  // Set values immediately after populating
  mesSelect.value = currentMes
  exportMes.value = currentMes

  // Event listeners para selects globais (header)
  semanaSelect.addEventListener('change', async () => {
    currentSemana = parseInt(semanaSelect.value)
    await loadData()
  })

  mesSelect.addEventListener('change', async () => {
    currentMes = parseInt(mesSelect.value)
    await loadData()
  })

  anoSelect.addEventListener('change', async () => {
    currentAno = parseInt(anoSelect.value)
    await loadData()
  })
}

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab
      document.querySelectorAll('.tab-btn').forEach(b => {
        b.classList.remove('active')
        b.setAttribute('aria-selected', 'false')
      })
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'))
      btn.classList.add('active')
      btn.setAttribute('aria-selected', 'true')
      document.getElementById(`tab-${tab}`).classList.add('active')
      currentTipo = tab
      loadData()
    })
  })
}

function setupForms() {
  // Form Interna
  formInterna.addEventListener('submit', handleSubmitInterna)
  document.getElementById('btnCancelarInterna').onclick = () => closeForm('interna')

  // Checkbox "outros" mostra input extra
  formInterna.querySelectorAll('input[name="servicos"]').forEach(cb => {
    cb.addEventListener('change', () => {
      const outros = formInterna.querySelector('input[name="servicos"][value="outros"]')
      internaOutrosContainer.style.display = outros.checked ? 'block' : 'none'
    })
  })

  // Form Externa
  formExterna.addEventListener('submit', handleSubmitExterna)
  document.getElementById('btnCancelarExterna').onclick = () => closeForm('externa')
}

function setupCamera() {
  const btnAbrirCamera = document.getElementById('btnAbrirCamera')
  const btnTirarFoto = document.getElementById('btnTirarFoto')
  const btnCancelarCamera = document.getElementById('btnCancelarCamera')
  const btnRemoverFoto = document.getElementById('btnRemoverFoto')

  btnAbrirCamera.onclick = async () => {
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      })
      cameraVideo.srcObject = cameraStream
      cameraPreview.style.display = 'block'
      cameraVideo.style.display = 'block'
      capturedImage.style.display = 'none'
      btnAbrirCamera.style.display = 'none'
      btnTirarFoto.style.display = 'inline-flex'
      btnCancelarCamera.style.display = 'inline-flex'
      btnRemoverFoto.style.display = 'none'
      externaFotoBase64.value = ''
    } catch (e) {
      console.error('Erro ao abrir câmera:', e)
      showToast('Erro ao acessar câmera. Verifique permissões.', 'error')
    }
  }

  btnTirarFoto.onclick = () => {
    const ctx = cameraCanvas.getContext('2d')
    cameraCanvas.width = cameraVideo.videoWidth
    cameraCanvas.height = cameraVideo.videoHeight
    ctx.drawImage(cameraVideo, 0, 0)
    const dataUrl = cameraCanvas.toDataURL('image/jpeg', 0.8)
    externaFotoBase64.value = dataUrl
    capturedImage.src = dataUrl
    capturedImage.style.display = 'block'
    cameraVideo.style.display = 'none'
    btnTirarFoto.style.display = 'none'
    btnRemoverFoto.style.display = 'inline-flex'
    showToast('Foto capturada!', 'success')
  }

  btnCancelarCamera.onclick = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(t => t.stop())
      cameraStream = null
    }
    cameraPreview.style.display = 'none'
    cameraVideo.style.display = 'block'
    capturedImage.style.display = 'none'
    btnAbrirCamera.style.display = 'inline-flex'
    btnTirarFoto.style.display = 'none'
    btnCancelarCamera.style.display = 'none'
    btnRemoverFoto.style.display = 'none'
    externaFotoBase64.value = ''
  }

  btnRemoverFoto.onclick = () => {
    externaFotoBase64.value = ''
    capturedImage.style.display = 'none'
    cameraVideo.style.display = 'block'
    btnTirarFoto.style.display = 'inline-flex'
    btnRemoverFoto.style.display = 'none'
  }
}

function setupExport() {
  exportSemana.value = currentSemana
  exportMes.value = currentMes
  exportAno.value = currentAno
  document.getElementById('btnGerarPlanilha').onclick = gerarPlanilhaExcel
}

async function createCidadeSelector() {
  const { data: cidades } = await fetchCidades({ ativas: true })
  if (!cidades?.length) return

  // Cria label + select para melhor UX (igual ver-relatorios)
  const wrapper = document.createElement('div')
  wrapper.style.display = 'flex'
  wrapper.style.alignItems = 'center'
  wrapper.style.gap = 'var(--space-sm)'
  wrapper.style.flexWrap = 'wrap'
  wrapper.innerHTML = '<label for="adminCidadeSelect" class="text-sm text-muted" style="white-space: nowrap;">Cidade:</label>'

  cidadeSelectEl = document.createElement('select')
  cidadeSelectEl.id = 'adminCidadeSelect'
  cidadeSelectEl.className = 'form-select'
  cidadeSelectEl.style.minWidth = '220px'
  cidadeSelectEl.innerHTML = '<option value="">Selecione a cidade...</option>'
  cidades.forEach(c => {
    const opt = new Option(`${c.nome}/${c.uf}`, c.id)
    if (c.id === currentCidadeId) opt.selected = true
    cidadeSelectEl.add(opt)
  })

  wrapper.appendChild(cidadeSelectEl)

  const container = document.getElementById('cidadeSelectorContainer')
  container.appendChild(wrapper)

  cidadeSelectEl.addEventListener('change', async () => {
    currentCidadeId = cidadeSelectEl.value || null
    await loadData()
  })
}

// ============================================
// CARREGAMENTO DE DADOS
// ============================================
async function loadData() {
  // Atualiza labels SEMPRE (mesmo antes do early return para admin)
  updateLabels()

  // Para admin: se não selecionou cidade, mostra mensagem pedindo para selecionar
  if (isAdmin && !currentCidadeId) {
    showEmpty('interna', 'Selecione uma cidade no seletor acima para ver os parquímetros.')
    showEmpty('externa', 'Selecione uma cidade no seletor acima para ver os parquímetros.')
    return
  }

  // Para não-admin: usa cidade do perfil
  if (!currentCidadeId && !isAdmin) {
    showEmpty('interna', 'Você não tem cidade atribuída.')
    showEmpty('externa', 'Você não tem cidade atribuída.')
    return
  }

  // Carrega parquimetros com status da preventiva
  await loadTabela('interna')
  await loadTabela('externa')

  // NÃO abre formulários automaticamente - só abre ao clicar em "Fazer"
}

function updateLabels() {
  // Atualiza labels do header (semana + mês/ano)
  const mesNome = new Date(currentAno, currentMes - 1).toLocaleString('pt-BR', { month: 'long' })
  // HTML já tem "Semana " antes do span e " / " entre spans
  // label deve ser só o número da semana + mês/ano (sem "Semana " duplicado)
  const label = `${currentSemana} - ${mesNome}/${currentAno}`

  semanaAtualInterna.textContent = label
  anoAtualInterna.textContent = ''
  semanaAtualExterna.textContent = label
  anoAtualExterna.textContent = ''

  // Atualiza selects globais (header)
  semanaSelect.value = currentSemana
  mesSelect.value = currentMes
  anoSelect.value = currentAno

  exportSemana.value = currentSemana
  exportMes.value = currentMes
  exportAno.value = currentAno
}

async function loadTabela(tipo) {
  const tbody = document.querySelector(`#tabela${tipo.charAt(0).toUpperCase() + tipo.slice(1)} tbody`)
  const emptyEl = document.getElementById(`empty${tipo.charAt(0).toUpperCase() + tipo.slice(1)}`)

  tbody.innerHTML = '<tr><td colspan="7" class="text-center">Carregando...</td></tr>'

  console.log('[preventiva] loadTabela', { tipo, cidadeId: currentCidadeId, semana: currentSemana, mes: currentMes, ano: currentAno, isAdmin })

  const { data, error } = await fetchPreventivaParquimetrosComStatus({
    cidadeId: currentCidadeId,
    tipo,
    semana: currentSemana,
    mes: currentMes,
    ano: currentAno
  })

  console.log('[preventiva] fetch result', { tipo, data, error: error ? { message: error.message, details: error.details, hint: error.hint, code: error.code } : null })

  if (error) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="color: var(--color-danger);">Erro: ${error.message}</td></tr>`
    return
  }

  if (!data?.length) {
    tbody.innerHTML = ''
    emptyEl.hidden = false
    return
  }

  emptyEl.hidden = true
  tbody.innerHTML = data.map((p, i) => {
    const prev = p.preventiva
    const feito = prev ? '✅ Feito' : '⏳ Pendente'
    const badgeClass = prev ? 'status-badge--resolvido' : 'status-badge--aberto'
    const servicos = prev?.servicos_realizados?.join(', ') || '-'
    const dataHora = prev ? formatDateTime(prev.created_at) : '-'

    if (currentTipo === 'interna') {
      return `
        <tr class="${prev ? 'row-done' : ''}">
          <td>${p.numero}</td>
          <td>${escapeHtml(p.identificador)}</td>
          <td>${escapeHtml(p.localizacao || '-')}</td>
          <td><span class="status-badge ${badgeClass}">${feito}</span></td>
          <td>${escapeHtml(servicos)}</td>
          <td>${dataHora}</td>
          <td>
            <button class="btn btn-sm btn-${prev ? 'outline' : 'primary'}" onclick="openForm('interna', ${jsArg(p.id)}, ${jsArg(p.numero)}, ${jsArg(p.identificador)}, ${jsArg(p.localizacao || '')})">
              ${prev ? '✏️ Editar' : '✅ Fazer'}
            </button>
          </td>
        </tr>
      `
    } else {
      const temFoto = prev?.foto_url ? '📸 Foto' : '📷 Sem foto'
      return `
        <tr class="${prev ? 'row-done' : ''}">
          <td>${p.numero}</td>
          <td>${escapeHtml(p.identificador)}</td>
          <td>${escapeHtml(p.localizacao || '-')}</td>
          <td><span class="status-badge ${badgeClass}">${feito}</span></td>
          <td>${temFoto}</td>
          <td>${dataHora}</td>
          <td>
            <button class="btn btn-sm btn-${prev ? 'outline' : 'primary'}" onclick="openForm('externa', ${jsArg(p.id)}, ${jsArg(p.numero)}, ${jsArg(p.identificador)}, ${jsArg(p.localizacao || '')})">
              ${prev ? '✏️ Editar' : '📸 Fazer'}
            </button>
          </td>
        </tr>
      `
    }
  }).join('')
}

// ============================================
// FORMULÁRIOS
// ============================================
// Converte um valor em argumento seguro para usar dentro de onclick="..."
// (texto entre aspas + escape de HTML, para aceitar UUID, aspas e acentos)
function jsArg(value) {
  return JSON.stringify(value ?? '')
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function openForm(tipo, parquimetroId, numero, identificador, localizacao) {
  currentTipo = tipo
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.remove('active')
    b.setAttribute('aria-selected', 'false')
  })
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'))
  document.querySelector(`.tab-btn[data-tab="${tipo}"]`).classList.add('active')
  document.getElementById(`tab-${tipo}`).classList.add('active')
  currentTipo = tipo

  const form = tipo === 'interna' ? formInterna : formExterna
  const parquimetroIdEl = tipo === 'interna' ? internaParquimetroId : externaParquimetroId
  const formTitle = tipo === 'interna' ? document.getElementById('internaFormTitle') : document.getElementById('externaFormTitle')

  parquimetroIdEl.value = parquimetroId
  form.reset()

  // Preenche dados do parquímetro no título (sem semana/ano/mês no formulário)
  formTitle.textContent = `Registrar Manutenção ${tipo === 'interna' ? 'Interna' : 'Externa'} - Parquímetro ${numero} (${identificador})`

  // Reset camera for externa
  if (tipo === 'externa') {
    closeCamera()
    externaFotoBase64.value = ''
    capturedImage.style.display = 'none'
    cameraVideo.style.display = 'none'
    cameraPreview.style.display = 'none'
    document.getElementById('btnAbrirCamera').style.display = 'inline-flex'
    document.getElementById('btnTirarFoto').style.display = 'none'
    document.getElementById('btnCancelarCamera').style.display = 'none'
    document.getElementById('btnRemoverFoto').style.display = 'none'
  }

  // Scroll para o formulário
  const formSection = tipo === 'interna' ? document.getElementById('internaFormSection') : document.getElementById('externaFormSection')
  formSection.hidden = false
  formSection.scrollIntoView({ behavior: 'smooth' })
}

function closeForm(tipo) {
  const formSection = tipo === 'interna' ? document.getElementById('internaFormSection') : document.getElementById('externaFormSection')
  formSection.hidden = true
  if (tipo === 'externa') closeCamera()
}

async function handleSubmitInterna(e) {
  e.preventDefault()
  const formData = new FormData(formInterna)
  const parquimetroId = internaParquimetroId.value
  const servicos = formData.getAll('servicos')
  const outros = formData.get('outros')
  const observacao = formData.get('observacao')

  if (!parquimetroId || servicos.length === 0) {
    return showToast('Complete todos os campos.', 'warning')
  }

  if (servicos.includes('outros') && !outros.trim()) {
    return showToast('Especifique "outros" serviços.', 'warning')
  }

  const servicosFinal = servicos.filter(s => s !== 'outros')
  if (outros.trim()) servicosFinal.push(`Outros: ${outros.trim()}`)

  const btn = document.getElementById('btnSalvarInterna')
  setButtonLoading(btn, true)

  const { error } = await upsertPreventivaManutencao({
    cidadeId: currentCidadeId,
    parquimetroId,
    tipo: 'interna',
    semana: currentSemana,
    mes: currentMes,
    ano: currentAno,
    servicosRealizados: servicosFinal,
    observacao
  })

  setButtonLoading(btn, false)

  if (error) showToast('Erro: ' + error.message, 'error')
  else {
    showToast('Manutenção interna salva!', 'success')
    closeForm('interna')
    await loadData()
  }
}

async function handleSubmitExterna(e) {
  e.preventDefault()
  const formData = new FormData(formExterna)
  const parquimetroId = externaParquimetroId.value
  const observacao = formData.get('observacao')
  const fotoBase64 = externaFotoBase64.value

  if (!parquimetroId) {
    return showToast('Complete todos os campos.', 'warning')
  }

  if (!fotoBase64) {
    return showToast('Tire uma foto da limpeza externa.', 'warning')
  }

  const btn = document.getElementById('btnSalvarExterna')
  setButtonLoading(btn, true)

  // Upload da foto para Supabase Storage
  let fotoUrl = null
  try {
    const base64Data = fotoBase64.split(',')[1]
    const fileName = `preventiva/externa_${parquimetroId}_${Date.now()}.jpg`
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('preventiva-fotos')
      .upload(fileName, Uint8Array.from(atob(base64Data), c => c.charCodeAt(0)), {
        contentType: 'image/jpeg',
        upsert: true
      })

    if (uploadError) throw uploadError

    const { data: urlData } = supabase.storage.from('preventiva-fotos').getPublicUrl(fileName)
    fotoUrl = urlData.publicUrl
  } catch (e) {
    console.error('Erro upload foto:', e)
    showToast('Erro ao salvar foto. Tente novamente.', 'error')
    setButtonLoading(btn, false)
    return
  }

  const { error } = await upsertPreventivaManutencao({
    cidadeId: currentCidadeId,
    parquimetroId,
    tipo: 'externa',
    semana: currentSemana,
    mes: currentMes,
    ano: currentAno,
    servicosRealizados: ['limpeza_externa'],
    fotoUrl,
    observacao
  })

  setButtonLoading(btn, false)

  if (error) showToast('Erro: ' + error.message, 'error')
  else {
    showToast('Manutenção externa salva!', 'success')
    closeForm('externa')
    await loadData()
  }
}

function closeCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop())
    cameraStream = null
  }
  cameraPreview.style.display = 'none'
  cameraVideo.style.display = 'none'
  capturedImage.style.display = 'none'
  cameraPreview.style.display = 'none'
  document.getElementById('btnAbrirCamera').style.display = 'inline-flex'
  document.getElementById('btnTirarFoto').style.display = 'none'
  document.getElementById('btnCancelarCamera').style.display = 'none'
  document.getElementById('btnRemoverFoto').style.display = 'none'
  externaFotoBase64.value = ''
}

// ============================================
// EXPORTAR EXCEL
// ============================================
async function gerarPlanilhaExcel() {
  const semana = parseInt(exportSemana.value)
  const mes = parseInt(exportMes.value)
  const ano = parseInt(exportAno.value)

  if (!currentCidadeId) return showToast('Selecione uma cidade.', 'warning')

  const btn = document.getElementById('btnGerarPlanilha')
  setButtonLoading(btn, true)

  try {
    // Busca todas as preventivas da semana/mês/ano
    const [internaRes, externaRes] = await Promise.all([
      fetchPreventivaManutencoes({ cidadeId: currentCidadeId, tipo: 'interna', semana, mes, ano }),
      fetchPreventivaManutencoes({ cidadeId: currentCidadeId, tipo: 'externa', semana, mes, ano })
    ])

    const interna = internaRes.data || []
    const externa = externaRes.data || []

    // Cria workbook
    const wb = XLSX.utils.book_new()

    // Aba Resumo
    const resumoData = [
      ['Relatório de Manutenção Preventiva', '', '', '', ''],
      ['Semana', semana, '', 'Mês', new Date(2026, currentMes - 1).toLocaleString('pt-BR', { month: 'long' }), '', 'Ano', ano],
      ['Cidade', (await fetchCidades({ ativas: true })).data?.find(c => c.id === currentCidadeId)?.nome || '', '', ''],
      ['Gerado em', formatDateTime(new Date().toISOString()), '', '', ''],
      [''],
      ['RESUMO INTERNA', '', '', '', ''],
      ['Total Parquímetros', '', '', '', ''],
      ['Feitos', '', '', '', ''],
      ['Pendentes', '', '', '', ''],
      [''],
      ['RESUMO EXTERNA', '', '', '', ''],
      ['Total Parquímetros', '', '', '', ''],
      ['Feitos', '', '', '', ''],
      ['Pendentes', '', '', '', '']
    ]
    const wsResumo = XLSX.utils.aoa_to_sheet(resumoData)
    XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo')

    // Aba Interna
    const { data: parquimetros } = await fetchPreventivaParquimetrosComStatus({
      cidadeId: currentCidadeId, tipo: 'interna', semana: currentSemana, mes: currentMes, ano: currentAno
    })

    const internaData = [
      ['Número', 'ID Equipamento', 'Localização', 'Status', 'Serviços', 'Data/Hora', 'Observação']
    ]
    parquimetros.forEach(p => {
      const prev = p.preventiva
      internaData.push([
        p.numero,
        p.identificador,
        p.localizacao || '-',
        prev ? 'Feito' : 'Pendente',
        prev?.servicos_realizados?.join('; ') || '-',
        prev ? formatDateTime(prev.created_at) : '-',
        prev?.observacao || '-'
      ])
    })
    const wsInterna = XLSX.utils.aoa_to_sheet(internaData)
    XLSX.utils.book_append_sheet(wb, wsInterna, 'Interna')

    // Aba Externa
    const { data: parquimetrosExt } = await fetchPreventivaParquimetrosComStatus({
      cidadeId: currentCidadeId, tipo: 'externa', semana: currentSemana, mes: currentMes, ano: currentAno
    })

    const externaData = [
      ['Número', 'ID Equipamento', 'Localização', 'Status', 'Foto', 'Data/Hora', 'Observação']
    ]
    parquimetrosExt.forEach(p => {
      const prev = p.preventiva
      externaData.push([
        p.numero,
        p.identificador,
        p.localizacao || '-',
        prev ? 'Feito' : 'Pendente',
        prev?.foto_url ? 'Sim' : 'Não',
        prev ? formatDateTime(prev.created_at) : '-',
        prev?.observacao || '-'
      ])
    })
    const wsExterna = XLSX.utils.aoa_to_sheet(externaData)
    XLSX.utils.book_append_sheet(wb, wsExterna, 'Externa')

    // Download
    const cidadeNome = (await fetchCidades({ ativas: true })).data?.find(c => c.id === currentCidadeId)?.nome || 'Cidade'
    const fileName = `Preventiva_Sem${currentSemana}_Mes${currentMes}_${currentAno}_${cidadeNome.replace(/\s+/g, '_')}.xlsx`
    XLSX.writeFile(wb, fileName)
    showToast('Planilha gerada com sucesso!', 'success')
  } catch (e) {
    console.error('Erro ao gerar planilha:', e)
    showToast('Erro ao gerar planilha: ' + e.message, 'error')
  } finally {
    setButtonLoading(document.getElementById('btnGerarPlanilha'), false)
  }
}

function showEmpty(tipo, msg) {
  const tbody = document.querySelector(`#tabela${tipo.charAt(0).toUpperCase() + tipo.slice(1)} tbody`)
  const emptyEl = document.getElementById(`empty${tipo.charAt(0).toUpperCase() + tipo.slice(1)}`)
  tbody.innerHTML = ''
  emptyEl.textContent = msg
  emptyEl.hidden = false
}

// Expor funções globais
window.openForm = openForm
window.closeForm = closeForm

init()
