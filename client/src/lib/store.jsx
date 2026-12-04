import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { isDemo } from './supabase.js'
import { api } from './api.js'

/*
 * One place that owns the user's transactions.
 *   Demo mode  → localStorage (per browser)
 *   Supabase   → /api/data/transactions (RLS: only this user's rows)
 * Row shape used everywhere in the client:
 *   { id, date, time, merchant, payee, category, confidence, amount, status, reasons[], score, source }
 */
const Ctx = createContext(null)
const LS = 'vy.tx'

const toDb = (t) => ({
  date: t.date, txn_time: t.time || null, merchant: t.merchant, payee: t.payee, category: t.category,
  ai_category_confidence: t.confidence ?? null, amount: t.amount, status: t.status || 'cleared',
  anomaly_score: t.score ?? null, flag_reasons: t.reasons?.length ? t.reasons : null,
  metadata: { source: t.source || 'import', ...(t.extra || {}) },
})
const fromDb = (r) => ({
  id: r.id, date: r.date, time: r.txn_time?.slice(0, 5) || null, merchant: r.merchant, payee: r.payee,
  category: r.category, confidence: r.ai_category_confidence, amount: Number(r.amount), status: r.status,
  reasons: r.flag_reasons || [], score: r.anomaly_score, source: r.metadata?.source,
})

export function TxProvider({ children }) {
  const [tx, setTx] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    try {
      if (isDemo) setTx(JSON.parse(localStorage.getItem(LS) || '[]'))
      else setTx((await api('/data/transactions?limit=5000&order=date')).map(fromDb))
    } catch (e) { setError(e.message) }
    setLoading(false)
  }, [])
  useEffect(() => { refresh() }, [refresh])

  const persistLocal = (rows) => { localStorage.setItem(LS, JSON.stringify(rows)); setTx(rows) }

  /** Replace everything (a fresh statement import). */
  const replaceAll = useCallback(async (rows) => {
    if (isDemo) return persistLocal(rows.map((r, i) => ({ ...r, id: r.id ?? i + 1 })))
    await api('/data/transactions', { method: 'DELETE' })
    for (let i = 0; i < rows.length; i += 500) await api('/data/transactions', { method: 'POST', body: rows.slice(i, i + 500).map(toDb) })
    await refresh()
  }, [refresh])

  const add = useCallback(async (row) => {
    if (isDemo) {
      const all = JSON.parse(localStorage.getItem(LS) || '[]')
      const id = Math.max(0, ...all.map((r) => Number(r.id) || 0)) + 1
      return persistLocal([...all, { ...row, id }])
    }
    await api('/data/transactions', { method: 'POST', body: toDb(row) })
    await refresh()
  }, [refresh])

  const clear = useCallback(async () => {
    if (isDemo) return persistLocal([])
    await api('/data/transactions', { method: 'DELETE' })
    await refresh()
  }, [refresh])

  const value = useMemo(() => ({ tx, loading, error, refresh, replaceAll, add, clear }), [tx, loading, error, refresh, replaceAll, add, clear])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useTx = () => useContext(Ctx)
