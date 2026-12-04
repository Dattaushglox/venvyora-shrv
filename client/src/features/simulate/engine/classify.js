/*
 * Outcome class (v2 plan, page 15). S = survival through month 24 as a fraction, E = Evidence Score 0 to 100.
 *   Fragile    S < 40%
 *   Unproven   S >= 40% and E < 40
 *   Viable     40% <= S <= 70% and E >= 40, or S > 70% and E >= 40 but not default alive
 *   Resilient  S > 70%, E >= 40 and default alive
 * Every (S, E, defaultAlive) maps to exactly one class. High survival built on guesses is Unproven, never Viable.
 */
export const CLASSES = ['Fragile', 'Unproven', 'Viable', 'Resilient']

export function outcomeClass({ survival, evidence, defaultAlive }) {
  if (survival < 0.4) return 'Fragile'
  if (evidence < 40) return 'Unproven'
  if (survival > 0.7 && defaultAlive) return 'Resilient'
  return 'Viable'
}

export const ADVICE = {
  Fragile: 'Fix the model before spending more.',
  Unproven: 'Could work; your key numbers are still guesses. Run the suggested tests.',
  Viable: 'Plan carefully; watch the top stress.',
  Resilient: 'Ready to build; keep testing the top assumption.',
}
