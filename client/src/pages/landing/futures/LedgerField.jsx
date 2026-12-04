import { useEffect, useRef, useState } from 'react'
import { LedgerGL, GROUPS, R, bubbleX, rowKind, KIND, MODE } from './LedgerGL.js'
import { outcomes, deadYearOf } from './outcomes.js'
import Field2D from './Field2D.jsx'

/*
 * The landing's 3D background: pages of simulated futures flowing past in perspective, drawn with WebGL2
 * (LedgerGL). Each section of the page is a camera shot; moving between sections is one eased camera move
 * (with a crane lift when the shot changes a lot), each shot keeps drifting while you read, and scrolling
 * itself pushes the pages and leans the camera. Futures run amber, then turn green for each year survived
 * or red in the year the cash runs out — real outcomes from the engine. Falls back to the 2D sheet.
 */

const SHOTS = {
  hero:      { h: 2.6, pitch: 0.42, x: 0,    yaw: 0,     roll: 0,     fov: 1.0 },  // a page of futures, slow orbit
  'story-0': { h: 1.7, pitch: 0.5,  x: 2.6,  yaw: -0.08, roll: 0,     fov: 1.12 }, // describe: push in on one column
  'story-1': { h: 2.3, pitch: 0.58, x: -2.4, yaw: 0.16,  roll: -0.05, fov: 1.05 }, // source: lean in from the other side
  'story-2': { h: 3.2, pitch: 0.7,  x: 1.6,  yaw: -0.12, roll: 0.04,  fov: 0.98 }, // stress: the price war hits
  'story-3': { h: 4.8, pitch: 0.84, x: 0,    yaw: 0.2,   roll: 0,     fov: 0.9 },  // validate: crane up to watch it turn
  features:  { h: 12,  pitch: 1.2,  x: 0.5,  yaw: 0,     roll: 0.1,   fov: 1.0 },  // overhead on the whole ledger
  under:     { h: 5.4, pitch: 0.82, x: -3.4, yaw: 0.42,  roll: 0,     fov: 0.9 },  // oblique: thousands of futures
  end:       { h: 1.6, pitch: 0.27, x: 0,    yaw: 0,     roll: 0,     fov: 1.15 }, // low and wide
}
/** What the futures do in each section: ms between new runs, how long a run stays amber, forced price war, speed. */
const FX = {
  hero:      { every: 260, run: 520, speed: 0.35 },
  'story-0': { every: 220, run: 2600, speed: 0.12 },
  'story-1': { every: 320, run: 600, speed: 0.2 },
  'story-2': { every: 90, run: 420, speed: 0.3, war: true },
  'story-3': { every: 140, run: 500, speed: 0.3, war: false },
  features:  { every: 40, run: 360, speed: 0.6 },
  under:     { every: 14, run: 300, speed: 0.4 },
  end:       { every: 120, run: 420, speed: 0.22 },
}
const KEYS = ['h', 'pitch', 'x', 'yaw', 'roll', 'fov']
function drift(s, t, d) {
  switch (s) {
    case 'hero': return { yaw: Math.sin(t * 0.16) * 0.07, h: Math.sin(t * 0.23) * 0.12 }
    case 'story-0': return { h: -Math.min(0.3, d * 0.05), x: Math.sin(t * 0.2) * 0.12 }
    case 'story-1': return { roll: Math.sin(t * 0.5) * 0.012, yaw: Math.sin(t * 0.3) * 0.03 }
    case 'story-2': return { roll: Math.sin(t * 0.6) * 0.014, h: Math.sin(t * 0.8) * 0.04 + Math.min(0.5, d * 0.06) }
    case 'story-3': return { h: Math.min(1, d * 0.12), yaw: Math.sin(t * 0.14) * 0.05 }
    case 'features': return { roll: Math.min(0.35, d * 0.03) }
    case 'under': return { yaw: Math.sin(t * 0.1) * 0.1, h: Math.sin(t * 0.2) * 0.15 }
    default: return { fov: Math.sin(t * 0.2) * 0.02, yaw: Math.sin(t * 0.1) * 0.04 }
  }
}
const shotAt = (s, t, d) => { const b = SHOTS[s] || SHOTS.hero, dr = drift(s, t, d), o = { ...b }; for (const k of KEYS) o[k] = b[k] + (dr[k] ?? 0); return o }
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

const AMBER = [217 / 255, 166 / 255, 94 / 255], GREEN = [111 / 255, 191 / 255, 142 / 255], RED = [224 / 255, 133 / 255, 122 / 255]
const ROW_PX = 46 // page scroll (px) per ledger row
const MAX = 1500

