import { useEffect, useRef } from 'react'

/**
 * 60 FPS interactive liquid wallpaper themed to Correspond IQ's editorial palette
 * (Camel Coat, Boho, Rubine, Tamarind, Italian Roast).
 * Ambient fluid drifts slowly at rest and visibly swirls/ripples when disturbed by the cursor.
 */
export default function LiquidBackground() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    let rafId = 0

    let isDark = document.documentElement.getAttribute('data-theme') === 'dark'
    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.getAttribute('data-theme') === 'dark'
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })

    // Spring-grid lattice for viscous surface wave distortion
    const COLS = 22
    const ROWS = 14
    const nodeCount = COLS * ROWS
    const dispX = new Float32Array(nodeCount)
    const dispY = new Float32Array(nodeCount)
    const velX = new Float32Array(nodeCount)
    const velY = new Float32Array(nodeCount)

    // Drifting liquid pools using the app palette
    const pools = [
      { bx: 0.16, by: 0.22, r: 0.36, phase: 0.2, sx: 0.21, sy: 0.16, light: 'rgba(198, 179, 154, 0.56)', dark: 'rgba(198, 179, 154, 0.24)', px: 0, py: 0, vx: 0, vy: 0 },
      { bx: 0.82, by: 0.18, r: 0.34, phase: 1.7, sx: 0.17, sy: 0.23, light: 'rgba(141, 58, 60, 0.34)', dark: 'rgba(141, 58, 60, 0.38)', px: 0, py: 0, vx: 0, vy: 0 },
      { bx: 0.52, by: 0.48, r: 0.38, phase: 3.1, sx: 0.19, sy: 0.15, light: 'rgba(123, 105, 78, 0.34)', dark: 'rgba(123, 105, 78, 0.26)', px: 0, py: 0, vx: 0, vy: 0 },
      { bx: 0.24, by: 0.80, r: 0.35, phase: 4.5, sx: 0.14, sy: 0.20, light: 'rgba(59, 19, 25, 0.24)', dark: 'rgba(82, 38, 43, 0.44)', px: 0, py: 0, vx: 0, vy: 0 },
      { bx: 0.78, by: 0.78, r: 0.37, phase: 5.4, sx: 0.22, sy: 0.18, light: 'rgba(198, 179, 154, 0.50)', dark: 'rgba(141, 58, 60, 0.28)', px: 0, py: 0, vx: 0, vy: 0 },
      { bx: 0.42, by: 0.14, r: 0.28, phase: 2.4, sx: 0.24, sy: 0.19, light: 'rgba(183, 122, 66, 0.26)', dark: 'rgba(183, 122, 66, 0.22)', px: 0, py: 0, vx: 0, vy: 0 },
    ]

    // Ripple rings emitted when cursor disturbs the liquid
    const ripples = []
    const pointer = {
      x: width * 0.5,
      y: height * 0.5,
      vx: 0,
      vy: 0,
      energy: 0,
      active: false,
      lastX: width * 0.5,
      lastY: height * 0.5,
    }

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    let lastRippleAt = 0
    const disturbLiquid = (clientX, clientY) => {
      const dx = clientX - pointer.lastX
      const dy = clientY - pointer.lastY
      pointer.lastX = clientX
      pointer.lastY = clientY
      pointer.x = clientX
      pointer.y = clientY
      pointer.active = true

      const speed = Math.hypot(dx, dy)
      if (speed < 0.5) return

      const clampedDx = Math.max(-42, Math.min(42, dx))
      const clampedDy = Math.max(-42, Math.min(42, dy))
      pointer.vx = pointer.vx * 0.6 + clampedDx * 0.4
      pointer.vy = pointer.vy * 0.6 + clampedDy * 0.4
      pointer.energy = Math.min(1, pointer.energy + Math.min(0.35, speed / 95))

      const radius = Math.max(140, Math.min(width, height) * 0.24)
      const radiusSq = radius * radius

      // Disturb fluid lattice nodes along cursor wake + outward swirl
      for (let r = 0; r < ROWS; r++) {
        const ny = (r / (ROWS - 1)) * height
        const ry = ny - clientY
        if (Math.abs(ry) > radius) continue
        for (let c = 0; c < COLS; c++) {
          const nx = (c / (COLS - 1)) * width
          const rx = nx - clientX
          const distSq = rx * rx + ry * ry
          if (distSq >= radiusSq) continue
          const dist = Math.sqrt(distSq) || 1
          const falloff = (1 - dist / radius)
          const factor = falloff * falloff
          const idx = r * COLS + c
          // Combine cursor drag + subtle swirl vortex + outward push
          velX[idx] += (clampedDx * 0.26 + (-ry / dist) * 1.4) * factor
          velY[idx] += (clampedDy * 0.26 + (rx / dist) * 1.4) * factor
        }
      }

      // Push nearby liquid color pools so blobs deform cleanly when stirred
      const minDim = Math.min(width, height)
      for (let i = 0; i < pools.length; i++) {
        const pool = pools[i]
        const px = pool.bx * width + pool.px
        const py = pool.by * height + pool.py
        const rx = px - clientX
        const ry = py - clientY
        const reach = minDim * 0.34
        const dist = Math.hypot(rx, ry)
        if (dist < reach) {
          const influence = Math.pow(1 - dist / reach, 2)
          const invDist = 1 / Math.max(20, dist)
          pool.vx += (clampedDx * 0.14 + rx * invDist * 1.1) * influence
          pool.vy += (clampedDy * 0.14 + ry * invDist * 1.1) * influence
        }
      }

      const now = performance.now()
      if (speed > 6 && now - lastRippleAt > 65) {
        lastRippleAt = now
        ripples.push({
          x: clientX,
          y: clientY,
          r: 8,
          maxR: 120 + Math.min(130, speed * 2.4),
          alpha: Math.min(0.45, 0.14 + speed * 0.008),
          hue: ripples.length % 2 === 0 ? 'rubine' : 'camel',
        })
        if (ripples.length > 18) ripples.shift()
      }
    }

    const onPointerMove = (e) => {
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('[data-sidebar-panel="true"]')) {
        return
      }
      disturbLiquid(e.clientX, e.clientY)
    }
    const onTouchMove = (e) => {
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('[data-sidebar-panel="true"]')) {
        return
      }
      if (e.touches && e.touches[0]) {
        disturbLiquid(e.touches[0].clientX, e.touches[0].clientY)
      }
    }

    resize()
    window.addEventListener('resize', resize, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })

    let prevTime = performance.now()

    const render = (now) => {
      const dt = Math.min(0.033, Math.max(0.004, (now - prevTime) / 1000))
      prevTime = now
      const t = now * 0.00045
      const stepScale = dt * 60

      // Smooth viscous decay of cursor wake
      pointer.vx *= Math.pow(0.92, stepScale)
      pointer.vy *= Math.pow(0.92, stepScale)
      pointer.energy *= Math.pow(0.95, stepScale)

      // Update spring-lattice physics
      const springK = 0.028 * stepScale
      const damping = Math.pow(0.935, stepScale)
      for (let i = 0; i < nodeCount; i++) {
        velX[i] = (velX[i] - dispX[i] * springK) * damping
        velY[i] = (velY[i] - dispY[i] * springK) * damping
        dispX[i] += velX[i] * stepScale
        dispY[i] += velY[i] * stepScale
      }

      // Neighbor wave coupling (fluid propagation across the lattice)
      for (let r = 1; r < ROWS - 1; r++) {
        for (let c = 1; c < COLS - 1; c++) {
          const i = r * COLS + c
          const avgX = (dispX[i - 1] + dispX[i + 1] + dispX[i - COLS] + dispX[i + COLS]) * 0.25
          const avgY = (dispY[i - 1] + dispY[i + 1] + dispY[i - COLS] + dispY[i + COLS]) * 0.25
          dispX[i] += (avgX - dispX[i]) * 0.08 * stepScale
          dispY[i] += (avgY - dispY[i]) * 0.08 * stepScale
        }
      }

      // Base background gradient
      const baseGrad = ctx.createLinearGradient(0, 0, width, height)
      if (isDark) {
        baseGrad.addColorStop(0, '#190609')
        baseGrad.addColorStop(0.5, '#280B0F')
        baseGrad.addColorStop(1, '#1E080B')
      } else {
        baseGrad.addColorStop(0, '#F8F6F1')
        baseGrad.addColorStop(0.5, '#F2ECE2')
        baseGrad.addColorStop(1, '#EBE2D5')
      }
      ctx.fillStyle = baseGrad
      ctx.fillRect(0, 0, width, height)

      // Render slow-moving liquid gradient pools with cursor-reactive spring return
      const minDim = Math.min(width, height)
      for (let i = 0; i < pools.length; i++) {
        const pool = pools[i]
        pool.vx = (pool.vx - pool.px * 0.008 * stepScale) * Math.pow(0.955, stepScale)
        pool.vy = (pool.vy - pool.py * 0.008 * stepScale) * Math.pow(0.955, stepScale)
        pool.px += pool.vx * stepScale
        pool.py += pool.vy * stepScale

        const driftX = Math.sin(t * pool.sx * 3.0 + pool.phase) * width * 0.06
        const driftY = Math.cos(t * pool.sy * 3.0 + pool.phase * 1.3) * height * 0.06
        const cx = pool.bx * width + driftX + pool.px
        const cy = pool.by * height + driftY + pool.py
        const radius = minDim * (pool.r + Math.sin(t * 2 + pool.phase) * 0.035)

        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
        grad.addColorStop(0, isDark ? pool.dark : pool.light)
        grad.addColorStop(0.6, isDark ? 'rgba(59, 19, 25, 0.10)' : 'rgba(198, 179, 154, 0.14)')
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)')

        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, Math.PI * 2)
        ctx.fill()
      }

      // Render translucent liquid ribbon currents deformed by the spring lattice
      ctx.lineCap = 'round'
      for (let band = 0; band < 5; band++) {
        const rIdx = Math.floor(((band + 1) / 6) * (ROWS - 1))
        ctx.beginPath()
        for (let c = 0; c < COLS; c++) {
          const i = rIdx * COLS + c
          const baseX = (c / (COLS - 1)) * width
          const baseY = (rIdx / (ROWS - 1)) * height
          const wave = Math.sin(t * 2.2 + c * 0.45 + band * 1.1) * 18
          const px = baseX + dispX[i]
          const py = baseY + wave + dispY[i]
          if (c === 0) {
            ctx.moveTo(px, py)
          } else {
            const prevIdx = rIdx * COLS + (c - 1)
            const prevBaseX = ((c - 1) / (COLS - 1)) * width
            const prevWave = Math.sin(t * 2.2 + (c - 1) * 0.45 + band * 1.1) * 18
            const ppx = prevBaseX + dispX[prevIdx]
            const ppy = baseY + prevWave + dispY[prevIdx]
            ctx.quadraticCurveTo(ppx, ppy, (ppx + px) * 0.5, (ppy + py) * 0.5)
          }
        }
        ctx.lineWidth = 26 + band * 6
        if (isDark) {
          ctx.strokeStyle =
            band % 2 === 0 ? 'rgba(198, 179, 154, 0.045)' : 'rgba(141, 58, 60, 0.06)'
        } else {
          ctx.strokeStyle =
            band % 2 === 0 ? 'rgba(198, 179, 154, 0.16)' : 'rgba(141, 58, 60, 0.065)'
        }
        ctx.stroke()
      }

      // Render cursor liquid shimmer glow & expanding surface ripples
      if (pointer.active && pointer.energy > 0.015) {
        const wakeRadius = 110 + pointer.energy * 90
        const wake = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          wakeRadius
        )
        if (isDark) {
          wake.addColorStop(0, `rgba(198, 179, 154, ${0.20 * pointer.energy})`)
          wake.addColorStop(0.55, `rgba(141, 58, 60, ${0.12 * pointer.energy})`)
          wake.addColorStop(1, 'rgba(0, 0, 0, 0)')
        } else {
          wake.addColorStop(0, `rgba(141, 58, 60, ${0.16 * pointer.energy})`)
          wake.addColorStop(0.55, `rgba(198, 179, 154, ${0.22 * pointer.energy})`)
          wake.addColorStop(1, 'rgba(0, 0, 0, 0)')
        }
        ctx.fillStyle = wake
        ctx.beginPath()
        ctx.arc(pointer.x, pointer.y, wakeRadius, 0, Math.PI * 2)
        ctx.fill()
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i]
        rp.r += 2.2 * stepScale
        rp.alpha *= Math.pow(0.955, stepScale)
        if (rp.alpha < 0.01 || rp.r >= rp.maxR) {
          ripples.splice(i, 1)
          continue
        }
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2)
        ctx.lineWidth = 1.6
        if (rp.hue === 'rubine') {
          ctx.strokeStyle = isDark
            ? `rgba(198, 179, 154, ${rp.alpha})`
            : `rgba(141, 58, 60, ${rp.alpha})`
        } else {
          ctx.strokeStyle = isDark
            ? `rgba(141, 58, 60, ${rp.alpha})`
            : `rgba(123, 105, 78, ${rp.alpha})`
        }
        ctx.stroke()
      }

      rafId = window.requestAnimationFrame(render)
    }

    rafId = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(rafId)
      themeObserver.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('touchmove', onTouchMove)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  )
}
