import { useState } from 'react'
import { Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react'

export default function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState('admin@correspond.io')
  const [password, setPassword] = useState('demo1234')
  const [error, setError] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!email.trim() || !password.trim()) {
      setError('Please enter both email and password.')
      return
    }
    onLogin({
      email: email.trim(),
      name: email.split('@')[0] || 'Support Lead',
      loggedInAt: new Date().toISOString(),
    })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8F6F1] px-4 py-10 text-[#280B0F]">
      <div className="w-full max-w-md rounded-[12px] border border-[#EAE5DD] bg-white p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#3B1319] text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-editorial text-2xl font-bold text-[#280B0F]">Correspond</h1>
            <p className="text-[11px] font-bold uppercase tracking-[1.2px] text-[#7B694E]">
              Smart Email Triage &amp; Action Board
            </p>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[#61564D]">
          Sign in to access your triage queues, SQLite ticket database (`triage.db`), live SLA timers, and AI reply workspace.
        </p>

        {error && (
          <div className="mt-3 rounded-[6px] border border-[#8D3A3C]/30 bg-[#F6E5E3] px-3 py-2 text-xs font-semibold text-[#8D3A3C]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#3B1319]">Work Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#3B1319]">Password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B694E]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-[6px] border border-[#EAE5DD] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs text-[#280B0F] focus:border-[#3B1319] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-[6px] bg-[#3B1319] py-2.5 text-xs font-semibold text-white transition hover:bg-[#52262B]"
          >
            Sign In to Action Board
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between rounded-[8px] border border-[#EAE5DD] bg-[#F2EDE6] px-3 py-2 text-[11px] text-[#61564D]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#3B1319]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#60765B]" />
            Demo Credentials Pre-filled
          </span>
          <span className="font-mono">admin@correspond.io</span>
        </div>
      </div>
    </div>
  )
}
