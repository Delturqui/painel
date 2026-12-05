/**
 * Utilitários de UI compartilhados: Toast, Loading, Modal, Formatação
 * Sem dependências externas, vanilla JS puro
 */

// ==================== TOAST SYSTEM ====================
const TOAST_CONTAINER_ID = 'toast-container'

function ensureToastContainer() {
  let container = document.getElementById(TOAST_CONTAINER_ID)
  if (!container) {
    container = document.createElement('div')
    container.id = TOAST_CONTAINER_ID
    container.style.cssText = `
      position: fixed; top: 1rem; right: 1rem; z-index: 9999;
      display: flex; flex-direction: column; gap: 0.5rem;
      pointer-events: none; max-width: 360px;
    `
    document.body.appendChild(container)
  }
  return container
}

export function showToast(message, type = 'info', duration = 4000) {
  const container = ensureToastContainer()
  const toast = document.createElement('div')
  toast.style.cssText = `
    pointer-events: auto; padding: 1rem 1.25rem; border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15); font-size: 0.9rem;
    display: flex; align-items: center; gap: 0.5rem;
    animation: slideIn 0.3s ease-out;
    background: ${type === 'error' ? '#dc3545' : type === 'success' ? '#28a745' : type === 'warning' ? '#ffc107' : '#17a2b8'};
    color: ${type === 'warning' ? '#333' : '#fff'};
    font-weight: 500;
  `
  toast.textContent = message
  container.appendChild(toast)

  // Auto remove
  setTimeout(() => {
    toast.style.animation = 'slideOut 0.3s ease-in forwards'
    setTimeout(() => toast.remove(), 300)
  }, duration)

  return toast
}

// Adiciona keyframes uma vez
if (!document.getElementById('toast-styles')) {
  const style = document.createElement('style')
  style.id = 'toast-styles'
  style.textContent = `
    @keyframes slideIn { from { opacity: 0; transform: translateX(100%); } to { opacity: 1; transform: translateX(0); } }
    @keyframes slideOut { from { opacity: 1; transform: translateX(0); } to { opacity: 0; transform: translateX(100%); } }
  `
  document.head.appendChild(style)
}

// ==================== LOADING BUTTON ====================
export function setButtonLoading(button, loading, originalText = null) {
  if (loading) {
    button.dataset.originalText = originalText ?? button.textContent
    button.disabled = true
    button.innerHTML = '<span class="spinner" style="display:inline-block;width:1em;height:1em;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin 0.6s linear infinite;margin-right:0.5rem;"></span>Carregando...'
  } else {
    button.disabled = false
    button.textContent = button.dataset.originalText ?? 'Enviar'
    delete button.dataset.originalText
  }
}

if (!document.getElementById('spinner-styles')) {
  const style = document.createElement('style')
  style.id = 'spinner-styles'
  style.textContent = '@keyframes spin { to { transform: rotate(360deg); } }'
  document.head.appendChild(style)
}

// ==================== MODAL SIMPLES ====================
export function openModal({ title, content, onConfirm, confirmText = 'Confirmar', cancelText = 'Cancelar' }) {
  const overlay = document.createElement('div')
  overlay.style.cssText = `
    position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 10000;
    display: flex; align-items: center; justify-content: center; padding: 1rem;
    animation: fadeIn 0.2s ease-out;
  `
  const modal = document.createElement('div')
  modal.style.cssText = `
    background: white; border-radius: 12px; padding: 1.5rem; max-width: 420px; width: 100%;
    box-shadow: 0 10px 40px rgba(0,0,0,0.2); animation: slideUp 0.3s ease-out;
  `
  modal.innerHTML = `
    <h3 style="margin: 0 0 1rem; font-size: 1.1rem; color: #333;">${title}</h3>
    <div style="margin-bottom: 1.5rem; color: #555; line-height: 1.5;">${content}</div>
    <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
      <button type="button" class="modal-cancel" style="
        padding: 0.625rem 1.25rem; border: 1px solid #ccc; border-radius: 6px;
        background: white; color: #333; cursor: pointer; font-weight: 500;
      ">${cancelText}</button>
      <button type="button" class="modal-confirm" style="
        padding: 0.625rem 1.25rem; border: none; border-radius: 6px;
        background: #007bff; color: white; cursor: pointer; font-weight: 500;
      ">${confirmText}</button>
    </div>
  `

  overlay.appendChild(modal)
  document.body.appendChild(overlay)

  const close = () => {
    overlay.style.animation = 'fadeOut 0.2s ease-in forwards'
    setTimeout(() => overlay.remove(), 200)
  }

  modal.querySelector('.modal-cancel').onclick = close
  modal.querySelector('.modal-confirm').onclick = () => {
    close()
    onConfirm?.()
  }
  overlay.onclick = (e) => e.target === overlay && close()

  if (!document.getElementById('modal-styles')) {
    const style = document.createElement('style')
    style.id = 'modal-styles'
    style.textContent = `
      @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes fadeOut { from { opacity: 1; } to { opacity: 0; } }
      @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
    `
    document.head.appendChild(style)
  }
}

// ==================== FORMATAÇÃO ====================
export function formatDateTime(isoString) {
  if (!isoString) return '-'
  return new Date(isoString).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  })
}

export function formatDate(isoString) {
  if (!isoString) return '-'
  return new Date(isoString).toLocaleDateString('pt-BR')
}

export function getStatusBadge(status) {
  const isResolved = status === 'Resolvido'
  return `
    <span class="status-badge" style="
      display: inline-block; padding: 0.25rem 0.625rem; border-radius: 9999px;
      font-size: 0.75rem; font-weight: 600; text-transform: uppercase;
      background: ${isResolved ? '#d4edda' : '#fff3cd'};
      color: ${isResolved ? '#155724' : '#856404'};
    ">
      ${isResolved ? 'Resolvido' : 'Em aberto'}
    </span>
  `
}

// ==================== VALIDAÇÃO ====================
export function validateRequired(formData, fields) {
  const errors = []
  for (const field of fields) {
    const value = formData.get(field)
    if (!value || (typeof value === 'string' && !value.trim())) {
      errors.push(field)
    }
  }
  return errors
}

export function showFieldError(fieldName, message) {
  const input = document.querySelector(`[name="${fieldName}"], #${fieldName}`)
  if (input) {
    input.style.borderColor = '#dc3545'
    let errorEl = input.parentNode.querySelector('.field-error')
    if (!errorEl) {
      errorEl = document.createElement('div')
      errorEl.className = 'field-error'
      errorEl.style.cssText = 'color: #dc3545; font-size: 0.8rem; margin-top: 0.25rem;'
      input.parentNode.appendChild(errorEl)
    }
    errorEl.textContent = message
  }
}

export function clearFieldErrors(form) {
  form.querySelectorAll('.field-error').forEach(el => el.remove())
  form.querySelectorAll('input, select, textarea').forEach(el => el.style.borderColor = '')
}

// ==================== RENDER HELPERS ====================
export function createElement(html) {
  const template = document.createElement('template')
  template.innerHTML = html.trim()
  return template.content.firstElementChild
}

export function escapeHtml(text) {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}