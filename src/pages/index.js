import { requireAuth, setupGlobalAuthListener } from '../shared/authGuard.js'
import { signOut, getUser, getUserCidadeId, fetchRelatoriosStats, getProfile, fetchParquimetros } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, escapeHtml } from '../shared/ui.js'

// Protege a página
requireAuth('login.html')
setupGlobalAuthListener()

const userInfoEl = document.getElementById('userInfo')
const btnLogout = document.getElementById('btnLogout')

async function init() {
  // Carrega info do usuário
  const user = await getUser()
  let currentCidadeId = null
  if (user) {
    const { data: profile, error } = await getProfile()
    console.log('Index profile:', { profile, error })
    if (profile && !error) {
      userInfoEl.textContent = `${profile.username} (${profile.role})`
      currentCidadeId = profile.cidade_id
      // Atualiza subtitle do dashboard
      const subtitle = document.getElementById('dashboardSubtitle')
      if (subtitle) {
        const isAdmin = profile.role === 'admin'
        const cidade = profile.cidade_id ? 'Cidade vinculada' : (isAdmin ? 'Admin (todas as cidades)' : 'Sem cidade vinculada')
        const regional = profile.regional_id ? ' | Regional vinculada' : ''
        subtitle.textContent = `${cidade}${regional}`
      }
    }
  }

  // Carrega stats rápidas (RLS filtra automaticamente)
  loadStats()

  // Carrega parquímetros da cidade (se tiver cidade no perfil)
  if (currentCidadeId) {
    loadParquimetros(currentCidadeId)
  }

  // Logout
  btnLogout.addEventListener('click', async () => {
    setButtonLoading(btnLogout, true, 'Sair')
    const { error } = await signOut()
    setButtonLoading(btnLogout, false, 'Sair')
    if (error) showToast('Erro ao sair: ' + error.message, 'error')
  })
}

async function loadStats() {
  try {
    const { data, error } = await fetchRelatoriosStats()
    if (!error && data) {
      document.getElementById('statTotal').textContent = data.total
      document.getElementById('statAbertas').textContent = data.abertos
      document.getElementById('statResolvidas').textContent = data.resolvidos
      document.getElementById('quickStats').classList.remove('hidden')
    }
  } catch (e) {
    console.log('Stats não disponíveis:', e)
  }
}

async function loadParquimetros(cidadeId) {
  try {
    const { data, error } = await fetchParquimetros({ cidadeId, status: true })
    if (error) {
      console.error('Erro ao carregar parquímetros:', error)
      return
    }
    if (data && data.length > 0) {
      renderParquimetros(data)
      document.getElementById('parquimetrosSection').classList.remove('hidden')
    }
  } catch (e) {
    console.log('Parquímetros não disponíveis:', e)
  }
}

function renderParquimetros(parquimetros) {
  const container = document.getElementById('parquimetrosList')
  container.innerHTML = parquimetros.map(p => `
    <div class="parquimetro-card">
      <div class="parquimetro-numero">${escapeHtml(p.numero)}</div>
      <div class="parquimetro-info">
        <span class="parquimetro-id">${escapeHtml(p.identificador)}</span>
        <span class="parquimetro-localizacao">${escapeHtml(p.localizacao)}</span>
      </div>
    </div>
  `).join('')
}

init()