import { redirectIfAuthenticated } from '../shared/authGuard.js'
import { signIn, getEmailByUsername, fetchCidades, getProfile, signOut } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, clearFieldErrors } from '../shared/ui.js'

redirectIfAuthenticated('index.html')

// Carrega cidades no select
async function loadCidades() {
  const select = document.getElementById('citySelect')
  const { data, error } = await fetchCidades()
  if (error) {
    console.error('Erro ao carregar cidades:', error)
    return
  }
  ;(data || []).forEach(c => {
    const opt = document.createElement('option')
    opt.value = c.id
    opt.textContent = `${c.nome}/${c.uf}`
    select.appendChild(opt)
  })
}
loadCidades()

const form = document.getElementById('loginForm')
const btnLogin = document.getElementById('btnLogin')
const errorMessage = document.getElementById('errorMessage')

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  clearFieldErrors(form)
  errorMessage.style.display = 'none'
  errorMessage.textContent = ''

  const formData = new FormData(form)
  const cidadeId = formData.get('cidade_id')
  const username = formData.get('username').trim().toLowerCase()
  const password = formData.get('password')

  if (!cidadeId || !username || !password) {
    errorMessage.textContent = 'Preencha todos os campos.'
    errorMessage.style.display = 'block'
    return
  }

  if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
    errorMessage.textContent = 'Usuário inválido (3-30 chars, apenas letras, números e _).'
    errorMessage.style.display = 'block'
    return
  }

  setButtonLoading(btnLogin, true)

  // Busca email pelo username
  const { data: email, error: lookupError } = await getEmailByUsername(username)

  if (lookupError || !email) {
    setButtonLoading(btnLogin, false)
    errorMessage.textContent = 'Usuário não encontrado.'
    errorMessage.style.display = 'block'
    document.getElementById('username').focus()
    return
  }

  // Login no Supabase Auth
  const { data, error } = await signIn(email, password)
  setButtonLoading(btnLogin, false)

  if (error) {
    errorMessage.textContent = 'Usuário ou senha incorretos.'
    errorMessage.style.display = 'block'
    document.getElementById('password').focus()
    return
  }

  // LOGIN OK - Verifica cidade apenas para NÃO admins
  const { data: profile, error: profileError } = await getProfile()

  console.log('Profile response:', { profile, profileError })

  if (profileError || !profile) {
    await signOut()
    errorMessage.textContent = 'Erro ao carregar perfil: ' + (profileError?.message || 'perfil não encontrado')
    errorMessage.style.display = 'block'
    return
  }

  const userRole = profile.role?.toLowerCase()
  const userCidadeId = profile.cidade_id
  const isAdmin = userRole === 'admin'

  console.log('Login check:', { username, userRole, userCidadeId, selectedCidadeId: cidadeId, isAdmin, profile })

  // NÃO ADMIN: deve pertencer à cidade selecionada
  if (!isAdmin) {
    if (!userCidadeId) {
      await signOut()
      errorMessage.textContent = 'Seu perfil não tem cidade definida. Contate o admin.'
      errorMessage.style.display = 'block'
      return
    }
    if (userCidadeId !== cidadeId) {
      await signOut()
      errorMessage.textContent = 'Este usuário não pertence à cidade selecionada.'
      errorMessage.style.display = 'block'
      return
    }
  }

  // ADMIN: entra em qualquer cidade (ignora verificação)
  // TÉCNICO/GERENTE: só entra se cidade bater

  showToast('Login realizado!', 'success')
  window.location.href = 'index.html'
})