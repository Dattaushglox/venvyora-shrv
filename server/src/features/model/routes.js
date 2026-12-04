/*
 * Which model serves which agent: LLM router routes for this feature (server/src/lib/llm.js), Vertex AI first.
 * Each default is used only when server/.env does not set LLM_ROUTE_<NAME>. Providers with no credentials are
 * skipped by the router, so the later entries keep the app working for anyone without Google Cloud access.
 *
 *   council      Model Builder + the four analysts   Gemini on Vertex, Mumbai first, then the global endpoint
 *   committee    the investment-committee judge      Claude on Vertex: a different family from the council, so it is
 *                                                    not grading its own work. A Gemini fallback is flagged on the memo.
 *   panel        customer-panel interviews (~40)     Gemini on Vertex (many small calls)
 *   experiments  experiment ideas                    Gemini on Vertex
 *
 * "vertex" / "vertex-claude" need the core change on branch core/vertex-provider; until it is merged the router does
 * not know them and simply skips to the next entry. "|global" picks Vertex's global endpoint for that one entry.
 * Model ids and regions change: check Model Garden and set the routes in server/.env if a default is not offered.
 */
const GEMINI_VERTEX = 'vertex:google/gemini-3.6-flash,vertex:google/gemini-3.6-flash|global'

export const ROUTE_DEFAULTS = {
  COUNCIL: `${GEMINI_VERTEX},gemini:gemini-3.6-flash,anthropic:claude-sonnet-5-5`,
  COMMITTEE: 'vertex-claude:claude-sonnet-5-5,anthropic:claude-sonnet-5-5,groq:llama-3.3-70b-versatile,vertex:google/gemini-3.6-flash|global,gemini:gemini-3.6-flash',
  PANEL: `${GEMINI_VERTEX},groq:llama-3.3-70b-versatile,gemini:gemini-3.6-flash`,
  EXPERIMENTS: `${GEMINI_VERTEX},groq:llama-3.3-70b-versatile,gemini:gemini-3.6-flash`,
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
