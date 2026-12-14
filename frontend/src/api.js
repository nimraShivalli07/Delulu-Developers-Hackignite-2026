const isStandaloneViteDev =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
  window.location.port === '5173'

export const API_BASE =
  import.meta.env.VITE_API_BASE ?? (isStandaloneViteDev ? 'http://localhost:8000' : '')

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
  })
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) {
        detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
      }
    } catch {
      // ignore non-JSON error body
    }
    const err = new Error(detail)
    err.status = res.status
    throw err
  }
  return res.json()
}

export function checkHealth() {
  return request('/health')
}

export function fetchCurrentUser() {
  return request('/api/auth/me')
}

export function fetchSupabaseConfig() {
  return request('/api/auth/supabase/config')
}

export function supabaseLogin(accessToken) {
  return request('/api/auth/supabase', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ access_token: accessToken }),
  })
}

export function launchDemoInbox() {
  return request('/api/auth/demo-inbox', { method: 'POST' })
}

export function imapLogin(payload) {
  return request('/api/auth/imap-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function verifyEmailDomain(email) {
  return request('/api/auth/verify-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
}

export function logoutSession() {
  return request('/api/auth/logout', { method: 'POST' })
}

export function disconnectAndPurge() {
  return request('/api/auth/disconnect-purge', { method: 'POST' })
}

export function fetchTickets() {
  return request('/api/tickets')
}

export function fetchStats() {
  return request('/api/stats')
}

export function loadSampleInbox() {
  return request('/api/emails/load-sample', { method: 'POST' })
}

export function ingestEmail(payload) {
  return request('/api/emails/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function uploadEmailsFile(file) {
  const formData = new FormData()
  formData.append('file', file)
  return request('/api/emails/upload', {
    method: 'POST',
    body: formData,
  })
}

export function patchTicket(ticketId, payload) {
  return request(`/api/tickets/${ticketId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function sendTicketReply(ticketId, payload) {
  return request(`/api/tickets/${ticketId}/reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function composeEmail(payload) {
  return request('/api/emails/compose', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function fetchBinTickets() {
  return request('/api/bin')
}

export function moveTicketToBin(ticketId) {
  return request(`/api/tickets/${ticketId}`, { method: 'DELETE' })
}

export function restoreTicketFromBin(ticketId) {
  return request(`/api/tickets/${ticketId}/restore`, { method: 'POST' })
}

export function fetchSlaConfig() {
  return request('/api/sla-config')
}

export function updateSlaConfig(payload) {
  return request('/api/sla-config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function syncInboxNow(maxResults = 25) {
  return request(`/api/mailbox/sync-now?max_results=${maxResults}`, {
    method: 'POST',
  })
}

export function testMailboxConnection(payload) {
  return request('/api/mailbox/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function syncMailboxEmails(payload) {
  return request('/api/mailbox/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function askAssistant(message) {
  return request('/api/assistant/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  })
}
