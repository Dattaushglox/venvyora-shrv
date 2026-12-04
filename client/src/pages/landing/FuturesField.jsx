import { useEffect, useRef } from 'react'
import { pickValues, rng, runPath } from '@/lib/sim/engine.js'
import { TEMPLATES, fromTemplate } from '@/lib/sim/templates.js'

/*
 * The landing's living background: an endless OMR-style "futures sheet" behind the whole page.
 * Every row group is one simulated future of the sample cloud kitchen, run by the real engine;
 * three bubbles = years one, two and three. A future fills amber while it runs, then green for each
 * year it survives, or red in the year the cash runs out.
 *
 * - Scrolling moves the sheet (it flows past like paper through a scanner) and the scroll speed leans
 *   the camera; each section of the page is a different camera shot (CSS 3D on the wrapper).
 * - Each section also changes what the sheet does: drafting, a price war, a validation wave, a burst.
 * - In the hero the pointer runs the futures it passes; the price-war switch re-runs every revealed one.
 *
 * Perf: the empty grid is pre-rendered to an offscreen strip and re-built only when the scroll crosses
 * a row; each frame blits it and draws the filled bubbles. The loop sleeps when nothing moves.
 */

const PITCH = 20, R = 6, NUM_W = 42, GROUP_W = NUM_W + PITCH * 3 + 24, ROW_H = 28
const POP = 240, STEP = 120
const MAX = 1500

/** What the sheet and the camera do in each part of the page. */
export const SCENES = {
  hero:       { every: 650, run: 420, cam: { rx: 0, rz: 0, sc: 1, ty: 0 }, op: 0.6, interactive: true },
  'story-0':  { every: 160, run: 2600, cam: { rx: 34, rz: -3, sc: 1.3, ty: -6 }, op: 0.42 }, // drafting: futures start, nothing decided yet
  'story-1':  { every: 360, run: 520, cam: { rx: 26, rz: 4, sc: 1.2, ty: -2 }, op: 0.42 },
  'story-2':  { every: 140, run: 380, cam: { rx: 40, rz: -6, sc: 1.45, ty: -8 }, op: 0.5, war: true }, // stress: price war on
  'story-3':  { every: 200, run: 420, cam: { rx: 22, rz: 2, sc: 1.15, ty: 0 }, op: 0.45, war: false },
  features:   { every: 900, run: 520, cam: { rx: 50, rz: -9, sc: 1.5, ty: -10 }, op: 0.3 },
  under:      { every: 25, run: 300, cam: { rx: 56, rz: 6, sc: 1.55, ty: -12 }, op: 0.45 }, // a burst: thousands of futures
  end:        { every: 320, run: 420, cam: { rx: 14, rz: 0, sc: 1.08, ty: 0 }, op: 0.34 },
}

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

