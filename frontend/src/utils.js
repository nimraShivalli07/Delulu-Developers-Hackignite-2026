export const KANBAN_COLUMNS = ['New', 'Draft Ready', 'Ticket Created', 'Resolved']

export const CATEGORIES = ['All', 'Bug Report', 'Refund Request', 'General Inquiry', 'Spam']

export const URGENCIES = ['All', 'Critical', 'High', 'Medium', 'Low']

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

export const URGENCY_STYLES = {
  Critical: {
    badge: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-600',
    border: 'border-l-red-500',
  },
  High: {
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    dot: 'bg-orange-500',
    border: 'border-l-orange-500',
  },
  Medium: {
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
    border: 'border-l-amber-400',
  },
  Low: {
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    border: 'border-l-slate-300',
  },
}

export const SENTIMENT_STYLES = {
  Angry: 'bg-rose-50 text-rose-700 border-rose-200',
  Frustrated: 'bg-amber-50 text-amber-700 border-amber-200',
  Neutral: 'bg-slate-100 text-slate-600 border-slate-200',
  Positive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

export const CATEGORY_STYLES = {
  'Bug Report': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Refund Request': 'bg-purple-50 text-purple-700 border-purple-200',
  'General Inquiry': 'bg-sky-50 text-sky-700 border-sky-200',
  Spam: 'bg-zinc-100 text-zinc-600 border-zinc-300',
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
