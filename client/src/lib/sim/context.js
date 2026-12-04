// The compact JSON every AI call is grounded in. The AI explains these figures; it never makes new ones.
const r0 = (x) => Math.round(x)
const r2 = (x) => Math.round(x * 100) / 100

export function aiContext(venture, results) {
  const { mc, scenarios, sens, evidence } = results
  return {
    idea: { name: venture.name, city: venture.city, type: venture.kind, pitch: venture.oneLiner, unit: venture.unit },
    decisions: { price_multiplier: venture.levers.priceMult, marketing_per_month_inr: venture.levers.marketing, capital_inr: venture.levers.capital, shocks_on: venture.shocks },
    assumptions: venture.assumptions.map((a) => ({ key: a.key, label: a.label, unit: a.unit, low: a.low, likely: a.likely, high: a.high, source: a.source })),
    results: {
      runs: mc.runs,
      survival_3y: r2(mc.survival),
      break_even_by_month_18: r2(mc.breakEven18),
      runs_out_in_year_1: r2(mc.dead12),
      median_break_even_month: mc.medianBreakEven,
      median_month_cash_runs_out: mc.medianDeath,
      capacity_bottleneck_share: r2(mc.bottleneck.share),
      capacity_bottleneck_first_month: mc.bottleneck.firstMonth,
      cash_month_36_inr: { p10: r0(mc.months[35].p10), median: r0(mc.months[35].p50), p90: r0(mc.months[35].p90) },
      scenarios: scenarios.map((s) => ({ name: s.label, cash_out_month: s.dead, break_even_month: s.breakEven, lowest_cash_inr: r0(s.minCash) })),
      what_drives_outcome: sens.rows.slice(0, 5).map((s) => ({ assumption: s.label, share: r2(s.share) })),
      evidence_score_pct: evidence,
    },
    competitors: venture.competitors,
  }
}