export default function FuturesField({ scene = 'hero', war = false, onTally }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const api = useRef(null)
  const live = useRef({ scene, war, onTally })
  live.current = { scene, war, onTally }

  useEffect(() => {
    const wrap = wrapRef.current, canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const cs = getComputedStyle(wrap)
    const v = (k, d) => cs.getPropertyValue(k).trim() || d
    const col = { ring: v('--fx-ring', '#2e2e33'), num: v('--fx-num', '#7c7a75'), amber: v('--fx-amber', '#d9a65e'), up: v('--fx-up', '#6fbf8e'), down: v('--fx-down', '#e0857a'), ink: v('--fx-ink', '#f2f0eb') }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const res = outcomes(MAX)

    let w = 0, h = 0, dpr = 1, cols = 0, rows = 0, ox = 0
    let off = 0, baseRow = -1 // scroll position of the sheet, and the first world row in the static strip
    const states = new Map() // world id → { t, state: 1 running · 2 shown }
    let isWar = false, visible = true, raf = 0, lastAmbient = 0
    let lean = 0, lastScrollY = window.scrollY, lastScrollT = performance.now()
    let px = -1e4, py = -1e4, inside = false, lastMove = 0
    const strip = document.createElement('canvas'), sctx = strip.getContext('2d')

    const cfg = () => SCENES[live.current.scene] || SCENES.hero
    const deathOf = (id) => (isWar ? res.war : res.calm)[((id % MAX) + MAX) % MAX]
    const firstRow = () => Math.floor(off / ROW_H)

    const buildStrip = (r0) => {
      baseRow = r0
      strip.width = w * dpr; strip.height = (rows + 2) * ROW_H * dpr
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      sctx.clearRect(0, 0, w, (rows + 2) * ROW_H)
      sctx.strokeStyle = col.ring; sctx.lineWidth = 1
      sctx.font = '500 9px "Geist Mono", ui-monospace, monospace'
      sctx.textAlign = 'right'; sctx.textBaseline = 'middle'; sctx.fillStyle = col.num
      for (let j = 0; j < rows + 2; j++) {
        const y = j * ROW_H + ROW_H / 2
        for (let c = 0; c < cols; c++) {
          const x = ox + c * GROUP_W + NUM_W, id = (r0 + j) * cols + c
          sctx.globalAlpha = 0.5
          sctx.fillText(`#${String(((id % 9999) + 9999) % 9999 + 1).padStart(4, '0')}`, x - 8, y + 0.5)
          sctx.globalAlpha = 0.9
          sctx.beginPath()
          for (let k = 0; k < 3; k++) { const bx = x + k * PITCH + R; sctx.moveTo(bx + R, y); sctx.arc(bx, y, R, 0, Math.PI * 2) }
          sctx.stroke()
        }
      }
      sctx.globalAlpha = 1
    }

    // where a world id sits on screen right now (null if off screen)
    const where = (id) => {
      const wr = Math.floor(id / cols), c = id - wr * cols
      const y = (wr * ROW_H + ROW_H / 2) - off
      if (y < -ROW_H || y > h + ROW_H) return null
      return { x: ox + c * GROUP_W + NUM_W, y }
    }

    const report = () => {
      let run = 0, alive = 0
      for (const [id, q] of states) { if (q.state !== 2) continue; run++; if (deathOf(id) > 36) alive++ }
      live.current.onTally?.({ run, alive })
    }

    const start = (id, now) => {
      const q = states.get(id)
      if (q && q.state === 1) return
      states.set(id, { t: now, state: 1, run: cfg().run })
      kick()
    }

    const hit = (x, y, now, force) => {
      const c = Math.floor((x - ox) / GROUP_W)
      const wr = Math.floor((y + off) / ROW_H)
      if (c < 0 || c >= cols) return
      const id = wr * cols + c, p = where(id)
      if (!p || x < p.x - 4 || x > p.x + 3 * PITCH + 4 || Math.abs(y - p.y) > R * 1.8) return
      if (!force && states.has(id)) return
      start(id, now)
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      w = Math.max(1, Math.round(canvas.clientWidth || rect.width)); h = Math.max(1, Math.round(canvas.clientHeight || rect.height))
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = w * dpr; canvas.height = h * dpr
      cols = Math.max(1, Math.floor((w - 16) / GROUP_W)); rows = Math.ceil(h / ROW_H) + 1
      ox = Math.round((w - cols * GROUP_W) / 2) + 8
      buildStrip(firstRow()); kick()
    }

    const easeBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2) }
    const dot = (x, y, r, c, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() }

    const draw = (now) => {
      raf = 0
      if (!visible) return
      const sc = cfg()
      // scroll → the sheet flows; scroll speed → the camera leans (eased back to rest)
      const target = window.scrollY * 0.55
      off += (target - off) * (reduce ? 1 : 0.18)
      lean *= reduce ? 0 : 0.9
      wrap.style.setProperty('--lean', `${lean.toFixed(2)}deg`)
      if (firstRow() !== baseRow) buildStrip(firstRow())

      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(strip, 0, Math.round((baseRow * ROW_H - off) * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // ambient futures on the visible rows
      if (now - lastAmbient > (reduce ? Math.max(sc.every, 1500) : sc.every) && (!sc.interactive || now - lastMove > 2500)) {
        lastAmbient = now
        const n = sc.every < 60 ? 6 : 1
        for (let k = 0; k < n; k++) {
          const wr = firstRow() + Math.floor(Math.random() * rows)
          const id = wr * cols + Math.floor(Math.random() * cols)
          if (!states.has(id) || sc.every < 200) start(id, now)
        }
      }

      let busy = Math.abs(target - off) > 0.5 || Math.abs(lean) > 0.05, changed = false
      for (const [id, q] of states) {
        const p = where(id)
        if (!p) continue
        const dead = deathOf(id)
        const deadYear = dead > 36 ? 3 : Math.ceil(dead / 12) - 1
        if (q.state === 1 && now - q.t >= q.run) { q.state = 2; changed = true }
        for (let y = 0; y < 3; y++) {
          if (q.state === 2 && y > deadYear) continue
          const t0 = q.t + y * STEP
          if (now < t0) { busy = true; continue }
          const k = Math.min(1, (now - t0) / POP)
          if (k < 1) busy = true
          const rad = R * (reduce ? 1 : Math.max(0, easeBack(k)))
          const bx = p.x + y * PITCH + R
          if (q.state === 1) { busy = true; dot(bx, p.y, rad, col.amber); continue }
          const f = Math.min(1, (now - q.t - q.run) / 320)
          if (f < 1) { busy = true; dot(bx, p.y, rad, col.amber, 1 - f) }
          dot(bx, p.y, rad, y === deadYear ? col.down : col.up, f)
        }
      }
      ctx.globalAlpha = 1
      if (changed) report()

      if (inside && sc.interactive) { // pointer halo: brighten nearby empty rings
        ctx.strokeStyle = col.ink; ctx.lineWidth = 1
        const c0 = Math.floor((px - ox) / GROUP_W), r0 = Math.floor((py + off) / ROW_H)
        for (let wr = r0 - 3; wr <= r0 + 3; wr++) for (let c = c0 - 1; c <= c0 + 1; c++) {
          if (c < 0 || c >= cols) continue
          const id = wr * cols + c
          if (states.has(id)) continue
          const p = where(id)
          if (!p) continue
          for (let y = 0; y < 3; y++) {
            const bx = p.x + y * PITCH + R, d = Math.hypot(px - bx, py - p.y)
            if (d > 96) continue
            ctx.globalAlpha = (1 - d / 96) * 0.7
            ctx.beginPath(); ctx.arc(bx, p.y, R, 0, Math.PI * 2); ctx.stroke()
          }
        }
        ctx.globalAlpha = 1
        if (now - lastMove < 1200) busy = true
      }
      // keep ticking while the scene adds futures on its own
      if (busy || !reduce) raf = requestAnimationFrame(draw)
    }
    function kick() { if (!raf && visible) raf = requestAnimationFrame(draw) }

    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const onMove = (e) => {
      if (!cfg().interactive) { inside = false; return }
      ;[px, py] = local(e); inside = true; lastMove = performance.now(); hit(px, py, lastMove, false); kick()
    }
    const onDown = (e) => {
      if (!cfg().interactive || e.target.closest('a,button,input,.vy-sheet')) return
      const [x, y] = local(e); hit(x, y, performance.now(), true)
    }
    const onScroll = () => {
      const now = performance.now(), dy = window.scrollY - lastScrollY, dt = Math.max(8, now - lastScrollT)
      lastScrollY = window.scrollY; lastScrollT = now
      lean = Math.max(-7, Math.min(7, lean + (dy / dt) * 1.6))
      inside = false
      kick()
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    const onVis = () => { visible = !document.hidden; if (visible) kick() }
    document.addEventListener('visibilitychange', onVis)
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()
    off = window.scrollY * 0.55
    const now0 = performance.now()
    for (let k = 0; k < 18; k++) start((firstRow() + Math.floor(Math.random() * rows)) * cols + Math.floor(Math.random() * cols), now0 + k * 45)

    api.current = {
      setWar(v) {
        if (v === isWar) return
        isWar = v
        const now = performance.now()
        let k = 0
        for (const [id, q] of states) if (where(id)) { q.state = 1; q.t = now + k++ * 14; q.run = 420 } // re-run what is on screen, in order
        report(); kick()
      },
      kick,
    }
    return () => {
      cancelAnimationFrame(raf); ro.disconnect()
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onDown); window.removeEventListener('scroll', onScroll)
      document.removeEventListener('visibilitychange', onVis)
      api.current = null
    }
  }, [])

  // scene → camera + whether a price war is on (the stress step forces it; elsewhere the hero switch decides)
  const sc = SCENES[scene] || SCENES.hero
  const effectiveWar = sc.war ?? war
  useEffect(() => { api.current?.setWar(effectiveWar); api.current?.kick() }, [effectiveWar, scene])

  return (
    <div
      className="vy-bgfield"
      ref={wrapRef}
      aria-hidden="true"
      style={{ '--rx': `${sc.cam.rx}deg`, '--rz': `${sc.cam.rz}deg`, '--sc': sc.cam.sc, '--ty': `${sc.cam.ty}%`, '--op': sc.op }}
    >
      <div className="vy-bgfield__cam"><canvas ref={canvasRef} /></div>
    </div>
  )
}
