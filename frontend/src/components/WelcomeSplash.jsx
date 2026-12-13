import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'

/**
 * Translucent 5-second welcome overlay ("Welcome to Correspond IQ") that dissolves
 * with an upward mist/vapourisation effect + particle burst after 5 seconds.
 */
export default function WelcomeSplash({ onComplete }) {
  const [phase, setPhase] = useState('visible') // 'visible' | 'vapourising' | 'done'
  const canvasRef = useRef(null)
  const cardRef = useRef(null)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    const startVapourTimer = window.setTimeout(() => {
      setPhase('vapourising')
    }, 5000)

    const endTimer = window.setTimeout(() => {
      setPhase('done')
      if (onCompleteRef.current) onCompleteRef.current()
    }, 6050)

    return () => {
      window.clearTimeout(startVapourTimer)
      window.clearTimeout(endTimer)
    }
  }, [])

  // Particle mist burst synchronized with the vapourisation exit at 5s
  useEffect(() => {
    if (phase !== 'vapourising') return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const w = window.innerWidth
    const h = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.floor(w * dpr)
    canvas.height = Math.floor(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const rect = cardRef.current?.getBoundingClientRect()
    const cx = rect ? rect.left + rect.width / 2 : w / 2
    const cy = rect ? rect.top + rect.height / 2 : h / 2
    const spreadW = rect ? rect.width * 0.92 : 340
    const spreadH = rect ? rect.height * 0.75 : 160

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
    const palette = isDark
      ? ['rgba(248, 241, 233,', 'rgba(198, 179, 154,', 'rgba(141, 58, 60,', 'rgba(123, 105, 78,']
      : ['rgba(255, 255, 255,', 'rgba(198, 179, 154,', 'rgba(141, 58, 60,', 'rgba(59, 19, 25,']

    const particles = Array.from({ length: 110 }, (_, idx) => {
      const px = cx + (Math.random() - 0.5) * spreadW
      const py = cy + (Math.random() - 0.5) * spreadH
      return {
        x: px,
        y: py,
        vx: (px - cx) * 0.012 + (Math.random() - 0.5) * 1.8,
        vy: -1.1 - Math.random() * 2.4,
        r: 2.5 + Math.random() * 9.5,
        alpha: 0.45 + Math.random() * 0.45,
        wobble: Math.random() * Math.PI * 2,
        color: palette[idx % palette.length],
      }
    })

    let rafId = 0
    let prev = performance.now()

    const tick = (now) => {
      const stepScale = Math.min(2.2, ((now - prev) / 1000) * 60)
      prev = now
      ctx.clearRect(0, 0, w, h)

      let alive = 0
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        if (p.alpha <= 0.01) continue
        alive++
        p.wobble += 0.08 * stepScale
        p.x += (p.vx + Math.sin(p.wobble) * 0.7) * stepScale
        p.y += p.vy * stepScale
        p.vy *= Math.pow(0.985, stepScale)
        p.r += 0.14 * stepScale
        p.alpha *= Math.pow(0.952, stepScale)

        ctx.fillStyle = `${p.color} ${p.alpha.toFixed(3)})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()
      }

      if (alive > 0) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [phase])

  if (phase === 'done') return null

  return (
    <div
      data-testid="welcome-splash"
      className={`fixed inset-0 z-50 flex items-center justify-center px-6 transition-all ${
        phase === 'vapourising' ? 'welcome-backdrop-vapourise pointer-events-none' : 'welcome-backdrop-active'
      }`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
      />

      <div
        ref={cardRef}
        className={`welcome-card-surface relative z-10 flex max-w-lg flex-col items-center rounded-[18px] border border-[#C6B39A]/50 px-10 py-9 text-center shadow-2xl ${
          phase === 'vapourising' ? 'welcome-card-vapourise' : 'welcome-card-enter'
        }`}
      >
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[14px] bg-[#3B1319]/90 text-[#F8F6F1] shadow-md">
          <Sparkles className="h-7 w-7" />
        </div>

        <p className="text-xs font-bold uppercase tracking-[3.2px] text-[#7B694E]">
          Welcome to
        </p>
        <h1 className="font-editorial mt-1.5 text-4xl font-bold tracking-tight text-[#280B0F] sm:text-5xl">
          Correspond IQ
        </h1>
        <p className="mt-2.5 max-w-sm text-xs font-medium text-[#61564D] sm:text-sm">
          Smart Email Triage, Priority Timers &amp; Live Action Workspace
        </p>

        {/* 5-second visual progress indicator */}
        <div className="mt-6 h-1 w-48 overflow-hidden rounded-full bg-[#C6B39A]/35">
          <div className="welcome-progress-bar h-full rounded-full bg-gradient-to-r from-[#7B694E] via-[#8D3A3C] to-[#3B1319]" />
        </div>
      </div>
    </div>
  )
}
