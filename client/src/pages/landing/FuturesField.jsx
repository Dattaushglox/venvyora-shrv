import { useEffect, useRef, useState } from 'react'
import { pickValues, rng, runPath } from '@/lib/sim/engine.js'
import { TEMPLATES, fromTemplate } from '@/lib/sim/templates.js'

/*
 * Hero "futures sheet": an OMR-style field where every row is one simulated future of the sample
 * cloud kitchen, run by the real engine. Three bubbles = years one, two and three.
 * Moving the pointer runs the futures it passes: bubbles fill amber while running, then turn green for
 * each year that future survives, or red in the year it runs out of cash.
 * The price-war switch re-runs every revealed future with a competitor cutting prices.
 *
 * Perf: the empty grid is pre-rendered once to an offscreen canvas; each frame only blits it and
 * draws filled bubbles + the pointer halo. The rAF loop runs only while something animates and the field is visible.
 */

const PITCH = 20 // bubble centre spacing
const R = 6 // bubble radius
const NUM_W = 40 // run-number column
const GROUP_W = NUM_W + PITCH * 3 + 22
const ROW_H = 28
const POP = 240 // ms bubble pop
const STEP = 130 // ms between the years of one future
const RUN = 420 // ms "running" (amber) before the result shows

/** Death month of each future, with and without the price war — same draws, so the switch is a fair comparison. */
function outcomes(n) {
  const v = fromTemplate(TEMPLATES[0])
  const r = rng(11)
  const calm = new Int16Array(n), war = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    const vals = pickValues(v.assumptions, r)
    calm[i] = runPath(vals, { ...v, shocks: [] }).dead ?? 99
    war[i] = runPath(vals, { ...v, shocks: ['competitor'] }).dead ?? 99
  }
  return { calm, war }
}

