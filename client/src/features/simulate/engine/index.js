/*
 * The engine's one entry point: analyse(model, opts) returns everything the screens need.
 * Plain JavaScript, no React: it runs in a Web Worker (worker.js) and in Node tests. No LLM anywhere. Seeded: the same model
 * and seed always give identical output. The model is validated first, so a model missing a required key is refused.
 */
import { BusinessModel } from './schema.js'
import { monteCarlo, SURVIVAL_MONTH } from './montecarlo.js'
import { attribute } from './attribution.js'
import { outcomeClass, ADVICE } from './classify.js'
import { tornado } from './sensitivity.js'
import { compareStrategies } from './strategies.js'
import { capitalNeeded } from './capital.js'
import { evidenceScore, testNext } from './bayes.js'
import { SCENARIOS } from './scenarios.js'
import { confidence, narrative, skew, unitEconomics } from './insight.js'

export { BusinessModel, monteCarlo, attribute, outcomeClass, tornado, compareStrategies, capitalNeeded, evidenceScore, testNext }

/** Everything except the raw per-run summaries, which stay inside the worker. */
const strip = ({ failed, medianActive, ...rest }) => rest

/**
 * @param opts { runs = 5000, seed = 7, shocks, scenario, policy, minProfit = 0,
 *               include = ['tornado', 'scenarios', 'strategies', 'capital'], tornadoRuns = 1000, capitalRuns = 1000 }
 * Pass include: [] for the fast path (slider drags): the main simulation, failure causes and class only.
 */
export function analyse(input, opts = {}) {
  // the outcome class is defined on survival through month 24, so a shorter horizon cannot flatter it: extend to 24 at least
  const parsed = BusinessModel.parse(input)
  const model = parsed.horizonMonths < SURVIVAL_MONTH ? { ...parsed, horizonMonths: SURVIVAL_MONTH } : parsed
  const { runs = 5000, seed = 7, shocks, scenario, policy, minProfit = 0, include = ['tornado', 'scenarios', 'strategies', 'capital'], tornadoRuns = 1000, capitalRuns = 1000 } = opts
  const want = (x) => include.includes(x)

  const mc = monteCarlo(model, { runs, seed, shocks, scenario, policy })
  const causes = attribute(mc.failed, mc.medianActive)
  const torn = want('tornado') ? tornado(model, { runs: tornadoRuns, seed, shocks, scenario, policy }) : []
  const evidence = want('tornado') ? evidenceScore(model, torn) : null
  const summary = strip(mc)

  const scenarios = want('scenarios')
    ? Object.fromEntries(Object.keys(SCENARIOS).map((id) => {
        const same = (scenario ?? model.scenario ?? 'base') === id && !policy
        const r = same ? mc : monteCarlo(model, { runs, seed, shocks, scenario: id, policy })
        return [id, { label: SCENARIOS[id].label, detail: SCENARIOS[id].detail, survival: r.survival, runwayP50: r.runway.p50, breakEvenP50: r.breakEven.p50, cashNeededP50: r.cashNeeded.p50, cash24: r.cash24 }]
      }))
    : null

  const cls = evidence === null ? null : outcomeClass({ survival: mc.survival, evidence, defaultAlive: mc.defaultAlive })
  const out = {
    summary,
    causes,
    mainRisk: causes.mainRisk,
    class: cls,
    advice: cls ? ADVICE[cls] : null,
    evidenceScore: evidence,
    tornado: torn,
    testNext: want('tornado') ? testNext(model, torn) : [],
    scenarios,
    strategies: want('strategies') ? compareStrategies(model, { runs, seed, shocks, scenario, minProfit }) : null,
    capitalNeeded: want('capital') ? capitalNeeded(model, { runs: capitalRuns, seed, shocks, scenario, policy }) : null,
    diagnostics: { unitEconomics: unitEconomics(model), skew: skew(summary) },
  }
  out.confidence = confidence(model, out)
  out.narrative = narrative(model, out)
  return out
}
