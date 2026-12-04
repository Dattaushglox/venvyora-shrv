import { createContext, useCallback, useContext, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { analyse } from './sim/engine.js'
import { TEMPLATES, fromTemplate } from './sim/templates.js'

/*
 * One place that owns the founder's ideas ("ventures") and the current simulation.
 *   ventures   every idea in this browser (Supabase table `ventures` comes later, same shape)
 *   venture    the one being worked on
 *   results    analyse(venture): Monte Carlo + scenarios + sensitivity + Evidence Score
 * Any screen: const { venture, results, update } = useVenture()
 */
const Ctx = createContext(null)
const LS = 'vy.ventures'
const LS_ACTIVE = 'vy.venture.active'

function load() {
  try {
    const list = JSON.parse(localStorage.getItem(LS) || 'null')
    if (Array.isArray(list) && list.length) return list
  } catch { /* fall through to the sample */ }
  return [fromTemplate(TEMPLATES[0])]
}

export function VentureProvider({ children }) {
  const [ventures, setVentures] = useState(load)
  const [activeId, setActiveId] = useState(() => localStorage.getItem(LS_ACTIVE) || null)
  const venture = ventures.find((v) => v.id === activeId) || ventures[0] || null

  useEffect(() => { localStorage.setItem(LS, JSON.stringify(ventures)) }, [ventures])
  useEffect(() => { if (venture) localStorage.setItem(LS_ACTIVE, venture.id) }, [venture?.id])

  const update = useCallback((patch) => {
    setVentures((all) => all.map((v) => (v.id === (venture?.id) ? { ...v, ...(typeof patch === 'function' ? patch(v) : patch), updatedAt: new Date().toISOString() } : v)))
  }, [venture?.id])

  const create = useCallback((v) => { setVentures((all) => [v, ...all]); setActiveId(v.id); return v }, [])
  const remove = useCallback((id) => setVentures((all) => { const next = all.filter((v) => v.id !== id); return next.length ? next : [fromTemplate(TEMPLATES[0])] }), [])

  // sliders feel instant: the heavy maths follows a deferred copy
  const deferred = useDeferredValue(venture)
  const results = useMemo(() => (deferred ? analyse(deferred, { runs: 2000 }) : null), [deferred])
  const stale = deferred !== venture

  const value = useMemo(() => ({ ventures, venture, results, stale, update, create, remove, setActive: setActiveId }),
    [ventures, venture, results, stale, update, create, remove])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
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
