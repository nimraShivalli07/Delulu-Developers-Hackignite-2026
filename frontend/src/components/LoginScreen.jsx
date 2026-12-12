import { useEffect, useState } from 'react'
import { CheckCircle2, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react'
import {
  GOOGLE_OAUTH_LOGIN_URL,
  demoLogin,
  fetchGoogleOAuthStatus,
  syncMailboxEmails,
  verifyEmailDomain,
} from '../api'

export default function LoginScreen({ onLogin, initialError = '' }) {
  const [oauthConfigured, setOauthConfigured] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [syncInbox, setSyncInbox] = useState(false)
  const [verifiedInfo, setVerifiedInfo] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(initialError)

  useEffect(() => {
    fetchGoogleOAuthStatus()
      .then((res) => setOauthConfigured(Boolean(res.configured)))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (initialError) setError(initialError)
  }, [initialError])

  const handleGoogleLogin = () => {
    if (!oauthConfigured) {
      setError(
        'To enable "Continue with Google", add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env and restart the backend.'
      )
      return
    }
    window.location.href = GOOGLE_OAUTH_LOGIN_URL
  }

  const handleManualEmailLogin = async (e) => {
    e.preventDefault()
    setError('')
    setVerifiedInfo(null)

    const trimmed = email.trim()
    if (!trimmed) {
      setError('Please enter your email address.')
      return
    }

    setSubmitting(true)
    try {
      // 1. Verify the email syntax & real DNS MX record on the backend
      const mx = await verifyEmailDomain(trimmed)
      setVerifiedInfo(mx)

      // 2. Sign in with HttpOnly session cookie
      const user = await demoLogin({
        email: mx.email,
        name: mx.email.split('@')[0] || 'User',
      })

      // 3. If user enabled real inbox sync, pull live emails via detected provider IMAP
      if (syncInbox) {
        if (!password) {
          setError('Enter your App Password to sync your real inbox.')
          setSubmitting(false)
          return
        }
        const provider = mx.provider === 'custom' ? 'gmail' : mx.provider
        const syncRes = await syncMailboxEmails({
          provider,
          email: mx.email,
          password,
          limit: 10,
        })
        onLogin(
          user,
          `Verified ${mx.email} (${mx.mx_host}) & synced ${syncRes.processed} real email(s)!`
        )
        return
      }

      onLogin(user, `Verified ${mx.email} (${mx.mx_host}) & connected workspace!`)
    } catch (err) {
      setError(err.message || 'Email verification failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex h-screen items-center justify-center overflow-y-auto bg-[#F8F6F1] px-4 py-8 text-[#280B0F]">
      <div className="w-full max-w-md rounded-[12px] border border-[#EAE5DD] bg-white p-7 shadow-sm">
        {/* Brand Header */}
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

        <p className="mt-3 text-xs text-[#61564D]">
          Sign in with Google or enter your email manually (verified via live DNS mail-server check).
        </p>

        {error && (
          <div className="mt-3 rounded-[6px] border border-[#8D3A3C]/30 bg-[#F6E5E3] px-3 py-2 text-xs font-semibold text-[#8D3A3C]">
            {error}
          </div>
        )}

        {verifiedInfo && !error && (
          <div className="mt-3 flex items-center gap-2 rounded-[6px] border border-[#60765B]/30 bg-[#EAF0E7] px-3 py-2 text-xs font-semibold text-[#5D7258]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Verified mail server: <code className="font-mono">{verifiedInfo.mx_host}</code>
            </span>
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
          <span className="text-[11px] font-medium text-[#766D62]">or enter email manually</span>
          <div className="h-px flex-1 bg-[#EAE5DD]" />
        </div>

        {/* Option 2: Manual Email Entry + Verification */}
        <form onSubmit={handleManualEmailLogin} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#3B1319]">Email Address</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setVerifiedInfo(null)
                }}
                placeholder="you@gmail.com"
                className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#3B1319]">
              {syncInbox ? 'App Password (to sync real inbox)' : 'Password'}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={syncInbox ? 'Dedicated App Password' : 'Enter password'}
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

          <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[#61564D]">
            <input
              type="checkbox"
              checked={syncInbox}
              onChange={(e) => setSyncInbox(e.target.checked)}
              className="rounded border-[#C6B39A] accent-[#3B1319]"
            />
            <span>Also sync my real inbox on sign-in (requires App Password)</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-[6px] bg-[#3B1319] py-2.5 text-xs font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
          >
            {submitting ? 'Verifying & Connecting...' : 'Verify & Continue with Email'}
          </button>
        </form>
      </div>
    </div>
  )
}
