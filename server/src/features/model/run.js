/*
 * Calls one agent: fixed system prompt + the data as JSON, a Zod check on the answer, one retry with the problem
 * spelled out, then the agent is skipped (AgentError) instead of guessing. `complete` is injected (the real one is
 * completeJSON from lib/llm.js), so everything here runs in tests with no API key.
 */
import { AgentError } from './validate.js'
import { issuesOf } from './schemas.js'
import { ungrounded } from './grounding.js'

export const PROMPT_VERSION = 'model-v2.2'

export async function callAgent(def, ctx, { complete }) {
  const sent = def.input(ctx)
  let messages = [{ role: 'user', content: JSON.stringify(sent) }]
  let problem = 'The AI did not return a usable answer.'
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, meta } = await complete({ task: def.task, system: def.system, messages, maxTokens: def.maxTokens, temperature: def.temperature ?? 0.2 })
    const parsed = def.schema.safeParse(data)
    let reason = parsed.success ? null : `the JSON did not match the required shape (${issuesOf(parsed.error)})`
    if (parsed.success) {
      try {
        const out = def.normalize(parsed.data, ctx)
        return {
          out,
          meta: {
            agent: def.id,
            prompt_version: PROMPT_VERSION,
            provider: meta?.provider ?? null,
            model: meta?.model ?? null,
            ms: meta?.ms ?? null,
            retried: attempt > 0,
            // numbers the agent wrote that were not in the data it was given
            warnings: ungrounded(def.text(out).join(' '), sent).map((n) => `${n} is not in the simulation figures`),
          },
        }
      } catch (e) {
        if (!(e instanceof AgentError)) throw e
        reason = e.message
      }
    }
    problem = reason
    messages = [
      ...messages,
      { role: 'assistant', content: JSON.stringify(data) },
      { role: 'user', content: `That reply was rejected: ${reason}. Reply again with ONLY the corrected JSON object.` },
    ]
  }
  throw new AgentError(`${def.name} skipped: ${problem}`)
}

/** The text a founder may see when something fails: never provider names, keys or raw responses. */
export function publicError(e) {
  return e instanceof AgentError ? e.message : 'The AI provider did not answer. Check the API key in server/.env and try again.'
}
