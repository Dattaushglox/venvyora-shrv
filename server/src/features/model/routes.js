/*
 * Which model serves which agent: LLM router routes for this feature (server/src/lib/llm.js).
 * Every agent runs on Gemini through Vertex AI (Mumbai first, then Vertex's global endpoint, then the Gemini API with an
 * AI Studio key). The agents differ by ROLE, not by model: each has its own fixed system prompt, forcing question and
 * JSON shape in prompts.js. The judge's independence comes from its role (check receipts, never score quality) and from
 * the verdict cap enforced in code, not from a different model family.
 *
 *   council      Model Builder + the four analysts
 *   committee    the investment-committee judge
 *   panel        customer-panel interviews (~40 small calls)
 *   experiments  experiment ideas
 *
 * Each default is used only when server/.env does not set LLM_ROUTE_<NAME>. "vertex" needs the core change on branch
 * core/vertex-provider; until it is merged the router skips it and the Gemini API entry answers.
 * gemini-3.5-flash is what project 584426958079 can use today (3.6 Flash answered 404 there, Dec 2026).
 */
const GEMINI = 'vertex:google/gemini-3.5-flash,vertex:google/gemini-3.5-flash|global,gemini:gemini-3.6-flash'

export const ROUTE_DEFAULTS = {
  COUNCIL: GEMINI,
  COMMITTEE: GEMINI,
  PANEL: GEMINI,
  EXPERIMENTS: GEMINI,
}
for (const [name, route] of Object.entries(ROUTE_DEFAULTS)) process.env[`LLM_ROUTE_${name}`] ??= route

/**
 * The model family behind a "provider" or "provider:model" string. The model name decides when it is known, so
 * Gemini through AI Studio and Gemini through Vertex are the same family, and Llama on Groq is not Google.
 */
export function familyOf(spec) {
  if (!spec) return null
  const i = spec.indexOf(':')
  const provider = (i < 0 ? spec : spec.slice(0, i)).toLowerCase()
  const model = (i < 0 ? '' : spec.slice(i + 1)).toLowerCase()
  if (/gemini|gemma/.test(model)) return 'google'
  if (/claude/.test(model)) return 'anthropic'
  if (/llama/.test(model)) return 'meta'
  if (/gpt|o\d/.test(model)) return 'openai'
  return { gemini: 'google', vertex: 'google', anthropic: 'anthropic', 'vertex-claude': 'anthropic', openai: 'openai' }[provider] ?? provider
}
