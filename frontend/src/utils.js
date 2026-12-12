import DOMPurify from 'dompurify'

export const KANBAN_COLUMNS = ['New', 'Draft Ready', 'Ticket Created', 'Resolved']

export const CATEGORIES = [
  'All',
  'Bug Report',
  'Refund Request',
  'General Inquiry',
  'Recommendations',
  'Spam',
]

export const URGENCIES = ['All', 'Critical', 'High', 'Medium', 'Low']

export const URGENCY_RANK = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
}

export const NEXT_STATUS = {
  New: 'Draft Ready',
  'Draft Ready': 'Ticket Created',
  'Ticket Created': 'Resolved',
}

export const NEXT_STATUS_LABEL = {
  New: 'Move to Draft Ready',
  'Draft Ready': 'Move to Ticket Created',
  'Ticket Created': 'Resolve',
}

// Correspond Editorial Palette Styles
export const URGENCY_STYLES = {
  Critical: {
    badge: 'bg-[#F6E5E3] text-[#8D3A3C] border-[#8D3A3C]/25',
    dot: 'bg-[#8D3A3C]',
    border: 'border-l-[#8D3A3C]',
  },
  High: {
    badge: 'bg-[#F8EBDD] text-[#965F2F] border-[#B77A42]/30',
    dot: 'bg-[#B77A42]',
    border: 'border-l-[#B77A42]',
  },
  Medium: {
    badge: 'bg-[#F2EDE6] text-[#7B694E] border-[#C6B39A]',
    dot: 'bg-[#7B694E]',
    border: 'border-l-[#C6B39A]',
  },
  Low: {
    badge: 'bg-[#EAF0E7] text-[#5D7258] border-[#60765B]/25',
    dot: 'bg-[#60765B]',
    border: 'border-l-[#60765B]',
  },
}

export const SENTIMENT_STYLES = {
  Angry: 'bg-[#F6E5E3] text-[#8D3A3C] border-[#8D3A3C]/20',
  Frustrated: 'bg-[#F8EBDD] text-[#965F2F] border-[#B77A42]/25',
  Neutral: 'bg-[#F2EDE6] text-[#61564D] border-[#EAE5DD]',
  Positive: 'bg-[#EAF0E7] text-[#5D7258] border-[#60765B]/20',
}

export const CATEGORY_STYLES = {
  'Bug Report': 'bg-[#F6E5E3]/70 text-[#8D3A3C] border-[#8D3A3C]/20',
  'Refund Request': 'bg-[#F8EBDD]/80 text-[#965F2F] border-[#B77A42]/25',
  'General Inquiry': 'bg-[#F2EDE6] text-[#3B1319] border-[#C6B39A]',
  Recommendations: 'bg-[#EAF0E7] text-[#5D7258] border-[#60765B]/25',
  Spam: 'bg-[#EAE5DD] text-[#61564D] border-[#766D62]/30',
}

