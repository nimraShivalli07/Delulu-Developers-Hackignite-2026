import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, Eye, EyeOff, FileSpreadsheet, Mail, MailPlus, Settings, ShieldCheck, Upload, X } from 'lucide-react'
import { GOOGLE_OAUTH_CONNECT_URL, fetchGoogleOAuthStatus, syncGmailOAuth, syncMailboxEmails, testMailboxConnection } from '../api'
import { downloadSampleCsv } from '../utils'

function ModalShell({ title, subtitle, icon: Icon, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">{title}</h2>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function PasteEmailModal({ open, onClose, onSubmit }) {
  const [senderName, setSenderName] = useState('')
  const [senderEmail, setSenderEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await onSubmit({
        sender_name: senderName.trim(),
        sender_email: senderEmail.trim(),
        subject: subject.trim(),
        body: body.trim(),
      })
      setSenderName('')
      setSenderEmail('')
      setSubject('')
      setBody('')
      onClose()
    } catch (err) {
      setError(err.message || 'Failed to ingest email')
    } finally {
      setSubmitting(false)
    }
  }

  const fillPreset = (preset) => {
    if (preset === 'refund_limit') {
      setSenderName('Kiran Rao')
      setSenderEmail('kiran.rao@retailpulse.com')
      setSubject('URGENT: Refund time limit expires today for Order #ORD-9104')
      setBody(
        "Hi billing team, we were overcharged $299 on Order #ORD-9104 and our finance refund window closes in 3 hours. If this isn't reviewed immediately, our bank will file a chargeback. Please escalate!"
      )
    } else if (preset === 'critical_bug') {
      setSenderName('Aarav Mehta')
      setSenderEmail('aarav@payflow.io')
      setSubject('URGENT: Production checkout API returning HTTP 500 for all users')
      setBody(
        'Our production checkout is completely down and all users are seeing HTTP 500 errors. Please escalate immediately!'
      )
    } else if (preset === 'medium_refund') {
      setSenderName('Rohan Verma')
      setSenderEmail('rohan@studio9.co')
      setSubject('Refund request for Order #ORD-6410')
      setBody(
        'Hello, I would like to request a refund for my recent subscription order #ORD-6410 as we switched plans.'
      )
    }
  }

  return (
    <ModalShell
      title="Paste Inbound Email"
      subtitle="Runs AI triage, thread matching, duplicate detection, and SLA calculation"
      icon={MailPlus}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="flex flex-wrap items-center gap-1.5 rounded-[7px] border border-[#EAE5DD] bg-[#FAF9F6] px-2.5 py-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#7B694E]">
            Quick Fill:
          </span>
          <button
            type="button"
            onClick={() => fillPreset('refund_limit')}
            className="rounded-full border border-[#8D3A3C]/30 bg-[#F6E5E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#8D3A3C] hover:opacity-85"
          >
            Refund Time-Limit
          </button>
          <button
            type="button"
            onClick={() => fillPreset('critical_bug')}
            className="rounded-full border border-[#B77A42]/30 bg-[#F8EBDD] px-2.5 py-0.5 text-[11px] font-semibold text-[#965F2F] hover:opacity-85"
          >
            Critical Bug
          </button>
          <button
            type="button"
            onClick={() => fillPreset('medium_refund')}
            className="rounded-full border border-[#EAE5DD] bg-[#F2EDE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#3B1319] hover:opacity-85"
          >
            Medium Refund
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Sender Name
            </label>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="e.g. Maya Lin"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Sender Email <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              required
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              placeholder="maya@company.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Subject <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Error 500 on checkout for ORD-8841"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Email Body <span className="text-red-500">*</span>
          </label>
          <textarea
            required
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Paste customer message body here..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-[6px] bg-[#3B1319] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52262B] disabled:opacity-50"
          >
            {submitting ? 'Triaging...' : 'Ingest & Triage'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

export function UploadFileModal({ open, onClose, onUpload }) {
  const [file, setFile] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!file) {
      setError('Please choose a .csv or .json file first.')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      await onUpload(file)
      setFile(null)
      onClose()
    } catch (err) {
      setError(err.message || 'Upload failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalShell
      title="Bulk Upload CSV or JSON"
      subtitle="Upload batched customer emails or download a ready-to-test sample CSV"
      icon={Upload}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
            <div>
              <p className="text-xs font-bold text-indigo-950">Need a test file?</p>
              <p className="text-[11px] text-indigo-700">
                4 mixed emails including a follow-up escalation &amp; duplicate
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={downloadSampleCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download Sample CSV
          </button>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-7 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
          <Upload className="h-6 w-6 text-slate-400" />
          <span className="mt-2 text-xs font-semibold text-slate-700">
            {file ? file.name : 'Click to select a .csv or .json file'}
          </span>
          <span className="mt-1 text-[11px] text-slate-400">
            Supports sender_email, sender_name, subject, body columns
          </span>
          <input
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="hidden"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-[6px] bg-[#3B1319] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52262B] disabled:opacity-50"
          >
            {submitting ? 'Uploading...' : 'Upload & Process'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

const SLA_FIELDS = [
  { key: 'Critical', label: 'Critical Urgency Override' },
  { key: 'Bug Report', label: 'Bug Report' },
  { key: 'Refund Request', label: 'Refund Request' },
  { key: 'General Inquiry', label: 'General Inquiry' },
  { key: 'Recommendations', label: 'Recommendations' },
  { key: 'Spam', label: 'Spam' },
]

export function SlaSettingsModal({ open, onClose, initialConfig, onSave }) {
  const [config, setConfig] = useState({
    Critical: 4,
    'Bug Report': 8,
    'Refund Request': 24,
    'General Inquiry': 48,
    Recommendations: 48,
    Spam: 72,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (initialConfig) {
      setConfig((prev) => ({ ...prev, ...initialConfig }))
    }
  }, [initialConfig, open])

  if (!open) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const payload = {}
      for (const { key } of SLA_FIELDS) {
        payload[key] = Math.max(1, Number(config[key]) || 1)
      }
      await onSave(payload)
      onClose()
    } catch (err) {
      setError(err.message || 'Failed to update SLA settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalShell
      title="SLA Threshold Settings"
      subtitle="Configure target response hours; saving recalculates open ticket deadlines"
      icon={Settings}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {SLA_FIELDS.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between px-3.5 py-2.5">
              <label htmlFor={`sla-${key}`} className="text-xs font-semibold text-slate-700">
                {label}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={`sla-${key}`}
                  type="number"
                  min={1}
                  max={720}
                  required
                  value={config[key] ?? 24}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      [key]: Number(e.target.value),
                    }))
                  }
                  className="w-20 rounded-lg border border-slate-300 px-2.5 py-1 text-right font-mono text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <span className="text-xs text-slate-500">hours</span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-[6px] bg-[#3B1319] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52262B] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save SLA Rules'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

export function ConnectMailboxModal({ open, onClose, defaultEmail, connectedAccounts = [], onSynced }) {
  const [provider, setProvider] = useState('gmail_oauth')
  const [oauthConfigured, setOauthConfigured] = useState(false)
  const [email, setEmail] = useState(defaultEmail || '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [imapHost, setImapHost] = useState('')
  const [imapPort, setImapPort] = useState(993)
  const [limit, setLimit] = useState(25)
  const [testing, setTesting] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [error, setError] = useState('')

  const hasGmailOAuth = connectedAccounts.some((a) => a.provider === 'gmail_oauth')

  useEffect(() => {
    if (!open) return
    fetchGoogleOAuthStatus()
      .then((res) => setOauthConfigured(Boolean(res.configured)))
      .catch(() => {})
    if (defaultEmail && defaultEmail !== 'admin@correspond.io') {
      setEmail(defaultEmail)
    }
  }, [defaultEmail, open])

  if (!open) return null

  const buildPayload = () => ({
    provider,
    email: email.trim(),
    password,
    imap_host: provider === 'custom' ? imapHost.trim() : undefined,
    imap_port: Number(imapPort) || 993,
    limit: Number(limit) || 8,
  })

  const handleSyncGmailOAuth = async () => {
    setError('')
    setStatusMsg('')
    setSyncing(true)
    try {
      const res = await syncGmailOAuth(25)
      await onSynced(res, connectedAccounts.find((a) => a.provider === 'gmail_oauth')?.email_address || 'Gmail')
      onClose()
    } catch (err) {
      setError(err.message || 'Gmail sync failed')
    } finally {
      setSyncing(false)
    }
  }

  const handleTest = async () => {
    setError('')
    setStatusMsg('')
    setTesting(true)
    try {
      const res = await testMailboxConnection(buildPayload())
      setStatusMsg(`Connected! Found ${res.inbox_count} email(s) in INBOX.`)
    } catch (err) {
      setError(err.message || 'Connection test failed')
    } finally {
      setTesting(false)
    }
  }

  const handleSync = async (e) => {
    e.preventDefault()
    setError('')
    setStatusMsg('')
    setSyncing(true)
    try {
      const res = await syncMailboxEmails(buildPayload())
      await onSynced(res, email.trim())
      setPassword('')
      onClose()
    } catch (err) {
      setError(err.message || 'Mailbox sync failed')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <ModalShell
      title="Connect & Sync Real Email"
      subtitle="Google OAuth 2.0 (PKCE) for Gmail, or App-Password IMAP fallback"
      icon={Mail}
      onClose={onClose}
    >
      <div className="space-y-3">
        {error && (
          <div className="rounded-lg border border-[#8D3A3C]/30 bg-[#F6E5E3] px-3 py-2 text-xs font-semibold text-[#8D3A3C]">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="flex items-center gap-1.5 rounded-lg border border-[#60765B]/30 bg-[#EAF0E7] px-3 py-2 text-xs font-semibold text-[#5D7258]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {[
            ['gmail_oauth', 'Gmail (OAuth 2.0)'],
            ['outlook', 'Outlook (IMAP)'],
            ['yahoo', 'Yahoo (IMAP)'],
            ['custom', 'Custom IMAP'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setProvider(id)
                setError('')
                setStatusMsg('')
              }}
              className={`rounded-[6px] border px-2.5 py-1.5 text-xs font-semibold ${
                provider === id
                  ? 'border-[#3B1319] bg-[#3B1319] text-white'
                  : 'border-[#EAE5DD] bg-[#FAF9F6] text-[#280B0F]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {provider === 'gmail_oauth' ? (
          <div className="space-y-3 rounded-[8px] border border-[#EAE5DD] bg-[#FAF9F6] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#3B1319]">
              <ShieldCheck className="h-4 w-4 text-[#60765B]" />
              <span>Least-privilege scope: gmail.readonly (no password required)</span>
            </div>
            {hasGmailOAuth ? (
              <div className="space-y-2.5">
                <p className="text-xs text-[#61564D]">
                  Gmail connected:{' '}
                  <strong className="text-[#280B0F]">
                    {connectedAccounts.find((a) => a.provider === 'gmail_oauth')?.email_address}
                  </strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleSyncGmailOAuth}
                    className="flex-1 rounded-[6px] bg-[#3B1319] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52262B] disabled:opacity-50"
                  >
                    {syncing ? 'Syncing Gmail...' : 'Fetch Latest 25 Gmail Messages'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      window.location.href = GOOGLE_OAUTH_CONNECT_URL
                    }}
                    className="rounded-[6px] border border-[#EAE5DD] bg-white px-3 py-2 text-xs font-semibold text-[#3B1319]"
                  >
                    Reconnect
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-[#61564D]">
                  {oauthConfigured
                    ? 'Authorize read-only Gmail access via Google OAuth 2.0 + PKCE. Tokens are encrypted at rest with AES-256-GCM.'
                    : 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env to enable Google OAuth 2.0.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!oauthConfigured) {
                      setError('Google OAuth is not configured yet in backend/.env.')
                      return
                    }
                    window.location.href = GOOGLE_OAUTH_CONNECT_URL
                  }}
                  className="w-full rounded-[6px] bg-[#3B1319] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52262B]"
                >
                  Authorize Gmail via Google OAuth 2.0
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSync} className="space-y-3">
            <div className="flex items-start gap-2 rounded-[6px] border border-[#B77A42]/35 bg-[#F8EBDD] px-3 py-2 text-[11px] text-[#965F2F]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Use a dedicated App Password—never your primary email password.</span>
            </div>

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-lg border border-[#EAE5DD] bg-[#FAF9F6] px-3 py-2 text-xs"
            />

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Dedicated App Password"
                className="w-full rounded-lg border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-9 pl-3 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#7B694E] hover:text-[#280B0F]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {provider === 'custom' && (
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={imapHost}
                  onChange={(e) => setImapHost(e.target.value)}
                  placeholder="imap.domain.com"
                  className="col-span-2 rounded-lg border border-[#EAE5DD] bg-[#FAF9F6] px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={imapPort}
                  onChange={(e) => setImapPort(e.target.value)}
                  className="rounded-lg border border-[#EAE5DD] bg-[#FAF9F6] px-3 py-2 text-xs"
                />
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-[#61564D]">
              <span>Latest emails to fetch:</span>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="rounded border border-[#EAE5DD] bg-white px-2 py-1 font-semibold text-[#280B0F]"
              >
                <option value={5}>5 emails</option>
                <option value={8}>8 emails</option>
                <option value={12}>12 emails</option>
                <option value={25}>25 emails</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || syncing}
                className="rounded-[6px] border border-[#EAE5DD] bg-[#F2EDE6] px-3 py-2 text-xs font-semibold text-[#3B1319]"
              >
                {testing ? 'Testing...' : 'Test Login'}
              </button>
              <button
                type="submit"
                disabled={syncing || testing}
                className="rounded-[6px] bg-[#3B1319] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52262B] disabled:opacity-50"
              >
                {syncing ? 'Syncing...' : 'Sync Real Inbox'}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  )
}