export default function LedgerField({ scene = 'hero', war = false, onTally }) {
  const ref = useRef(null)
  const live = useRef({ scene, war, onTally })
  live.current = { scene, war, onTally }
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const canvas = ref.current
    const gl = LedgerGL.create(canvas)
    if (!gl) { setFallback(true); return }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const res = outcomes(MAX)
    let W = 0, H = 0, dpr = 1, raf = 0, visible = !document.hidden
    const resize = () => {
      dpr = Math.min(1.25, window.devicePixelRatio || 1) // the ledger is soft, fog-lit linework; fill rate is what laptops run short of
      W = canvas.clientWidth; H = canvas.clientHeight
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
    }
    resize()
    const ro = new ResizeObserver(resize); ro.observe(canvas)
    document.fonts?.ready.then(() => gl.rebuild())

    const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: -1, py: -1, at: 0 }
    const runs = new Map() // future id → { at, run }
    let base = 0, travel = 0, scrollTravel = window.scrollY / ROW_PX, vel = 0, lean = 0
    let lastScroll = window.scrollY, lastT = performance.now(), sceneAt = lastT, lastScene = live.current.scene, lastRun = 0
    let isWar = !!(FX[lastScene]?.war ?? live.current.war)
    let cam = { ...shotAt(lastScene, lastT / 1000, 0) }, tween = null, view = null, lastTally = '', lastReport = 0

    const idAt = (row, group) => Math.floor(row) * GROUPS + group
    const deathOf = (id) => (isWar ? res.war : res.calm)[((id % MAX) + MAX) % MAX]
    const start = (id, now, run) => { if (!runs.has(id) || runs.get(id).at < now - 400) runs.set(id, { at: now, run }) }
    const randomVisible = () => {
      for (let k = 0; k < 8; k++) {
        const row = Math.floor(travel) + 3 + Math.floor(Math.random() * 30)
        if (rowKind(row) === 'q') return idAt(row, Math.floor(Math.random() * GROUPS))
      }
      return null
    }

    const report = (now) => {
      let run = 0, alive = 0
      for (const [id, r] of runs) { if (now - r.at < r.run) continue; run++; if (deathOf(id) > 36) alive++ }
      const key = `${run}:${alive}`
      if (key !== lastTally) { lastTally = key; live.current.onTally?.({ run, alive }) }
    }

    function frame(now) {
      raf = 0
      if (!visible) return
      const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now
      const s = SHOTS[live.current.scene] ? live.current.scene : 'hero'
      const fx = FX[s]
      const t = now / 1000

      // camera: one eased move between sections, with a crane lift for big changes
      if (s !== lastScene) {
        const to = shotAt(s, t, 0)
        const dist = Math.abs(to.h - cam.h) / 3 + Math.abs(to.pitch - cam.pitch) * 2 + Math.abs(to.x - cam.x) / 4 + Math.abs(to.yaw - cam.yaw) * 3 + Math.abs(to.roll - cam.roll) * 3
        const lift = (1 - Math.min(1, Math.abs(to.h - cam.h) / 5)) * Math.min(2.4, dist * 0.8)
        tween = reduce ? null : { from: { ...cam }, start: now, dur: 1150 + Math.min(900, dist * 340), lift }
        lastScene = s; sceneAt = now
      }
      const target = shotAt(s, t, (now - sceneAt) / 1000)
      let rush = 0
      if (tween) {
        const p = Math.min(1, (now - tween.start) / tween.dur), e = ease(p), arc = Math.sin(Math.PI * p)
        const next = { ...target }
        for (const k of KEYS) next[k] = tween.from[k] + (target[k] - tween.from[k]) * e
        next.h += tween.lift * arc
        next.fov *= 1 - 0.1 * arc
        rush = arc; cam = next
        if (p >= 1) tween = null
      } else cam = target

      // scroll pushes the pages and leans the camera; the pages also drift on their own
      const goal = window.scrollY / ROW_PX
      const step = reduce ? goal - scrollTravel : (goal - scrollTravel) * Math.min(1, dt * 7)
      scrollTravel += step
      vel = Math.max(-3, Math.min(3, vel * Math.exp(-dt * 3.2) + step * 0.6))
      lean += (vel * 0.035 - lean) * Math.min(1, dt * 8)
      if (!reduce) base += dt * (fx.speed + rush * 0.9)
      travel = base + scrollTravel
      const k = reduce ? 1 : 1 - Math.pow(0.0015, dt)
      mouse.sx += (mouse.x - mouse.sx) * k; mouse.sy += (mouse.y - mouse.sy) * k

      // price war: forced by the section, otherwise the hero switch; a change re-runs what's on screen as a wave
      const wantWar = fx.war ?? live.current.war
      if (wantWar !== isWar) {
        isWar = wantWar
        for (const [id, r] of runs) { const row = Math.floor(id / GROUPS); if (row > travel - 2 && row < travel + 34) { r.at = now + Math.max(0, row - travel) * 45; r.run = 420 } }
      }

      // new futures
      if (!reduce) {
        let n = 0
        while (now - lastRun > fx.every && n < 10) {
          const id = randomVisible()
          if (id != null && (s !== 'hero' || now - mouse.at > 2500 || Math.random() < 0.3)) start(id, now, fx.run)
          lastRun += fx.every; n++
          if (now - lastRun > fx.every * 10) lastRun = now
        }
      }
      // the pointer runs the futures it passes (hero only, where the camera is calm enough to aim)
      if (s === 'hero' && view && mouse.px >= 0 && now - mouse.at < 120) {
        const hit = LedgerGL.pick(view, W, H, mouse.px, mouse.py)
        if (hit && rowKind(Math.floor(hit.row)) === 'q') {
          for (let g = 0; g < GROUPS; g++) {
            const x0 = bubbleX(g, 0) - R * 1.4, x1 = bubbleX(g, 2) + R * 1.4
            if (hit.x >= x0 && hit.x <= x1) { const id = idAt(hit.row, g); if (!runs.has(id)) start(id, now, fx.run) }
          }
        }
      }

      // draw the runs
      for (const [id, r] of runs) {
        const row = Math.floor(id / GROUPS), g = id - row * GROUPS
        if (row < travel - 3) { runs.delete(id); continue }
        if (row > travel + 60) continue
        const z = row + 0.5, dy = deadYearOf(deathOf(id)), el = now - r.at
        if (el < 0) continue
        const shown = el >= r.run
        for (let y = 0; y < 3; y++) {
          const t0 = y * 120
          if (el < t0) continue
          if (shown && y > dy) continue
          const x = bubbleX(g, y)
          const fresh = Math.max(0, 1 - (el - (shown ? r.run : t0)) / 600)
          if (!shown) gl.add(x, z, R, AMBER, 1.1, KIND.disc, MODE.fogNear)
          else {
            const rgb = y === dy ? RED : GREEN
            gl.add(x, z, R, rgb, 0.9 * (1 + fresh * 0.5), KIND.disc, MODE.fogNear)
            if (fresh > 0) gl.add(x, z, R * (1 + fresh * 1.3), rgb, fresh * 0.5, KIND.ring, MODE.fog, 0.05)
          }
        }
      }
      if (now - lastReport > 200) { lastReport = now; report(now) }

      view = {
        camX: cam.x + mouse.sx * 1.1, h: cam.h, pitch: cam.pitch + mouse.sy * 0.05 + lean, yaw: cam.yaw + mouse.sx * 0.03,
        roll: cam.roll, fov: cam.fov, travel, dim: 0,
      }
      gl.draw(view, W, H, dpr)
      raf = requestAnimationFrame(frame)
    }

    const onMove = (e) => { mouse.x = e.clientX / W - 0.5; mouse.y = e.clientY / H - 0.5; mouse.px = e.clientX; mouse.py = e.clientY; mouse.at = performance.now() }
    const onVis = () => { visible = !document.hidden; if (visible && !raf) { lastT = performance.now(); raf = requestAnimationFrame(frame) } }
    const onLost = (e) => { e.preventDefault(); cancelAnimationFrame(raf); setFallback(true) }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('visibilitychange', onVis)
    canvas.addEventListener('webglcontextlost', onLost)
    // a few futures already running on load
    const now0 = performance.now()
    travel = base + scrollTravel
    for (let i = 0; i < 24; i++) { const id = randomVisible(); if (id != null) runs.set(id, { at: now0 + i * 40, run: 520 }) }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf); ro.disconnect()
      window.removeEventListener('pointermove', onMove); document.removeEventListener('visibilitychange', onVis); canvas.removeEventListener('webglcontextlost', onLost)
    }
  }, [])

  if (fallback) return <Field2D scene={scene} war={war} onTally={onTally} />
  return (
    <div className="vy-ledger" aria-hidden="true" data-shot={scene}>
      <canvas ref={ref} />
      <div className="vy-ledger__shade" />
    </div>
  )
}

