import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getProfile, fetchRelatoriosStats, fetchParquimetros } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, escapeHtml } from '../shared/ui.js'

requireAuth('login.html')
setupGlobalAuthListener()

const userInfoEl = document.getElementById('userInfo')
const btnLogout = document.getElementById('btnLogout')

async function init() {
  const user = await getUser()
  let currentCidadeId = null
  if (user) {
    const { data: profile } = await getProfile()
    if (profile) {
      userInfoEl.textContent = `${profile.username} (${profile.role})`
      currentCidadeId = profile.cidade_id
      const subtitle = document.getElementById('dashboardSubtitle')
      if (subtitle) {
        const isAdmin = profile.role === 'admin'
        const cidade = profile.cidade_id ? 'Cidade vinculada' : (isAdmin ? 'Admin (todas as cidades)' : 'Sem cidade vinculada')
        const regional = profile.regional_id ? ' | Regional vinculada' : ''
        subtitle.textContent = `${cidade}${regional}`
      }
    }
  }

  loadStats()
  if (currentCidadeId) loadParquimetros(currentCidadeId)

  btnLogout.addEventListener('click', async () => {
    setButtonLoading(btnLogout, true, 'Sair')
    await signOut()
    setButtonLoading(btnLogout, false, 'Sair')
  })
}

async function loadStats() {
  try {
    const { data, error } = await fetchRelatoriosStats()
    if (!error && data) {
      document.getElementById('statTotal').textContent = data.total
      document.getElementById('statAbertas').textContent = data.abertos
      document.getElementById('statResolvidas').textContent = data.resolvidos
      document.getElementById('quickStats').hidden = false
    }
  } catch (e) { console.log('Stats não disponíveis:', e) }
}

async function loadParquimetros(cidadeId) {
  const { data, error } = await fetchParquimetros({ cidadeId, status: true })
  if (error) return console.error('Erro parquímetros:', error)
  if (!data?.length) return
  const container = document.getElementById('parquimetrosList')
  container.innerHTML = data.map(p => `
    <div class="parquimetro-card">
      <div class="parquimetro-numero">${p.numero}</div>
      <div class="parquimetro-info">
        <span class="parquimetro-id">${escapeHtml(p.identificador)}</span>
        <span class="parquimetro-localizacao">${escapeHtml(p.localizacao)}</span>
      </div>
    </div>
  `).join('')
  document.getElementById('parquimetrosSection').hidden = false
}

init()