export default function FuturesField() {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const api = useRef(null)
  const [war, setWar] = useState(false)
  const [tally, setTally] = useState({ run: 0, alive: 0 })

  useEffect(() => {
    const wrap = wrapRef.current, canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const cs = getComputedStyle(wrap)
    const col = {
      ring: cs.getPropertyValue('--fx-ring').trim() || '#2e2e33',
      num: cs.getPropertyValue('--fx-num').trim() || '#7c7a75',
      amber: cs.getPropertyValue('--fx-amber').trim() || '#d9a65e',
      up: cs.getPropertyValue('--fx-up').trim() || '#6fbf8e',
      down: cs.getPropertyValue('--fx-down').trim() || '#e0857a',
      ink: cs.getPropertyValue('--fx-ink').trim() || '#f2f0eb',
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const MAX = 1200
    const res = outcomes(MAX)
    let isWar = false

    let w = 0, h = 0, dpr = 1, cols = 0, rows = 0, ox = 0, oy = 0
    const qs = [] // { t: start time, state: 0 idle · 1 running · 2 shown }
    const touched = []
    let visible = false, raf = 0
    let px = -1e4, py = -1e4, inside = false, lastMove = 0
    const staticLayer = document.createElement('canvas')
    const sctx = staticLayer.getContext('2d')

    const pos = (i) => {
      const c = i % cols, r = Math.floor(i / cols)
      return { x: ox + c * GROUP_W + NUM_W, y: oy + r * ROW_H }
    }
    const deathOf = (i) => (isWar ? res.war : res.calm)[i % MAX]

    const buildStatic = () => {
      staticLayer.width = w * dpr; staticLayer.height = h * dpr
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      sctx.clearRect(0, 0, w, h)
      sctx.strokeStyle = col.ring; sctx.lineWidth = 1
      sctx.font = '500 9px "Geist Mono", ui-monospace, monospace'
      sctx.textAlign = 'right'; sctx.textBaseline = 'middle'; sctx.fillStyle = col.num
      for (let i = 0; i < cols * rows; i++) {
        const p = pos(i)
        sctx.globalAlpha = 0.5
        sctx.fillText(`#${String(i + 1).padStart(4, '0')}`, p.x - 8, p.y + 0.5)
        sctx.globalAlpha = 0.9
        sctx.beginPath()
        for (let y = 0; y < 3; y++) { const bx = p.x + y * PITCH + R; sctx.moveTo(bx + R, p.y); sctx.arc(bx, p.y, R, 0, Math.PI * 2) }
        sctx.stroke()
      }
      sctx.globalAlpha = 1
    }

    const report = () => {
      let run = 0, alive = 0
      for (const i of touched) { if (i >= cols * rows || qs[i].state !== 2) continue; run++; if (deathOf(i) > 36) alive++ }
      setTally((t) => (t.run === run && t.alive === alive ? t : { run, alive }))
    }

    const start = (i, now) => {
      const q = qs[i]
      if (q.state === 0) touched.push(i)
      q.state = 1; q.t = now
      kick()
    }

    const hit = (x, y, now, force) => {
      const c = Math.floor((x - ox) / GROUP_W), r = Math.round((y - oy) / ROW_H)
      if (c < 0 || c >= cols || r < 0 || r >= rows) return
      const i = r * cols + c, p = pos(i)
      if (x < p.x - 4 || x > p.x + 3 * PITCH + 4 || Math.abs(y - p.y) > R * 1.8) return
      if (!force && qs[i].state !== 0) return
      start(i, now)
    }

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      w = Math.max(1, Math.round(rect.width)); h = Math.max(1, Math.round(rect.height))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = w * dpr; canvas.height = h * dpr
      cols = Math.max(1, Math.floor((w - 16) / GROUP_W)); rows = Math.max(1, Math.floor((h - 16) / ROW_H))
      ox = Math.round((w - cols * GROUP_W) / 2) + 8; oy = Math.round((h - (rows - 1) * ROW_H) / 2)
      while (qs.length < cols * rows) qs.push({ t: 0, state: 0 })
      buildStatic(); report(); kick()
    }

    const easeBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2) }
    const dot = (x, y, r, c, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() }

    const draw = (now) => {
      raf = 0
      if (!visible) return
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(staticLayer, 0, 0)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      let busy = false, changed = false
      const n = cols * rows
      for (const i of touched) {
        if (i >= n) continue
        const q = qs[i], p = pos(i), dead = deathOf(i)
        const deadYear = dead > 36 ? 3 : Math.ceil(dead / 12) - 1 // 0-based year it dies, 3 = survives
        if (q.state === 1 && now - q.t >= RUN) { q.state = 2; changed = true }
        for (let y = 0; y < 3; y++) {
          if (q.state === 2 && y > deadYear) continue // never reached that year
          const t0 = q.t + y * STEP
          if (now < t0) { busy = true; continue }
          const k = Math.min(1, (now - t0) / POP)
          if (k < 1) busy = true
          const rad = R * (reduce ? 1 : Math.max(0, easeBack(k)))
          const bx = p.x + y * PITCH + R
          if (q.state === 1) { busy = true; dot(bx, p.y, rad, col.amber); continue }
          const f = Math.min(1, (now - q.t - RUN) / 320)
          if (f < 1) { busy = true; dot(bx, p.y, rad, col.amber, 1 - f) }
          dot(bx, p.y, rad, y === deadYear ? col.down : col.up, f)
        }
        ctx.globalAlpha = 1
      }
      if (changed) report()

      if (inside) { // pointer halo: brighten nearby empty rings
        const c0 = Math.floor((px - ox) / GROUP_W), r0 = Math.round((py - oy) / ROW_H)
        ctx.strokeStyle = col.ink; ctx.lineWidth = 1
        for (let r = r0 - 3; r <= r0 + 3; r++) {
          if (r < 0 || r >= rows) continue
          for (let c = c0 - 1; c <= c0 + 1; c++) {
            if (c < 0 || c >= cols) continue
            const i = r * cols + c
            if (qs[i].state) continue
            const p = pos(i)
            for (let y = 0; y < 3; y++) {
              const bx = p.x + y * PITCH + R, d = Math.hypot(px - bx, py - p.y)
              if (d > 96) continue
              ctx.globalAlpha = (1 - d / 96) * 0.7
              ctx.beginPath(); ctx.arc(bx, p.y, R, 0, Math.PI * 2); ctx.stroke()
            }
          }
        }
        ctx.globalAlpha = 1
        if (now - lastMove < 1200) busy = true
      }
      if (busy) raf = requestAnimationFrame(draw)
    }
    function kick() { if (!raf && visible) raf = requestAnimationFrame(draw) }

    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const onMove = (e) => { [px, py] = local(e); inside = true; lastMove = performance.now(); hit(px, py, lastMove, false); kick() }
    const onDown = (e) => { const [x, y] = local(e); hit(x, y, performance.now(), true) }
    const onLeave = () => { inside = false; px = py = -1e4; kick() }
    const hero = wrap.parentElement
    hero.addEventListener('pointermove', onMove, { passive: true })
    hero.addEventListener('pointerdown', onDown, { passive: true })
    hero.addEventListener('pointerleave', onLeave, { passive: true })

    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting && !document.hidden; if (visible) kick() })
    io.observe(wrap)
    const onVis = () => { visible = !document.hidden && wrap.getBoundingClientRect().bottom > 0; if (visible) kick() }
    document.addEventListener('visibilitychange', onVis)
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)
    resize()

    // ambient futures so the sheet feels alive before anyone touches it
    const ambient = window.setInterval(() => {
      if (!visible || document.hidden) return
      const now = performance.now()
      if (now - lastMove < 2500) return
      const n = cols * rows
      if (touched.length > n * 0.4) return
      const i = Math.floor(Math.random() * n)
      if (qs[i].state === 0) start(i, now)
    }, reduce ? 2400 : 650)
    const now0 = performance.now()
    for (let k = 0; k < 16; k++) { const i = Math.floor(Math.random() * cols * rows); if (qs[i]?.state === 0) start(i, now0 + k * 50) }

    api.current = {
      setWar(v) {
        isWar = v
        const now = performance.now()
        let k = 0
        for (const i of touched) if (i < cols * rows) { qs[i].state = 1; qs[i].t = now + k++ * 18 } // re-run in order
        report(); kick()
      },
    }
    return () => {
      cancelAnimationFrame(raf); window.clearInterval(ambient); io.disconnect(); ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      hero.removeEventListener('pointermove', onMove); hero.removeEventListener('pointerdown', onDown); hero.removeEventListener('pointerleave', onLeave)
      api.current = null
    }
  }, [])

  const toggle = () => { const v = !war; setWar(v); api.current?.setWar(v) }
  const share = tally.run ? Math.round((tally.alive / tally.run) * 100) : null

  return (
    <>
      <div className="vy-field" ref={wrapRef} aria-hidden="true"><canvas ref={canvasRef} /></div>
      <aside className="vy-sheet" aria-label="Live demo: simulated futures">
        <div className="vy-sheet__top">
          <div>
            <p className="vy-sheet__label">Survive three years</p>
            <p className="vy-sheet__big num">{share == null ? '—' : `${share}%`}</p>
          </div>
          <button type="button" className="vy-switch" role="switch" aria-checked={war} onClick={toggle}>
            <span className="vy-switch__track"><span className="vy-switch__knob" /></span>
            <span>Price war {war ? 'on' : 'off'}</span>
          </button>
        </div>
        <p className="vy-sheet__hint">
          Every row is one future of a sample cloud kitchen, run by the real engine: green for each year it survives, red when the cash runs out.
          Sweep across the sheet, then start a price war. <span className="num">{tally.run.toLocaleString('en-IN')}</span> futures run.
        </p>
      </aside>
    </>
  )
}
