const API_BASE = 'http://localhost:8000'

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options)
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
    throw new Error(detail)
  }
  return res.json()
}

export function checkHealth() {
  return request('/health')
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
