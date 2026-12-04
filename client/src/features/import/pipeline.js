import { api } from '@/lib/api.js'
import * as local from '@/lib/localml.js'

/*
 * Statement import, step by step. Each step tries the real service first and
 * falls back to the in-browser version, and reports which engine did the work —
 * the Import screen shows this live (judges like seeing the pipeline).
 */
export const STEPS = [
  { key: 'parse', label: 'Read the statement' },
  { key: 'categorize', label: 'Categorise every row' },
  { key: 'refine', label: 'Ask AI about unclear rows' },
  { key: 'detect', label: 'Look for anything unusual' },
  { key: 'save', label: 'Save to your account' },
]

const BASE = import.meta.env.VITE_API_URL || ''

async function timed(fn) {
  const t0 = performance.now()
  const out = await fn()
  return [out, Math.round(performance.now() - t0)]
}

export async function runImport(file, { onStep, save }) {
  const step = (key, patch) => onStep(key, patch)
  let rows

  // 1 · parse
  step('parse', { state: 'running' })
  try {
    const [res, ms] = await timed(async () => {
      const fd = new FormData()
      fd.append('file', file)
      const r = await fetch(`${BASE}/api/ml/upload/parse-csv`, { method: 'POST', body: fd })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText)
      return r.json()
    })
    rows = res.transactions
    step('parse', { state: 'done', engine: 'ML service', ms, detail: `${rows.length} rows` })
  } catch {
    const [res, ms] = await timed(async () => local.parseCSV(await file.text()))
    rows = res
    step('parse', { state: 'done', engine: 'In browser', ms, detail: `${rows.length} rows` })
  }
  if (!rows.length) throw new Error('No transactions found in that file.')

  // 2 · categorize (rules)
  step('categorize', { state: 'running' })
  let cats
  try {
    const [res, ms] = await timed(() => api('/ml/categorize', { method: 'POST', body: { transactions: rows } }))
    cats = res.items
    step('categorize', { state: 'done', engine: 'ML service', ms })
  } catch {
    const [res, ms] = await timed(async () => local.categorize(rows))
    cats = res
    step('categorize', { state: 'done', engine: 'In browser', ms })
  }
  const byId = Object.fromEntries(cats.map((c) => [c.id, c]))
  rows = rows.map((r) => ({ ...r, category: byId[r.id]?.category, confidence: byId[r.id]?.confidence }))
  const unclear = rows.filter((r) => r.confidence < 0.6)
  step('categorize', { detail: `${rows.length - unclear.length} confident · ${unclear.length} unclear` })

  // 3 · refine unclear rows with the LLM (optional)
  if (!unclear.length) step('refine', { state: 'skipped', detail: 'Nothing unclear' })
  else {
    step('refine', { state: 'running' })
    try {
      const batch = unclear.slice(0, 60).map((r) => ({ id: r.id, narration: r.merchant, amount: r.amount }))
      const [res, ms] = await timed(() => api('/ai/structured', { method: 'POST', body: { prompt: 'categorize', input: batch } }))
      let fixed = 0
      const better = Object.fromEntries((res.data.items || []).map((i) => [i.id, i]))
      rows = rows.map((r) => {
        const b = better[r.id]
        // only accept a real answer: a known, specific category that the model is surer about than the rule was
        if (b && local.CATEGORIES.includes(b.category) && (b.category !== 'Other' || r.category === 'Other') && (b.confidence ?? 0) > (r.confidence ?? 0)) { fixed++; return { ...r, category: b.category, confidence: b.confidence } }
        return r
      })
      step('refine', { state: 'done', engine: `${res.provider} · ${res.model}`, ms, detail: `${fixed} of ${batch.length} improved` })
    } catch (e) {
      step('refine', { state: 'skipped', detail: 'AI not configured — kept rule-based labels' })
    }
  }

  // 4 · anomalies
  step('detect', { state: 'running' })
  let flagged
  try {
    const [res, ms] = await timed(() => api('/ml/anomaly', { method: 'POST', body: { transactions: rows } }))
    flagged = res.flagged
    step('detect', { state: 'done', engine: 'ML service · rules + isolation forest', ms })
  } catch {
    const [res, ms] = await timed(async () => local.detect(rows))
    flagged = res.flagged
    step('detect', { state: 'done', engine: 'In browser · rules', ms })
  }
  const fl = Object.fromEntries(flagged.map((f) => [f.id, f]))
  rows = rows.map((r) => (fl[r.id] ? { ...r, status: 'flagged', reasons: fl[r.id].reasons, score: fl[r.id].score } : { ...r, status: 'cleared', reasons: [] }))
  step('detect', { detail: `${flagged.length} flagged for review` })

  // 5 · save
  step('save', { state: 'running' })
  const [, ms] = await timed(() => save(rows.map((r) => ({ ...r, source: file.name }))))
  step('save', { state: 'done', ms, detail: `${rows.length} rows saved` })

  return rows
}
