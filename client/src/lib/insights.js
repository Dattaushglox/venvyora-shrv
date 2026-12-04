// Pure functions that turn transactions into the figures every screen (and the LLM) uses.
// Keeping these deterministic means the AI only ever *explains* numbers — it never makes them up.

export const inr = (n, { sign = false, compact = false } = {}) => {
  const a = Math.abs(n)
  const s = compact && a >= 1e5 ? `₹${(a / 1e5).toFixed(a >= 1e6 ? 1 : 2)}L` : `₹${Math.round(a).toLocaleString('en-IN')}`
  return (n < 0 ? '−' : sign ? '+' : '') + s
}

export function summarize(tx) {
  if (!tx?.length) return null
  const sorted = [...tx].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))
  const inflow = tx.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
  const outflow = -tx.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0)

  const byCat = {}
  tx.filter((t) => t.amount < 0).forEach((t) => (byCat[t.category || 'Other'] = (byCat[t.category || 'Other'] || 0) - t.amount))
  const categories = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([name, amount]) => ({ name, amount: Math.round(amount), share: amount / outflow }))

  const byMonth = {}
  tx.forEach((t) => {
    const m = t.date.slice(0, 7)
    byMonth[m] ||= { month: m, in: 0, out: 0 }
    if (t.amount > 0) byMonth[m].in += t.amount; else byMonth[m].out -= t.amount
  })
  const months = Object.values(byMonth).sort((a, b) => a.month.localeCompare(b.month)).map((m) => ({ ...m, in: Math.round(m.in), out: Math.round(m.out), net: Math.round(m.in - m.out) }))

  const byPayee = {}
  tx.filter((t) => t.amount < 0).forEach((t) => {
    const p = t.payee || t.merchant
    byPayee[p] ||= { payee: p, amount: 0, count: 0 }
    byPayee[p].amount -= t.amount; byPayee[p].count++
  })
  const payees = Object.values(byPayee).sort((a, b) => b.amount - a.amount).slice(0, 8).map((p) => ({ ...p, amount: Math.round(p.amount) }))

  // biggest money first, so a ₹99,000 transfer never hides behind five ₹1 card tests
  const flagged = tx.filter((t) => t.status === 'flagged').sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || (b.score || 0) - (a.score || 0))
  const savingsRate = inflow ? (inflow - outflow) / inflow : 0

  return {
    count: tx.length,
    from: sorted[0].date,
    to: sorted.at(-1).date,
    inflow: Math.round(inflow),
    outflow: Math.round(outflow),
    net: Math.round(inflow - outflow),
    savingsRate,
    categories,
    months,
    payees,
    flagged,
    lowConfidence: tx.filter((t) => (t.confidence ?? 1) < 0.6).length,
  }
}

/** Compact, token-cheap context for the LLM. Figures only — the model must not invent any. */
export function llmContext(tx) {
  const s = summarize(tx)
  if (!s) return null
  return {
    period: `${s.from} to ${s.to}`,
    transactions: s.count,
    total_in: s.inflow,
    total_out: s.outflow,
    net: s.net,
    savings_rate_pct: Math.round(s.savingsRate * 100),
    spend_by_category: Object.fromEntries(s.categories.map((c) => [c.name, c.amount])),
    by_month: s.months,
    top_payees: s.payees.map((p) => ({ payee: p.payee, amount: p.amount, payments: p.count })),
    flagged: s.flagged.slice(0, 12).map((f) => ({ date: f.date, time: f.time, payee: f.payee, amount: f.amount, reasons: f.reasons })),
    recent: [...tx].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 25).map((t) => ({ d: t.date, p: t.payee, a: t.amount, c: t.category })),
  }
}

export const monthLabel = (ym) => new Date(ym + '-01').toLocaleDateString('en-IN', { month: 'short' })
export const dateLabel = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
