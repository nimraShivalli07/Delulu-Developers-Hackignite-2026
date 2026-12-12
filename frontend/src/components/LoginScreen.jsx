import { useEffect, useState } from 'react'
import { Eye, EyeOff, KeyRound, Lock, Mail, Server, ShieldCheck, Sparkles, X } from 'lucide-react'
import {
  GOOGLE_OAUTH_LOGIN_URL,
  fetchGoogleOAuthStatus,
  imapLogin,
} from '../api'

export default function LoginScreen({ onLogin, initialError = '' }) {
  const [oauthStatus, setOauthStatus] = useState({
    configured: false,
    redirect_uri: 'http://localhost:8000/api/auth/google/callback',
  })
  const [showOauthGuide, setShowOauthGuide] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showCustomImap, setShowCustomImap] = useState(false)
  const [imapHost, setImapHost] = useState('')
  const [imapPort, setImapPort] = useState(993)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(initialError)

  useEffect(() => {
    fetchGoogleOAuthStatus()
      .then((res) => setOauthStatus(res))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (initialError) setError(initialError)
  }, [initialError])

  const handleGoogleLogin = () => {
    if (!oauthStatus.configured) {
      setShowOauthGuide(true)
      return
    }
    window.location.href = GOOGLE_OAUTH_LOGIN_URL
  }

  const handleImapSignIn = async (e) => {
    e.preventDefault()
    setError('')
    const trimmed = email.trim()
    if (!trimmed || !password) {
      setError('Please enter both your email address and password/App Password.')
      return
    }

    setSubmitting(true)
    try {
      const user = await imapLogin({
        email: trimmed,
        password,
        imap_host: showCustomImap && imapHost.trim() ? imapHost.trim() : undefined,
        imap_port: Number(imapPort) || 993,
        limit: 25,
      })
      const syncedCount = user.initial_sync?.processed ?? 0
      const createdCount = user.initial_sync?.created_tickets ?? 0
      onLogin(
        user,
        `Verified ${user.email} & synced ${syncedCount} inbox email(s) (${createdCount} ticket(s) created).`
      )
    } catch (err) {
      setError(
        err.message ||
          'Invalid email or password. If using Gmail, generate a 16-character Google App Password instead of your normal password.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex h-screen items-center justify-center overflow-y-auto bg-[#F8F6F1] px-4 py-8 text-[#280B0F]">
      <div className="w-full max-w-md rounded-[12px] border border-[#EAE5DD] bg-white p-7 shadow-sm">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#3B1319] text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-editorial text-2xl font-bold text-[#280B0F]">Correspond IQ</h1>
              <p className="text-[11px] font-bold uppercase tracking-[1.2px] text-[#7B694E]">
                Smart Email Triage &amp; Action Board
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#60765B]/30 bg-[#EAF0E7] px-2.5 py-0.5 text-[10px] font-bold text-[#5D7258]">
            <ShieldCheck className="h-3 w-3" />
            TLS Verified
          </span>
        </div>

        <p className="mt-3 text-xs text-[#61564D]">
          Sign in with Google or verify your real Email + App Password over encrypted IMAP (port 993) to sync your live inbox.
        </p>

        {error && (
          <div className="mt-3 rounded-[6px] border border-[#8D3A3C]/30 bg-[#F6E5E3] px-3 py-2 text-xs font-semibold text-[#8D3A3C]">
            {error}
          </div>
        )}

        {/* Option 1: Continue with Google */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-[7px] border border-[#EAE5DD] bg-white px-4 py-2.5 text-xs font-semibold text-[#280B0F] shadow-xs transition hover:bg-[#FAF7F2]"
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

        {/* Divider */}
        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#EAE5DD]" />
          <span className="text-[11px] font-medium text-[#766D62]">or sign in with Email + App Password</span>
          <div className="h-px flex-1 bg-[#EAE5DD]" />
        </div>

        {/* Option 2: Real Verified IMAP Login */}
        <form onSubmit={handleImapSignIn} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#3B1319]">Email Address</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com or you@outlook.com"
                className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#3B1319]">
              App Password / Email Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="16-char App Password (Gmail / Outlook / Yahoo)"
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
            <p className="mt-1 text-[11px] text-[#61564D]">
              <KeyRound className="mr-1 inline h-3 w-3 text-[#7B694E]" />
              Gmail requires a 16-char{' '}
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#3B1319] underline"
              >
                Google App Password
              </a>
              .
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCustomImap((prev) => !prev)}
            className="text-[11px] font-semibold text-[#7B694E] hover:text-[#3B1319] hover:underline"
          >
            {showCustomImap ? 'Hide custom IMAP server' : 'Using a custom domain email? Set IMAP host'}
          </button>

          {showCustomImap && (
            <div className="grid grid-cols-3 gap-2">
              <div className="relative col-span-2">
                <Server className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#7B694E]" />
                <input
                  type="text"
                  value={imapHost}
                  onChange={(e) => setImapHost(e.target.value)}
                  placeholder="imap.yourdomain.com"
                  className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-1.5 pr-2.5 pl-8 text-xs"
                />
              </div>
              <input
                type="number"
                value={imapPort}
                onChange={(e) => setImapPort(e.target.value)}
                className="rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] px-2.5 py-1.5 text-xs"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-[6px] bg-[#3B1319] py-2.5 text-xs font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
          >
            {submitting ? 'Verifying Credentials & Syncing Inbox...' : 'Verify & Sign In'}
          </button>
        </form>
      </div>

      {/* Inline Setup Guide Modal when GOOGLE_CLIENT_ID is placeholder */}
      {showOauthGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-[12px] border border-[#EAE5DD] bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EAE5DD] pb-3">
              <h2 className="font-editorial text-base font-bold text-[#280B0F]">
                Google OAuth Setup Guide
              </h2>
              <button
                type="button"
                onClick={() => setShowOauthGuide(false)}
                className="rounded p-1 text-[#61564D] hover:bg-[#F2EDE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5 text-xs text-[#61564D]">
              <p>
                Add your Google Cloud OAuth credentials in <code className="font-mono text-[#280B0F]">backend/.env</code> to activate 1-click Google Sign-In:
              </p>
              <ol className="list-inside list-decimal space-y-1.5">
                <li>
                  Open Google Cloud Console → <strong>APIs &amp; Services → Credentials</strong> → Create <strong>OAuth client ID (Web application)</strong>.
                </li>
                <li>
                  Add Authorized Redirect URI:{' '}
                  <code className="block mt-1 rounded bg-[#FAF9F6] px-2 py-1 font-mono text-[11px] text-[#3B1319]">
                    {oauthStatus.redirect_uri}
                  </code>
                </li>
                <li>
                  Set <code className="font-mono">GOOGLE_CLIENT_ID</code> and <code className="font-mono">GOOGLE_CLIENT_SECRET</code> in <code className="font-mono">backend/.env</code> and restart FastAPI.
                </li>
              </ol>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowOauthGuide(false)}
                className="rounded-[6px] bg-[#3B1319] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
