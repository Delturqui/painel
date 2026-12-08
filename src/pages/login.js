import { redirectIfAuthenticated } from '../shared/authGuard.js'
import { signIn, getEmailByUsername, fetchCidades, getProfile, signOut } from '../shared/supabaseClient.js'
import { showToast, setButtonLoading, clearFieldErrors } from '../shared/ui.js'

redirectIfAuthenticated('index.html')

async function loadCidades() {
  const select = document.getElementById('citySelect')
  const { data, error } = await fetchCidades()
  if (!error && data) data.forEach(c => select.add(new Option(`${c.nome}/${c.uf}`, c.id)))
}
loadCidades()

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  clearFieldErrors(e.target)
  const erroEl = document.getElementById('errorMessage')
  erroEl.hidden = true

  const formData = new FormData(e.target)
  const cidadeId = formData.get('cidade_id')
  const username = formData.get('username').trim().toLowerCase()
  const password = formData.get('password')

  if (!cidadeId || !username || !password) return showError('Preencha tudo.')

  setButtonLoading(document.getElementById('btnLogin'), true)
  const { data: email, error: lookupError } = await getEmailByUsername(username)
  if (lookupError || !email) return showError('Usuário não encontrado.')

  const { data, error } = await signIn(email, password)
  setButtonLoading(document.getElementById('btnLogin'), false)

  if (error) return showError('Senha incorreta.')

  const { data: profile } = await getProfile()
  const isAdmin = profile?.role === 'admin'
  const userCidadeId = profile?.cidade_id

  if (!isAdmin && userCidadeId !== cidadeId) {
    await signOut()
    return showError('Usuário não pertence a esta cidade.')
  }

  showToast('Login ok!', 'success')
  window.location.href = 'index.html'

  function showError(msg) { erroEl.textContent = msg; erroEl.hidden = false }
})