import { createContext, useCallback, useContext, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { analyse } from './sim/engine.js'
import { TEMPLATES, fromTemplate } from './sim/templates.js'
import { isDemo } from './supabase.js'
import { api } from './api.js'

/*
 * One place that owns the founder's ideas ("ventures") and the current simulation.
 *   ventures   every idea this user has
 *   venture    the one being worked on
 *   results    analyse(venture): Monte Carlo + scenarios + sensitivity + Evidence Score
 * Any screen: const { venture, results, update } = useVenture()
 *
 * Where ideas live:
 *   Demo mode  → localStorage (per browser)
 *   Supabase   → /api/data/ventures (table from supabase/migrations/001_ventures.sql, RLS: only this user's rows).
 *                Edits are saved a moment after they stop, so dragging a slider is one write, not hundreds.
 *                On a user's first sign-in, ideas already in this browser are moved up to their account.
 *                If the table is missing or the API is down, it falls back to localStorage and says so.
 */
const Ctx = createContext(null)
const LS = 'vy.ventures'
const LS_ACTIVE = 'vy.venture.active'
const SAVE_DELAY = 800 // ms after the last edit

function loadLocal() {
  try {
    const list = JSON.parse(localStorage.getItem(LS) || 'null')
    if (Array.isArray(list) && list.length) return list
  } catch { /* fall through */ }
  return null
}
const sample = () => [fromTemplate(TEMPLATES[0])]

const row = (v) => ({ name: v.name ?? null, data: v, updated_at: v.updatedAt || new Date().toISOString() })
const fromDb = (r) => ({ ...r.data, id: r.id })
const path = (id) => `/data/ventures/${encodeURIComponent(id)}`

export function VentureProvider({ children }) {
  const [ventures, setVentures] = useState(() => (isDemo ? loadLocal() || sample() : []))
  const [ready, setReady] = useState(isDemo)
  const [syncError, setSyncError] = useState('')
  const [activeId, setActiveId] = useState(() => localStorage.getItem(LS_ACTIVE) || null)
  const venture = ventures.find((v) => v.id === activeId) || ventures[0] || null

  const remote = useRef(!isDemo)      // false → keep ideas in localStorage
  const dirty = useRef(new Set())     // ids changed since the last save
  const fresh = useRef(new Set())     // ids not yet in the table (POST, not PATCH)
  const latest = useRef(ventures)
  latest.current = ventures

  const markNew = (id) => { fresh.current.add(id); dirty.current.add(id) }

  // load this user's ideas
  useEffect(() => {
    if (isDemo) return
    let alive = true
    ;(async () => {
      try {
        let list = (await api('/data/ventures?limit=500&order=updated_at')).map(fromDb)
        if (!list.length) {
          // first sign-in: carry over ideas made in this browser, else start from the sample
          list = loadLocal() || sample()
          await api('/data/ventures', { method: 'POST', body: list.map((v) => ({ id: v.id, ...row(v) })) })
          localStorage.removeItem(LS)
        }
        if (alive) setVentures(list)
      } catch (e) {
        remote.current = false
        if (alive) {
          setSyncError(`Ideas are saved in this browser only (${e.message}). Run supabase/migrations/001_ventures.sql and check the API, then reload.`)
          setVentures(loadLocal() || sample())
        }
      }
      if (alive) setReady(true)
    })()
    return () => { alive = false }
  }, [])

  const flush = useCallback(async () => {
    if (!remote.current || !dirty.current.size) return
    const ids = [...dirty.current]
    dirty.current.clear()
    for (const id of ids) {
      const v = latest.current.find((x) => x.id === id)
      if (!v) continue
      try {
        if (fresh.current.has(id)) {
          await api('/data/ventures', { method: 'POST', body: { id, ...row(v) } })
          fresh.current.delete(id)
        } else {
          await api(path(id), { method: 'PATCH', body: row(v) })
        }
        setSyncError('')
      } catch (e) {
        dirty.current.add(id)
        setSyncError(`Could not save "${v.name}" (${e.message}). It will retry on your next edit; keep this tab open.`)
      }
    }
  }, [])

  // save: localStorage at once, or the table shortly after the last edit
  useEffect(() => {
    if (!ready) return
    if (!remote.current) { localStorage.setItem(LS, JSON.stringify(ventures)); return }
    if (!dirty.current.size) return
    const t = setTimeout(flush, SAVE_DELAY)
    return () => clearTimeout(t)
  }, [ventures, ready, flush])

  // don't lose a pending edit when the tab is hidden or the user signs out
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => { document.removeEventListener('visibilitychange', onHide); flush() }
  }, [flush])

  useEffect(() => { if (venture) localStorage.setItem(LS_ACTIVE, venture.id) }, [venture?.id])

  const update = useCallback((patch) => {
    const id = venture?.id
    if (!id) return
    dirty.current.add(id)
    setVentures((all) => all.map((v) => (v.id === id ? { ...v, ...(typeof patch === 'function' ? patch(v) : patch), updatedAt: new Date().toISOString() } : v)))
  }, [venture?.id])

  const create = useCallback((v) => {
    markNew(v.id)
    setVentures((all) => [v, ...all])
    setActiveId(v.id)
    return v
  }, [])

  const remove = useCallback((id) => {
    dirty.current.delete(id)
    if (fresh.current.has(id)) fresh.current.delete(id)
    else if (remote.current) api(path(id), { method: 'DELETE' }).catch((e) => setSyncError(`Could not delete the idea (${e.message}). Reload and try again.`))
    const rest = latest.current.filter((v) => v.id !== id)
    const next = rest.length ? rest : sample()
    if (!rest.length) markNew(next[0].id)
    setVentures(next)
  }, [])

  // sliders feel instant: the heavy maths follows a deferred copy
  const deferred = useDeferredValue(venture)
  const results = useMemo(() => (deferred ? analyse(deferred, { runs: 2000 }) : null), [deferred])
  const stale = deferred !== venture

  const value = useMemo(() => ({ ventures, venture, results, stale, syncError, update, create, remove, setActive: setActiveId }),
    [ventures, venture, results, stale, syncError, update, create, remove])

  if (!ready) return <div className="grid min-h-screen place-items-center text-[13px] text-ink-3">Loading your ideas…</div>
  return (
    <Ctx.Provider value={value}>
      {syncError && <div role="status" className="fixed bottom-4 left-1/2 z-50 max-w-[560px] -translate-x-1/2 rounded-lg border border-rule bg-white px-4 py-2 text-[12.5px] text-warn shadow-sm">{syncError}</div>}
      {children}
    </Ctx.Provider>
  )
}

export const useVenture = () => useContext(Ctx)

/* ── formatting shared by every venture screen ── */
export const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`
export const lakh = (n) => {
  const a = Math.abs(n), s = n < 0 ? '−' : ''
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)} Cr`
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(1)}L`
  return `${s}₹${Math.round(a).toLocaleString('en-IN')}`
}
export const monthLabel = (m) => (m == null ? 'not within 3 years' : `month ${m}`)

/** Show an assumption value in its own unit. */
export function fmtValue(a, v) {
  if (a.unit === '%') return `${+(v * 100).toFixed(1)}%`
  if (a.unit === '₹') return lakh(v)
  if (a.unit === '×') return `${+v.toFixed(2)}×`
  return Math.round(v).toLocaleString('en-IN')
}
