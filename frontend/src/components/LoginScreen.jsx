import { useEffect, useState } from 'react'
import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, Sparkles, X, Zap } from 'lucide-react'
import { imapLogin, launchDemoInbox, supabaseLogin } from '../api'
import { getSupabaseRuntime } from '../supabaseClient'

export default function LoginScreen({ onLogin, initialError = '' }) {
  const [authTab, setAuthTab] = useState('supabase') // 'supabase' | 'mailbox'
  const [supabaseMode, setSupabaseMode] = useState('otp') // 'otp' | 'password'
  const [isSignUp, setIsSignUp] = useState(false)
  const [supabaseConfigured, setSupabaseConfigured] = useState(false)
  const [showSetupModal, setShowSetupModal] = useState(false)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [launchingDemo, setLaunchingDemo] = useState(false)
  const [info, setInfo] = useState('')
  const [error, setError] = useState(initialError)

  useEffect(() => {
    if (initialError) setError(initialError)
  }, [initialError])

  useEffect(() => {
    getSupabaseRuntime()
      .then((rt) => setSupabaseConfigured(rt.configured))
      .catch(() => setSupabaseConfigured(false))
  }, [])

  const completeSupabaseSession = async (session, fallbackMsg) => {
    const token = session?.access_token
    if (!token) {
      setInfo(fallbackMsg || 'Check your email to confirm your account, then sign in.')
      return
    }
    const user = await supabaseLogin(token)
    onLogin(user, `Signed in via Supabase (${user.email}).`)
  }

  const ensureSupabaseClient = async () => {
    const rt = await getSupabaseRuntime()
    setSupabaseConfigured(rt.configured)
    if (!rt.configured || !rt.client) {
      setShowSetupModal(true)
      return null
    }
    return rt.client
  }

  const handleSendOtp = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    const trimmed = email.trim()
    if (!trimmed) {
      setError('Please enter your email address.')
      return
    }
    setSubmitting(true)
    try {
      const client = await ensureSupabaseClient()
      if (!client) return
      const { error: otpErr } = await client.auth.signInWithOtp({
        email: trimmed,
        options: {
          emailRedirectTo: window.location.origin,
          shouldCreateUser: true,
        },
      })
      if (otpErr) throw otpErr
      setOtpSent(true)
      setInfo(`Verification code & sign-in link sent to ${trimmed}. Check your inbox!`)
    } catch (err) {
      setError(err.message || 'Could not send verification email.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (!email.trim() || !otpCode.trim()) {
      setError('Enter both your email and the 6-digit verification code.')
      return
    }
    setSubmitting(true)
    try {
      const client = await ensureSupabaseClient()
      if (!client) return
      const { data, error: verifyErr } = await client.auth.verifyOtp({
        email: email.trim(),
        token: otpCode.trim(),
        type: 'email',
      })
      if (verifyErr) throw verifyErr
      await completeSupabaseSession(data?.session)
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSupabasePasswordAuth = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    const trimmed = email.trim()
    if (!trimmed || !password) {
      setError('Please enter both your email address and password.')
      return
    }
    setSubmitting(true)
    try {
      const client = await ensureSupabaseClient()
      if (!client) return
      if (isSignUp) {
        const { data, error: signUpErr } = await client.auth.signUp({
          email: trimmed,
          password,
          options: { emailRedirectTo: window.location.origin },
        })
        if (signUpErr) throw signUpErr
        await completeSupabaseSession(
          data?.session,
          `Account created for ${trimmed}! Confirm your email link, then click Sign In.`
        )
      } else {
        const { data, error: signInErr } = await client.auth.signInWithPassword({
          email: trimmed,
          password,
        })
        if (signInErr) throw signInErr
        await completeSupabaseSession(data?.session)
      }
    } catch (err) {
      setError(err.message || 'Supabase sign-in failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSupabaseGoogle = async () => {
    setError('')
    setInfo('')
    setSubmitting(true)
    try {
      const client = await ensureSupabaseClient()
      if (!client) {
        setSubmitting(false)
        return
      }
      const { error: oauthErr } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      })
      if (oauthErr) throw oauthErr
    } catch (err) {
      setError(err.message || 'Could not start Google sign-in via Supabase.')
      setSubmitting(false)
    }
  }

  const handleDirectMailboxSignIn = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    const trimmed = email.trim()
    if (!trimmed || !password) {
      setError('Please enter both your email address and App Password.')
      return
    }

    setSubmitting(true)
    try {
      const user = await imapLogin({
        email: trimmed,
        password,
        limit: 25,
      })
      const syncedCount = user.initial_sync?.processed ?? 0
      const createdCount = user.initial_sync?.created_tickets ?? 0
      onLogin(
        user,
        `Signed in as ${user.email} & synced ${syncedCount} inbox email(s) (${createdCount} ticket(s) created).`
      )
    } catch (err) {
      setError(err.message || 'Invalid email or password.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLaunchDemoInbox = async () => {
    setError('')
    setInfo('')
    setLaunchingDemo(true)
    try {
      const user = await launchDemoInbox()
      const liveAddr = user.initial_sync?.live_address || user.email
      const createdCount = user.initial_sync?.created_tickets ?? 0
      const isOffline = Boolean(user.initial_sync?.offline_mode)
      onLogin(
        user,
        isOffline
          ? `Offline Demo Workspace ready — ${createdCount} triage tickets loaded.`
          : `Live Demo Inbox ready (${liveAddr}) — ${createdCount} triage tickets loaded.`
      )
    } catch (err) {
      setError(err.message || 'Could not launch the live demo inbox right now.')
    } finally {
      setLaunchingDemo(false)
    }
  }

  return (
    <div className="flex h-screen items-start justify-center overflow-y-auto bg-transparent px-4 py-4 text-[#280B0F] sm:items-center sm:py-8">
      <div className="glass-bar my-auto w-full max-w-md rounded-[12px] border border-[#EAE5DD]/75 p-5 shadow-lg sm:p-7">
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
            Supabase Auth
          </span>
        </div>

        {/* Auth Method Switcher */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-[8px] border border-[#EAE5DD] bg-[#FAF9F6] p-1">
          <button
            type="button"
            onClick={() => {
              setAuthTab('supabase')
              setError('')
              setInfo('')
            }}
            className={`rounded-[6px] py-1.5 text-xs font-semibold transition ${
              authTab === 'supabase'
                ? 'bg-[#3B1319] text-white shadow-xs'
                : 'text-[#61564D] hover:text-[#280B0F]'
            }`}
          >
            Email Account
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab('mailbox')
              setError('')
              setInfo('')
            }}
            className={`rounded-[6px] py-1.5 text-xs font-semibold transition ${
              authTab === 'mailbox'
                ? 'bg-[#3B1319] text-white shadow-xs'
                : 'text-[#61564D] hover:text-[#280B0F]'
            }`}
          >
            Direct Inbox Sync
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-[6px] border border-[#8D3A3C]/30 bg-[#F6E5E3] px-3 py-2 text-xs font-semibold text-[#8D3A3C]">
            {error}
          </div>
        )}
        {info && (
          <div className="mt-3 rounded-[6px] border border-[#60765B]/30 bg-[#EAF0E7] px-3 py-2 text-xs font-semibold text-[#5D7258]">
            {info}
          </div>
        )}

        {authTab === 'supabase' ? (
          <div className="mt-4 space-y-3">
            {supabaseConfigured && (
              <button
                type="button"
                disabled={submitting || launchingDemo}
                onClick={handleSupabaseGoogle}
                className="flex w-full items-center justify-center gap-2.5 rounded-[7px] border border-[#EAE5DD] bg-white px-4 py-2 text-xs font-semibold text-[#280B0F] shadow-xs transition hover:bg-[#FAF7F2] disabled:opacity-50"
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
            )}

            {/* Email OTP vs Password sub-toggle */}
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <div className="inline-flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSupabaseMode('otp')
                    setError('')
                    setInfo('')
                  }}
                  className={supabaseMode === 'otp' ? 'text-[#3B1319] underline' : 'text-[#766D62]'}
                >
                  6-Digit Email Code
                </button>
                <span className="text-[#EAE5DD]">|</span>
                <button
                  type="button"
                  onClick={() => {
                    setSupabaseMode('password')
                    setError('')
                    setInfo('')
                  }}
                  className={
                    supabaseMode === 'password' ? 'text-[#3B1319] underline' : 'text-[#766D62]'
                  }
                >
                  Email + Password
                </button>
              </div>
              {!supabaseConfigured && (
                <button
                  type="button"
                  onClick={() => setShowSetupModal(true)}
                  className="text-[#8D3A3C] underline"
                >
                  Setup guide
                </button>
              )}
            </div>

            {supabaseMode === 'otp' ? (
              <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#3B1319]">Gmail or Email</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {otpSent && (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B1319]">
                      6-Digit Email Code
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
                      <input
                        type="text"
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="Enter 6-digit code"
                        className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || launchingDemo}
                  className="w-full rounded-[6px] bg-[#3B1319] py-2.5 text-xs font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
                >
                  {submitting
                    ? 'Please wait...'
                    : otpSent
                      ? 'Verify Code & Sign In'
                      : 'Send Verification Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSupabasePasswordAuth} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#3B1319]">Email Address</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-[#3B1319]">Password</label>
                    <button
                      type="button"
                      onClick={() => setIsSignUp((prev) => !prev)}
                      className="text-[11px] font-semibold text-[#7B694E] hover:text-[#3B1319] hover:underline"
                    >
                      {isSignUp ? 'Already have an account? Sign In' : 'New user? Create account'}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSignUp ? 'Create a password (min 6 chars)' : 'Enter your password'}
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

                <button
                  type="submit"
                  disabled={submitting || launchingDemo}
                  className="w-full rounded-[6px] bg-[#3B1319] py-2.5 text-xs font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
                >
                  {submitting ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* Direct Mailbox App-Password Sync */
          <form onSubmit={handleDirectMailboxSignIn} className="mt-4 space-y-3">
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

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold text-[#3B1319]">App Password / Email Password</label>
                <a
                  href="https://myaccount.google.com/apppasswords"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold text-[#7B694E] hover:text-[#3B1319] hover:underline"
                >
                  Gmail App Password?
                </a>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password or App Password"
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

            <button
              type="submit"
              disabled={submitting || launchingDemo}
              className="w-full rounded-[6px] bg-[#3B1319] py-2.5 text-xs font-semibold text-white transition hover:bg-[#52262B] disabled:opacity-50"
            >
              {submitting ? 'Signing in & syncing...' : 'Verify & Sync Inbox'}
            </button>
          </form>
        )}

        {/* Divider */}
        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#EAE5DD]" />
          <span className="text-[11px] font-medium text-[#766D62]">or try instantly</span>
          <div className="h-px flex-1 bg-[#EAE5DD]" />
        </div>

        {/* 1-Click Mail.tm Live Demo Inbox */}
        <button
          type="button"
          disabled={submitting || launchingDemo}
          onClick={handleLaunchDemoInbox}
          className="flex w-full items-center justify-center gap-2 rounded-[7px] border border-[#C6B39A] bg-[#FAF7F2] px-4 py-2.5 text-xs font-semibold text-[#3B1319] transition hover:bg-[#F2EDE6] disabled:opacity-50"
        >
          <Zap className="h-4 w-4 text-[#8D3A3C]" />
          <span>{launchingDemo ? 'Creating Live Demo Inbox...' : 'Launch Live Demo Inbox'}</span>
        </button>
        <p className="mt-2 text-center text-[11px] text-[#766D62]">
          Instant live Mail.tm workspace — no personal email or setup needed.
        </p>
      </div>

      {/* Inline Setup Guide Modal when SUPABASE_URL / SUPABASE_ANON_KEY is empty */}
      {showSetupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-[12px] border border-[#EAE5DD] bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EAE5DD] pb-3">
              <h2 className="font-editorial text-base font-bold text-[#280B0F]">
                Supabase Auth Setup
              </h2>
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="rounded p-1 text-[#61564D] hover:bg-[#F2EDE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs text-[#61564D]">
              <p>
                Paste your free Supabase Project credentials into{' '}
                <code className="font-mono text-[#280B0F]">backend/.env</code>:
              </p>
              <ol className="list-inside list-decimal space-y-1.5">
                <li>Create a free project at supabase.com.</li>
                <li>
                  Open <strong>Project Settings → API</strong> and copy <strong>Project URL</strong> and{' '}
                  <strong>anon public key</strong>.
                </li>
                <li>
                  Set <code className="font-mono">SUPABASE_URL</code> and{' '}
                  <code className="font-mono">SUPABASE_ANON_KEY</code> in{' '}
                  <code className="font-mono">backend/.env</code> and save.
                </li>
                <li>
                  In Supabase <strong>Authentication → URL Configuration</strong>, set Site URL to{' '}
                  <code className="font-mono">http://localhost:5173</code>.
                </li>
              </ol>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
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