export function formatSlaCountdown(baseRemainingSeconds, elapsedSeconds, status) {
  if (status === 'Resolved') {
    return {
      label: 'Resolved',
      state: 'resolved',
      seconds: baseRemainingSeconds,
    }
  }

  const liveSeconds = baseRemainingSeconds - elapsedSeconds
  if (liveSeconds < 0) {
    const overdueSecs = Math.abs(liveSeconds)
    const hrs = Math.floor(overdueSecs / 3600)
    const mins = Math.floor((overdueSecs % 3600) / 60)
    const secs = overdueSecs % 60
    const duration =
      hrs > 0
        ? `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`
        : `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
    return {
      label: `SLA OVERDUE (${duration})`,
      state: 'overdue',
      seconds: liveSeconds,
    }
  }

  const hrs = Math.floor(liveSeconds / 3600)
  const mins = Math.floor((liveSeconds % 3600) / 60)
  const secs = liveSeconds % 60
  const formatted = `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s left`

  return {
    label: formatted,
    state: liveSeconds < 3600 ? 'amber' : 'normal',
    seconds: liveSeconds,
  }
}

export function formatTimestamp(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function sanitizePlainText(rawText) {
  if (!rawText) return ''
  return DOMPurify.sanitize(String(rawText), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] })
}

export function maskPiiText(rawText, enabled) {
  const safe = sanitizePlainText(rawText)
  if (!enabled || !safe) return safe
  return safe
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email masked]')
    .replace(/(?<!\w)(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?){1,2}\d{3,4}[-.\s]?\d{4}(?!\w)/g, '[phone masked]')
    .replace(/\b(?:ORD|ACC|ACCT|INV|TXN)[-_]?\d{3,10}\b/gi, (m) => `***${m.slice(-4)}`)
}

export function maskEmail(email, enabled) {
  if (!enabled || !email) return email
  const [local, domain] = email.split('@')
  if (!domain) return '***'
  const prefix = local.slice(0, 2)
  return `${prefix}***@${domain}`
}

export function maskRefId(refId, enabled) {
  if (!enabled || !refId) return refId
  if (refId.length <= 4) return '****'
  return `***${refId.slice(-4)}`
}

/**
 * Deterministic resource & phishing checks for Spam & Security inspection.
 */
export function analyzeSecuritySignals(ticket) {
  const fullText = [
    ticket.subject || '',
    ...(ticket.messages || []).map((m) => m.body || ''),
  ].join('\n')

  const urlMatches = fullText.match(/https?:\/\/[^\s)>"']+/gi) || []
  const suspiciousTld = /\.(biz|xyz|top|click|loan|gq)\b/i.test(
    `${ticket.sender_email || ''} ${urlMatches.join(' ')}`
  )
  const phishingTriggers = [
    'crypto bonus',
    'free backlinks',
    'congratulations you won',
    'claim your prize',
    'wire transfer',
    'guaranteed roi',
    '100% free',
    'click here now',
  ].filter((kw) => fullText.toLowerCase().includes(kw))

  const checks = [
    {
      label: urlMatches.length > 0 ? `${urlMatches.length} External URL(s) Found` : 'No External URLs',
      risk: urlMatches.length > 0 ? 'warn' : 'safe',
      detail: urlMatches.length > 0 ? urlMatches[0] : 'Clean body',
    },
    {
      label: suspiciousTld ? 'Unverified Promo/Bulk Domain' : 'Standard Domain Format',
      risk: suspiciousTld ? 'warn' : 'safe',
      detail: ticket.sender_email?.split('@')[1] || '',
    },
    {
      label:
        phishingTriggers.length > 0
          ? `${phishingTriggers.length} Spam/Phishing Trigger(s)`
          : 'No Phishing Triggers',
      risk: phishingTriggers.length > 0 ? 'high' : 'safe',
      detail: phishingTriggers.join(', ') || 'Passed keyword check',
    },
  ]

  const isFlagged = urlMatches.length > 0 || suspiciousTld || phishingTriggers.length > 0
  return { checks, isFlagged, urls: urlMatches }
}

export function downloadSampleCsv() {
  const rows = [
    ['sender_name', 'sender_email', 'subject', 'body'],
    [
      'Nadia Vance',
      'nadia.vance@fintechly.io',
      'Webhook signature verification failing after v2.4 deploy (ACC-7712)',
      'Hi support, since updating our integration on account ACC-7712, webhook signature checks are throwing HTTP 500 errors in production. Can engineering take a look?',
    ],
    [
      'Jordan Blake',
      'jordan.blake@gmail.com',
      'Refund requested for duplicate annual charge ORD-9924',
      'Hello, I noticed my card was charged twice for Order #ORD-9924. Please review this billing error and help refund the duplicate transaction.',
    ],
    [
      'Jordan Blake',
      'jordan.blake@gmail.com',
      'Re: Refund requested for duplicate annual charge ORD-9924',
      'Still waiting for an update on ORD-9924 — our finance team closes the books tomorrow so please escalate this urgently!',
    ],
    [
      'Jordan Blake',
      'jordan.blake@gmail.com',
      'Refund requested for duplicate annual charge ORD-9924',
      'Hello, I noticed my card was charged twice for Order #ORD-9924. Please review this billing error and help refund the duplicate transaction.',
    ],
  ]

  const csvContent = rows
    .map((row) =>
      row
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', 'sample_triage_emails.csv')
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function exportTicketsCsv(tickets) {
  const headers = [
    'ID',
    'Status',
    'Urgency',
    'Category',
    'Confidence',
    'Sentiment',
    'Sender Name',
    'Sender Email',
    'Order/Account ID',
    'Subject',
    'Summary',
    'SLA Hours',
    'Escalated',
  ]
  const rows = tickets.map((t) => [
    t.id,
    t.status,
    t.urgency,
    t.category,
    `${Math.round((t.confidence ?? 0) * 100)}%`,
    t.sentiment,
    t.sender_name || '',
    t.sender_email,
    t.order_or_account_id || '',
    t.subject,
    t.summary,
    t.sla_hours,
    t.is_escalated ? 'Yes' : 'No',
  ])
  const csv = [headers, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', 'triage_tickets_export.csv')
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
