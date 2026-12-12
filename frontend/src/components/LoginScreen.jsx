import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  Server,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import {
  GOOGLE_OAUTH_LOGIN_URL,
  demoLogin,
  fetchGoogleOAuthStatus,
  syncMailboxEmails,
  testMailboxConnection,
} from '../api'

const MODES = [
  { id: 'quick', label: 'Quick Email Sign-In', hint: 'Enter any email address to enter & test immediately (no 2FA needed)' },
  { id: 'google', label: 'Google OAuth 2.0', hint: 'Official "Continue with Google" flow (requires GOOGLE_CLIENT_ID in .env)' },
  { id: 'gmail', label: 'Gmail (App Password)', hint: 'Direct SSL IMAP sync using a 16-char Google App Password' },
  { id: 'outlook', label: 'Outlook / 365 (IMAP)', hint: 'Encrypted App-Password fallback for Outlook / Microsoft 365' },
  { id: 'yahoo', label: 'Yahoo Mail (IMAP)', hint: 'Encrypted App-Password fallback for Yahoo Mail' },
  { id: 'custom', label: 'Custom IMAP', hint: 'Connect any custom domain IMAP server over SSL' },
]

export default function LoginScreen({ onLogin, initialError = '' }) {
  const [mode, setMode] = useState('quick')
  const [oauthStatus, setOauthStatus] = useState({ configured: false, redirect_uri: '' })
  const [email, setEmail] = useState('admin@correspond.io')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [imapHost, setImapHost] = useState('')
  const [imapPort, setImapPort] = useState(993)
  const [limit, setLimit] = useState(8)
  const [testing, setTesting] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [error, setError] = useState(initialError)

  useEffect(() => {
    fetchGoogleOAuthStatus()
      .then((res) => setOauthStatus(res))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (initialError) setError(initialError)
  }, [initialError])

  const activeMode = MODES.find((m) => m.id === mode) || MODES[0]
  const isImapMode = mode === 'gmail' || mode === 'outlook' || mode === 'yahoo' || mode === 'custom'

  const selectMode = (id) => {
    setMode(id)
    setError('')
    setStatusMsg('')
    if (id === 'quick') {
      setEmail('admin@correspond.io')
      setPassword('')
    } else if (email === 'admin@correspond.io') {
      setEmail('')
      setPassword('')
    }
  }

  const handleOneClickDemo = async () => {
    setError('')
    setSubmitting(true)
    try {
      const user = await demoLogin({ email: 'admin@correspond.io', name: 'Support Lead' })
      onLogin(user, 'Signed in with HttpOnly session cookie.')
    } catch (err) {
      setError(err.message || 'Demo login failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleOAuth = () => {
    if (!oauthStatus.configured) {
      setError(
        'Google OAuth is not configured yet in backend/.env (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).'
      )
      return
    }
    window.location.href = GOOGLE_OAUTH_LOGIN_URL
  }

  const buildImapPayload = () => ({
    provider: mode,
    email: email.trim(),
    password,
    imap_host: mode === 'custom' ? imapHost.trim() : undefined,
    imap_port: Number(imapPort) || 993,
    limit: Number(limit) || 8,
  })

  const handleTestImap = async () => {
    setError('')
    setStatusMsg('')
    if (!email.trim() || !password) {
      setError('Enter your email and dedicated App Password first.')
      return
    }
    setTesting(true)
    try {
      // Ensure an authenticated HttpOnly session exists before testing IMAP
      await demoLogin({ email: email.trim(), name: email.split('@')[0] })
      const res = await testMailboxConnection(buildImapPayload())
      setStatusMsg(`Connected to ${res.email}! Found ${res.inbox_count} message(s) in INBOX.`)
    } catch (err) {
      setError(err.message || 'IMAP connection test failed')
    } finally {
      setTesting(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setStatusMsg('')

    if (mode === 'google') {
      handleGoogleOAuth()
      return
    }

    if (mode === 'quick') {
      if (!email.trim()) {
        setError('Please enter your email address.')
        return
      }
      setSubmitting(true)
      try {
        const user = await demoLogin({
          email: email.trim(),
          name: email.split('@')[0] || 'Support Lead',
        })
        onLogin(user, `Signed in as ${user.email} (HttpOnly session).`)
      } catch (err) {
        setError(err.message || 'Sign-in failed')
      } finally {
        setSubmitting(false)
      }
      return
    }

    setSubmitting(true)
    try {
      const user = await demoLogin({ email: email.trim(), name: email.split('@')[0] })
      const syncRes = await syncMailboxEmails(buildImapPayload())
      onLogin(
        user,
        `Synced ${syncRes.processed} IMAP email(s) for ${email.trim()}: ${syncRes.created_tickets} created.`
      )
    } catch (err) {
      setError(err.message || 'Unable to connect IMAP mailbox')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex h-screen items-center justify-center overflow-y-auto bg-[#F8F6F1] px-4 py-8 text-[#280B0F]">
      <div className="w-full max-w-xl rounded-[12px] border border-[#EAE5DD] bg-white p-7 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#3B1319] text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-editorial text-2xl font-bold text-[#280B0F]">Correspond</h1>
              <p className="text-[11px] font-bold uppercase tracking-[1.2px] text-[#7B694E]">
                Secure Email Triage Portal
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#60765B]/30 bg-[#EAF0E7] px-2.5 py-1 text-[11px] font-semibold text-[#5D7258]">
            <ShieldCheck className="h-3.5 w-3.5" />
            OAuth 2.0 PKCE + HttpOnly
          </span>
        </div>

        {/* Official Google Sign-In + 1-Click Demo Banner */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleGoogleOAuth}
            className="flex items-center justify-center gap-2.5 rounded-[7px] border border-[#EAE5DD] bg-white px-4 py-2.5 text-xs font-semibold text-[#280B0F] shadow-xs transition hover:bg-[#FAF7F2]"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={handleOneClickDemo}
            className="flex items-center justify-center gap-2 rounded-[7px] bg-[#3B1319] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
          >
            <Zap className="h-4 w-4 text-[#C6B39A]" />
            <span>1-Click Demo Workspace</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {!oauthStatus.configured && (
          <div className="mt-3 rounded-[8px] border border-[#EAE5DD] bg-[#FAF9F6] p-3 text-[11px] text-[#61564D]">
            <p className="font-bold text-[#3B1319]">
              To activate live Google Sign-In (1-click Google account picker, no App Password):
            </p>
            <ol className="mt-1 list-inside list-decimal space-y-0.5">
              <li>
                Create an OAuth Client ID in Google Cloud Console with redirect URI{' '}
                <code className="font-mono text-[#280B0F]">http://localhost:8000/api/auth/google/callback</code>
              </li>
              <li>
                Add <code className="font-mono text-[#280B0F]">GOOGLE_CLIENT_ID</code> &amp;{' '}
                <code className="font-mono text-[#280B0F]">GOOGLE_CLIENT_SECRET</code> to{' '}
                <code className="font-mono text-[#280B0F]">backend/.env</code> and restart backend.
              </li>
            </ol>
          </div>
        )}

        {/* Mode Selector */}
        <div className="mt-4 border-t border-[#EAE5DD] pt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#7B694E]">
            Connection Options
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {MODES.map((m) => {
              const active = mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMode(m.id)}
                  className={`rounded-[7px] border px-2.5 py-2 text-left text-xs font-semibold transition ${
                    active
                      ? 'border-[#3B1319] bg-[#3B1319] text-white'
                      : 'border-[#EAE5DD] bg-[#FAF9F6] text-[#280B0F] hover:bg-[#F2EDE6]'
                  }`}
                >
                  {m.label}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-[11px] text-[#61564D]">{activeMode.hint}</p>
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

        {mode !== 'google' && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {isImapMode && (
              <div className="flex items-start gap-2 rounded-[7px] border border-[#B77A42]/35 bg-[#F8EBDD] px-3 py-2 text-[11px] text-[#965F2F]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>Security Notice:</strong> Use a dedicated <strong>App Password</strong>—never enter your primary account password. Credentials are used in-memory over SSL and never saved in <code className="font-mono">localStorage</code>.
                </span>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-[#3B1319]">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {isImapMode && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#3B1319]">
                    Dedicated App Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Dedicated App Password"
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
                </div>

                {mode === 'custom' && (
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

                <div className="flex items-center justify-between rounded-[7px] border border-[#EAE5DD] bg-[#FAF9F6] px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#3B1319]">
                    <Globe className="h-3.5 w-3.5 text-[#7B694E]" />
                    Latest INBOX emails to sync:
                  </span>
                  <select
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                    className="rounded border border-[#EAE5DD] bg-white px-2 py-1 text-xs font-bold text-[#280B0F]"
                  >
                    <option value={5}>5 emails</option>
                    <option value={8}>8 emails</option>
                    <option value={12}>12 emails</option>
                    <option value={25}>25 emails</option>
                  </select>
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {isImapMode && (
                <button
                  type="button"
                  onClick={handleTestImap}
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
                  ? 'Connecting...'
                  : isImapMode
                    ? 'Connect & Sync IMAP'
                    : 'Enter Workspace'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
