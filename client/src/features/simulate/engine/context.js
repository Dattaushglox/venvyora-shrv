/*
 * The grounding JSON the server's decision engine and confidence report expect (server/src/features/model: cleanContext).
 * Engine assumptions are sent as they are, plus the catalog keys the server's unit-economics check reads (price, unitCost,
 * platformFee, ordersPerCustomer, cac, churn, marketSize), derived from the same numbers. Source tags pass through unchanged.
 */
import { economics, likelyValues, valuesOf } from './economics.js'

const r2 = (x) => Math.round(x * 100) / 100

export function aiContext(model, a, { strategies, failureCauses } = {}) {
  const s = a.summary
  const v = likelyValues(model)
  const eco = economics(v, model.template)
  const hi = valuesOf(model, Object.fromEntries(model.assumptions.map((x) => [x.key, x.high])))
  const lo = valuesOf(model, Object.fromEntries(model.assumptions.map((x) => [x.key, x.low])))
  const src = (k) => model.assumptions.find((x) => x.key === k)?.source ?? 'ai_guess'
  const cac = (c) => model.marketing.costPerVisitor / c
  const derived = [
    { key: 'price', label: 'Price', unit: 'INR', low: lo.aov, likely: v.aov, high: hi.aov, source: src('aov') },
    { key: 'unitCost', label: 'Cost per unit', unit: 'INR', low: economics(lo, model.template).variable, likely: eco.variable, high: economics(hi, model.template).variable, source: src('foodCostPct') },
    { key: 'platformFee', label: 'Platform and payment fees', unit: 'fraction', low: lo.commission ?? 0, likely: eco.commission, high: hi.commission ?? 0, source: src('commission') },
    { key: 'cac', label: 'Cost to win a customer', unit: 'INR', low: cac(hi.conversion), likely: cac(v.conversion), high: cac(lo.conversion), source: src('conversion') },
    { key: 'marketSize', label: 'Reachable customers', unit: 'customers', low: lo.reachableMarket, likely: v.reachableMarket, high: hi.reachableMarket, source: src('reachableMarket') },
  ].filter((x) => [x.low, x.likely, x.high].every(Number.isFinite))
  const own = model.assumptions.map((x) => ({ key: x.key, label: x.label, unit: x.unit, low: x.low, likely: x.likely, high: x.high, source: x.source }))
  const total = (a.tornado ?? []).reduce((t, x) => t + x.swing, 0)
  const bySc = (id) => a.scenarios?.[id]

  return {
    idea: { name: model.name, city: model.city, type: model.template, pitch: model.name, unit: 'order' },
    decisions: { price_multiplier: 1, marketing_per_month_inr: model.marketing.monthlySpend, capital_inr: model.capital.founderCash, shocks_on: model.shocks },
    assumptions: [...own.filter((x) => !derived.some((d) => d.key === x.key)), ...derived.map((x) => ({ ...x, low: r2(x.low), likely: r2(x.likely), high: r2(x.high) }))].slice(0, 40),
    results: {
      runs: s.runs,
      survival_24m: r2(s.survival),
      survival_3y: r2(s.survivalCurve[s.survivalCurve.length - 1]), // survival through the last modelled month
      break_even_by_month_18: r2(s.breakEven.distribution.slice(0, 18).reduce((t, d) => t + d.share, 0)),
      runs_out_in_year_1: r2(1 - s.survivalCurve[11]),
      median_break_even_month: s.breakEven.p50,
      capacity_bottleneck_share: r2(s.bottlenecks.capacity),
      capacity_bottleneck_first_month: s.bottlenecks.medianMonth.capacity,
      cash_month_36_inr: { p10: Math.round(s.bands.cash.at(-1).p10), median: Math.round(s.bands.cash.at(-1).p50), p90: Math.round(s.bands.cash.at(-1).p90) },
      scenarios: ['downturn', 'base', 'boom'].filter(bySc).map((id) => ({ name: id === 'base' ? 'Realistic' : id, cash_out_month: bySc(id).runway.p50 > s.horizonMonths ? null : bySc(id).runway.p50, break_even_month: bySc(id).breakEven.p50, lowest_cash_inr: Math.round(-bySc(id).cashNeeded.p50) })),
      what_drives_outcome: (a.tornado ?? []).slice(0, 5).map((t) => ({ assumption: t.label, share: total ? r2(t.swing / total) : 0 })),
      evidence_score_pct: Math.round(a.evidenceScore ?? 0),
    },
    competitors: (model.competitors ?? []).map((c) => ({ name: c.name, note: c.weakness ?? '' })),
    strategies: (strategies ?? a.strategies?.rows ?? []).map((r) => ({ name: r.label, survival: r.survival })),
    failure_causes: failureCauses ?? Object.entries(a.causes?.causes ?? {}).map(([key, share]) => ({ key, label: key === 'cash' ? 'Cash ran out' : key === 'demand' ? 'Not enough customers' : 'Outcompeted', share: r2(share) })),
    outcome_class: a.class,
  }
}
