import { useState } from 'react'
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { syncMailboxEmails, testMailboxConnection } from '../api'

const PROVIDERS = [
  { id: 'gmail', label: 'Gmail / Google', host: 'imap.gmail.com', hint: 'Uses Gmail IMAP (16-char Google App Password)' },
  { id: 'outlook', label: 'Outlook / Microsoft', host: 'outlook.office365.com', hint: 'Uses Microsoft 365 / Outlook IMAP' },
  { id: 'yahoo', label: 'Yahoo Mail', host: 'imap.mail.yahoo.com', hint: 'Uses Yahoo Mail IMAP (App Password)' },
  { id: 'custom', label: 'Custom IMAP', host: '', hint: 'Connect any custom domain mail server' },
  { id: 'demo', label: 'Demo Workspace', host: 'local', hint: 'Instant offline demo without real email login' },
]

export default function LoginScreen({ onLogin }) {
  const [provider, setProvider] = useState('gmail')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [imapHost, setImapHost] = useState('')
  const [imapPort, setImapPort] = useState(993)
  const [limit, setLimit] = useState(8)
  const [testing, setTesting] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [error, setError] = useState('')

  const activeProvider = PROVIDERS.find((p) => p.id === provider) || PROVIDERS[0]

  const selectProvider = (id) => {
    setProvider(id)
    setError('')
    setStatusMsg('')
    if (id === 'demo') {
      setEmail('admin@correspond.io')
      setPassword('demo1234')
    } else if (email === 'admin@correspond.io') {
      setEmail('')
      setPassword('')
    }
  }

  const buildPayload = () => ({
    provider,
    email: email.trim(),
    password,
    imap_host: provider === 'custom' ? imapHost.trim() : activeProvider.host,
    imap_port: Number(imapPort) || 993,
    limit: Number(limit) || 8,
  })

  const handleTest = async () => {
    setError('')
    setStatusMsg('')
    if (!email.trim() || !password) {
      setError('Enter your email and password/app password first.')
      return
    }
    setTesting(true)
    try {
      const res = await testMailboxConnection(buildPayload())
      setStatusMsg(`Connected to ${res.email}! Found ${res.inbox_count} message(s) in INBOX.`)
    } catch (err) {
      setError(err.message || 'Connection test failed')
    } finally {
      setTesting(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setStatusMsg('')

    if (provider === 'demo') {
      if (!email.trim() || !password.trim()) {
        setError('Please enter demo email and password.')
        return
      }
      onLogin(
        {
          email: email.trim(),
          name: email.split('@')[0] || 'Support Lead',
          provider: 'demo',
          loggedInAt: new Date().toISOString(),
        },
        null
      )
      return
    }

    setSubmitting(true)
    try {
      const syncRes = await syncMailboxEmails(buildPayload())
      onLogin(
        {
          email: email.trim(),
          name: email.split('@')[0] || 'Mailbox User',
          provider,
          loggedInAt: new Date().toISOString(),
        },
        `Connected ${email.trim()} & synced ${syncRes.processed} real email(s): ${syncRes.created_tickets} ticket(s) created.`
      )
    } catch (err) {
      setError(err.message || 'Unable to sign in to email server')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8F6F1] px-4 py-8 text-[#280B0F]">
      <div className="w-full max-w-xl rounded-[12px] border border-[#EAE5DD] bg-white p-7 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#3B1319] text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-editorial text-2xl font-bold text-[#280B0F]">Correspond</h1>
              <p className="text-[11px] font-bold uppercase tracking-[1.2px] text-[#7B694E]">
                Email Account Login Portal
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#60765B]/30 bg-[#EAF0E7] px-2.5 py-1 text-[11px] font-semibold text-[#5D7258]">
            <ShieldCheck className="h-3.5 w-3.5" />
            SSL IMAP
          </span>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#61564D]">
          Sign in with your real <strong>Gmail / Google</strong>, <strong>Outlook</strong>, <strong>Yahoo</strong>, or <strong>Custom IMAP</strong> account to fetch and triage your live emails into <code className="font-mono">triage.db</code>, or choose <strong>Demo Workspace</strong>.
        </p>

        {/* Account Provider Selector */}
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#7B694E]">
            Choose Account Type
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PROVIDERS.map((p) => {
              const active = provider === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectProvider(p.id)}
                  className={`rounded-[7px] border px-3 py-2 text-left text-xs font-semibold transition ${
                    active
                      ? 'border-[#3B1319] bg-[#3B1319] text-white'
                      : 'border-[#EAE5DD] bg-[#FAF9F6] text-[#280B0F] hover:bg-[#F2EDE6]'
                  }`}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-[11px] text-[#61564D]">{activeProvider.hint}</p>
        </div>

        {error && (
          <div className="mt-3 rounded-[6px] border border-[#8D3A3C]/30 bg-[#F6E5E3] px-3 py-2 text-xs font-semibold text-[#8D3A3C]">
            {error}
          </div>
        )}

        {statusMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-[6px] border border-[#60765B]/30 bg-[#EAF0E7] px-3 py-2 text-xs font-semibold text-[#5D7258]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#3B1319]">Email Address</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={provider === 'gmail' ? 'you@gmail.com' : 'you@company.com'}
                className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#3B1319]">
              {provider === 'gmail' || provider === 'yahoo'
                ? 'App Password (16-char)'
                : 'Email Password / App Password'}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={provider === 'gmail' ? 'xxxx xxxx xxxx xxxx' : 'Enter password'}
                className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-9 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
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
            {(provider === 'gmail' || provider === 'google') && (
              <p className="mt-1 text-[11px] text-[#61564D]">
                <KeyRound className="mr-1 inline h-3 w-3 text-[#7B694E]" />
                For Gmail, create an App Password at{' '}
                <a
                  href="https://myaccount.google.com/apppasswords"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#3B1319] underline"
                >
                  myaccount.google.com/apppasswords
                </a>{' '}
                (your password is never saved to disk).
              </p>
            )}
          </div>

          {provider === 'custom' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-[#3B1319]">IMAP Host</label>
                <div className="relative">
                  <Server className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
                  <input
                    type="text"
                    required
                    value={imapHost}
                    onChange={(e) => setImapHost(e.target.value)}
                    placeholder="imap.yourdomain.com"
                    className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#3B1319]">SSL Port</label>
                <input
                  type="number"
                  value={imapPort}
                  onChange={(e) => setImapPort(e.target.value)}
                  className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-3 py-2 text-xs text-[#280B0F] focus:border-[#3B1319] focus:outline-none"
                />
              </div>
            </div>
          )}

          {provider !== 'demo' && (
            <div className="flex items-center justify-between rounded-[7px] border border-[#EAE5DD] bg-[#FAF9F6] px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[#3B1319]">
                <Globe className="h-3.5 w-3.5 text-[#7B694E]" />
                Latest INBOX emails to import &amp; triage:
              </span>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="rounded border border-[#EAE5DD] bg-white px-2 py-1 text-xs font-bold text-[#280B0F]"
              >
                <option value={5}>5 emails</option>
                <option value={8}>8 emails</option>
                <option value={12}>12 emails</option>
                <option value={20}>20 emails</option>
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {provider !== 'demo' && (
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || submitting}
                className="rounded-[6px] border border-[#EAE5DD] bg-[#F2EDE6] px-3.5 py-2.5 text-xs font-semibold text-[#3B1319] transition hover:bg-[#EDE7DE] disabled:opacity-50"
              >
                {testing ? 'Testing...' : 'Test Connection'}
              </button>
            )}

            <button
              type="submit"
              disabled={submitting || testing}
              className="flex-1 rounded-[6px] bg-[#3B1319] py-2.5 text-xs font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
            >
              {submitting
                ? 'Connecting & Fetching Emails...'
                : provider === 'demo'
                  ? 'Sign In to Demo Workspace'
                  : 'Sign In & Sync Real Inbox'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
