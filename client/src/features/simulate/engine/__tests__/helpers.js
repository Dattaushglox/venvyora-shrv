import { readFileSync } from 'node:fs'
import { BusinessModel } from '../schema.js'
export const fixture = (n) => BusinessModel.parse(JSON.parse(readFileSync(new URL(`../fixtures/${n}.json`, import.meta.url), 'utf8')))
export const kitchen = () => fixture('chennai-cloud-kitchen')
export const d2c = () => fixture('millet-snacks-d2c')
const A = (key, v, unit = 'x') => ({ key, label: key, unit, low: v, likely: v, high: v, source: 'your_input' })
/** A model with every assumption pinned (low = likely = high), so a hand calculation is exact. */
export function handModel(over = {}) {
  return BusinessModel.parse({
    id: 'hand', template: 'local_b2c', name: 'Hand case', city: 'Chennai', cityTier: 1, currency: 'INR', horizonMonths: 6,
    capital: { founderCash: 100000, funding: [] },
    marketing: { monthlySpend: 20000, costPerVisitor: 10, source: 'your_input' },
    assumptions: [A('aov', 100, 'INR'), A('foodCostPct', 20, '%'), A('commission', 10, '%'), A('rent', 5000, 'INR'), A('staff', 5000, 'INR'), A('ordersPerCustomer', 1), A('conversion', 0.5, 'rate'), A('churn', 0, 'rate'), A('reachableMarket', 1000, 'customers')],
    capacity: { unitsPerDay: null, source: 'your_input' },
    bass: { p: Math.LN2, q: 0 }, // F(1) = 0.5, F(2) = 0.75, F(3) = 0.875
    panel: { status: 'ok', trialShare: 1 },
    ...over,
  })
}
export const setAssumption = (m, key, patch) => ({ ...m, assumptions: m.assumptions.map((a) => (a.key === key ? { ...a, ...patch } : a)) })
