import { useEffect, useRef } from 'react'

/**
 * 60 FPS kinetic contour mesh & drifting node pattern scoped strictly to the left sidebar.
 * Remains completely undisturbed while the cursor moves in the main workspace, reacting ONLY
 * when the cursor enters `containerRef` (`[data-sidebar-panel="true"]`).
 */
export default function SidebarPatternCanvas({ containerRef }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef?.current
    if (!canvas || !container) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = container.clientWidth || 240
    let height = container.clientHeight || window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    let rafId = 0

    // Mesh grid inside sidebar (7 cols x 20 rows)
    const COLS = 7
    const ROWS = 20
    const count = COLS * ROWS
    const dispX = new Float32Array(count)
    const dispY = new Float32Array(count)
    const velX = new Float32Array(count)
    const velY = new Float32Array(count)

    const pointer = {
      inside: false,
      x: -999,
      y: -999,
      lastX: -999,
      lastY: -999,
      energy: 0,
    }

    const resize = () => {
      width = container.clientWidth || 240
      height = container.clientHeight || window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const onEnter = (e) => {
      const rect = container.getBoundingClientRect()
      pointer.inside = true
      pointer.lastX = e.clientX - rect.left
      pointer.lastY = e.clientY - rect.top
      pointer.x = pointer.lastX
      pointer.y = pointer.lastY
    }

    const onMove = (e) => {
      const rect = container.getBoundingClientRect()
      const lx = e.clientX - rect.left
      const ly = e.clientY - rect.top
      if (!pointer.inside) {
        pointer.inside = true
        pointer.lastX = lx
        pointer.lastY = ly
      }

      const dx = lx - pointer.lastX
      const dy = ly - pointer.lastY
      pointer.lastX = lx
      pointer.lastY = ly
      pointer.x = lx
      pointer.y = ly

      const speed = Math.hypot(dx, dy)
      if (speed < 0.3) return
      pointer.energy = Math.min(1, pointer.energy + Math.min(0.4, speed / 55))

      const radius = 92
      const radiusSq = radius * radius
      const cDx = Math.max(-28, Math.min(28, dx))
      const cDy = Math.max(-28, Math.min(28, dy))

      for (let r = 0; r < ROWS; r++) {
        const ny = (r / (ROWS - 1)) * height
        const ry = ny - ly
        if (Math.abs(ry) > radius) continue
        for (let c = 0; c < COLS; c++) {
          const nx = (c / (COLS - 1)) * width
          const rx = nx - lx
          const dSq = rx * rx + ry * ry
          if (dSq >= radiusSq) continue
          const d = Math.sqrt(dSq) || 1
          const falloff = 1 - d / radius
          const push = falloff * falloff
          const idx = r * COLS + c
          velX[idx] += ((rx / d) * 1.45 + cDx * 0.22) * push
          velY[idx] += ((ry / d) * 1.45 + cDy * 0.22) * push
        }
      }
    }

    const onLeave = () => {
      pointer.inside = false
    }

    resize()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(container)
    container.addEventListener('pointerenter', onEnter, { passive: true })
    container.addEventListener('pointermove', onMove, { passive: true })
    container.addEventListener('pointerleave', onLeave, { passive: true })

    let prev = performance.now()

    const render = (now) => {
      const dt = Math.min(0.033, Math.max(0.004, (now - prev) / 1000))
      prev = now
      const step = dt * 60
      const t = now * 0.0008

      if (!pointer.inside) {
        pointer.energy *= Math.pow(0.92, step)
      } else {
        pointer.energy *= Math.pow(0.96, step)
      }

      const k = 0.042 * step
      const damp = Math.pow(0.915, step)
      for (let i = 0; i < count; i++) {
        velX[i] = (velX[i] - dispX[i] * k) * damp
        velY[i] = (velY[i] - dispY[i] * k) * damp
        dispX[i] += velX[i] * step
        dispY[i] += velY[i] * step
      }

      ctx.clearRect(0, 0, width, height)

      // Compute calm continuous autonomous pattern positions + elastic displacement
      const posX = new Float32Array(count)
      const posY = new Float32Array(count)
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c
          const bx = (c / (COLS - 1)) * width
          const by = (r / (ROWS - 1)) * height
          const autoX = Math.sin(t * 1.15 + r * 0.42 + c * 0.65) * 6.5
          const autoY = Math.cos(t * 0.9 + c * 0.55 + r * 0.35) * 5.0
          posX[i] = bx + autoX + dispX[i]
          posY[i] = by + autoY + dispY[i]
        }
      }

      // Draw flowing vertical silk filaments
      ctx.lineWidth = 1
      for (let c = 0; c < COLS; c++) {
        ctx.beginPath()
        for (let r = 0; r < ROWS; r++) {
          const i = r * COLS + c
          if (r === 0) ctx.moveTo(posX[i], posY[i])
          else ctx.lineTo(posX[i], posY[i])
        }
        ctx.strokeStyle =
          c % 2 === 0 ? 'rgba(198, 179, 154, 0.12)' : 'rgba(141, 58, 60, 0.16)'
        ctx.stroke()
      }

      // Draw diagonal woven wave pattern lines
      for (let r = 0; r < ROWS; r++) {
        ctx.beginPath()
        for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c
          if (c === 0) ctx.moveTo(posX[i], posY[i])
          else ctx.lineTo(posX[i], posY[i])
        }
        ctx.strokeStyle = 'rgba(198, 179, 154, 0.08)'
        ctx.stroke()
      }

      // Draw intersection shimmer nodes (brighten subtly when disturbed inside sidebar)
      for (let i = 0; i < count; i++) {
        const dMag = Math.hypot(dispX[i], dispY[i])
        const glow = Math.min(1, dMag / 14)
        ctx.fillStyle =
          glow > 0.08
            ? `rgba(248, 241, 233, ${(0.14 + glow * 0.42).toFixed(3)})`
            : 'rgba(198, 179, 154, 0.14)'
        ctx.beginPath()
        ctx.arc(posX[i], posY[i], 1.15 + glow * 1.4, 0, Math.PI * 2)
        ctx.fill()
      }

      // Soft warm cursor halo ONLY while inside the sidebar
      if (pointer.inside && pointer.energy > 0.015) {
        const g = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 82)
        g.addColorStop(0, `rgba(198, 179, 154, ${(0.18 * pointer.energy).toFixed(3)})`)
        g.addColorStop(0.55, `rgba(141, 58, 60, ${(0.12 * pointer.energy).toFixed(3)})`)
        g.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(pointer.x, pointer.y, 82, 0, Math.PI * 2)
        ctx.fill()
      }

      rafId = window.requestAnimationFrame(render)
    }

    rafId = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      container.removeEventListener('pointerenter', onEnter)
      container.removeEventListener('pointermove', onMove)
      container.removeEventListener('pointerleave', onLeave)
    }
  }, [containerRef])

  return (
    <canvas
      ref={canvasRef}
      data-testid="sidebar-pattern-canvas"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}
