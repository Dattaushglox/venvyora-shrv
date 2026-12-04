/*
 * A shock changes assumptions from a given month onward (v2 plan, page 14). modifiersAt() folds every active shock and the
 * scenario into one set of multipliers for a month, so the monthly loop stays simple.
 */
import { scenarioOf } from './scenarios.js'

export const SHOCKS = {
  priceWar: { id: 'priceWar', label: 'Competitor price war', from: 6, detail: 'Price falls 15% (or to the cheapest rival) and churn rises 3 points from month 6', competitor: true },
  supplyCost: { id: 'supplyCost', label: 'Supply cost +30%', from: 4, detail: 'Variable cost x 1.3 from month 4' },
  fundingDelay: { id: 'fundingDelay', label: 'Funding delayed 6 months', from: 0, detail: 'Every funding month + 6' },
  adCosts: { id: 'adCosts', label: 'Ad costs double', from: 3, detail: 'Cost per visitor x 2 from month 3' },
  commissionRise: { id: 'commissionRise', label: 'Aggregator commission rises', from: 6, detail: 'Commission +5 points from month 6' },
  // two seasonal shocks the existing screens offer; each has a window (from, to)
  slump: { id: 'slump', label: 'Demand drops 30% for six months', from: 8, to: 13, detail: 'Months 8 to 13: units sold and new customers x 0.7' },
  festive: { id: 'festive', label: 'Festive season lifts demand 25%', from: 10, to: 11, detail: 'Months 10 and 11: units sold and new customers x 1.25' },
}

/** Price factor in a price war: -15% by default; if a rival price is known, match the cheapest rival, but never cut deeper than half. */
export function priceWarFactor(model, aov) {
  const rivals = (model.competitors ?? []).map((c) => c.price).filter((p) => p > 0)
  if (!rivals.length || !(aov > 0)) return 0.85
  return Math.min(0.85, Math.max(0.5, Math.min(...rivals) / aov))
}

export function modifiersAt(t, shockIds, scenarioId, { model, aov }) {
  const sc = scenarioOf(scenarioId)
  const on = (id) => shockIds.includes(id) && t >= SHOCKS[id].from && (SHOCKS[id].to === undefined || t <= SHOCKS[id].to)
  const season = (on('slump') ? 0.7 : 1) * (on('festive') ? 1.25 : 1)
  return {
    aovMult: on('priceWar') ? priceWarFactor(model, aov) : 1,
    churnAdd: on('priceWar') ? 0.03 : 0,
    varMult: (on('supplyCost') ? 1.3 : 1) * sc.supply,
    cpvMult: on('adCosts') ? 2 : 1,
    commissionAdd: on('commissionRise') ? 0.05 : 0,
    demandMult: sc.demand * season,
    unitsMult: season,
    cacMult: sc.cac,
  }
}

/** Months added to every funding date. */
export const fundingDelay = (shockIds, scenarioId) => (shockIds.includes('fundingDelay') ? 6 : 0) + scenarioOf(scenarioId).fundingDelay

/** Shocks that actually take effect inside the horizon. */
export const firedShocks = (shockIds, horizon) => shockIds.filter((id) => SHOCKS[id] && SHOCKS[id].from <= horizon)
