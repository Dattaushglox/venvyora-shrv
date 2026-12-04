/*
 * The investment committee's verdict rule (v2 plan, F10): never better than the engine's outcome class.
 *   Resilient -> Invest at most;  Viable or Unproven -> Test first at most;  Fragile -> Pass.
 * The judge may downgrade with a reason, never upgrade.
 */
export const VERDICTS = ['Pass', 'Test first', 'Invest']
export const MAX_VERDICT = { Fragile: 'Pass', Unproven: 'Test first', Viable: 'Test first', Resilient: 'Invest' }

export function capVerdict(modelVerdict, outcomeClass) {
  const max = MAX_VERDICT[outcomeClass]
  if (!max) throw new Error(`Unknown outcome class "${outcomeClass}"`)
  const m = VERDICTS.indexOf(modelVerdict)
  const verdict = m < 0 ? max : VERDICTS[Math.min(m, VERDICTS.indexOf(max))]
  return { verdict, max, capped: verdict !== modelVerdict }
}

import { sameModelFamily } from './model-metadata.js'

/**
 * True when two calls are known to come from the same model family (model-metadata.js decides the family).
 * Takes "provider" or "provider:model"; Gemini on AI Studio and Gemini on Vertex count as one family.
 * Unknown families are never "the same": use judgeIndependence() for the flag, which treats unknown as not independent.
 */
export const sameFamily = (a, b) => sameModelFamily(a, b)
