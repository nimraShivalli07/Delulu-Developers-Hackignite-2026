import { useEffect, useState } from 'react'
import { Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { imapLogin, launchDemoInbox } from '../api'

export default function LoginScreen({ onLogin, initialError = '' }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [launchingDemo, setLaunchingDemo] = useState(false)
  const [error, setError] = useState(initialError)

  useEffect(() => {
    if (initialError) setError(initialError)
  }, [initialError])

  const handleSignIn = async (e) => {
    e.preventDefault()
    setError('')
    const trimmed = email.trim()
    if (!trimmed || !password) {
      setError('Please enter both your email address and password.')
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
    setLaunchingDemo(true)
    try {
      const user = await launchDemoInbox()
      const liveAddr = user.initial_sync?.live_address || user.email
      const createdCount = user.initial_sync?.created_tickets ?? 0
      onLogin(
        user,
        `Live Demo Inbox ready (${liveAddr}) — ${createdCount} triage tickets loaded.`
      )
    } catch (err) {
      setError(err.message || 'Could not launch the live demo inbox right now.')
    } finally {
      setLaunchingDemo(false)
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
            Secure Sign-In
          </span>
        </div>

        <p className="mt-3 text-xs text-[#61564D]">
          Sign in with your email account or launch an instant live demo workspace.
        </p>

        {error && (
          <div className="mt-3 rounded-[6px] border border-[#8D3A3C]/30 bg-[#F6E5E3] px-3 py-2 text-xs font-semibold text-[#8D3A3C]">
            {error}
          </div>
        )}

        {/* Primary Sign-In: Email + App Password */}
        <form onSubmit={handleSignIn} className="mt-5 space-y-3">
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
            {submitting ? 'Signing in & syncing...' : 'Sign In'}
          </button>
        </form>

        {/* Divider */}
        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#EAE5DD]" />
          <span className="text-[11px] font-medium text-[#766D62]">or try without a personal email</span>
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
          Provisions a live Mail.tm inbox so you can test email triage immediately.
        </p>
      </div>
    </div>
  )
}
