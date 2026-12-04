/*
 * Runs the agents. A fixed pipeline written as ordinary code:
 *
 *    four analysts, in parallel ──► judge (sees only their cleaned answers) ──► verdict capped by the engine
 *
 * `complete` is injected (the real one is completeJSON from lib/llm.js), so everything here runs in tests with no API key.
 */
import { ANALYSTS, PROMPT_VERSION, ROLES } from './roles.js'
import { ungrounded } from './grounding.js'
import { AgentError } from './validate.js'

/** Call one agent. Returns its cleaned answer plus what is needed to replay and audit it. */
export async function runAgent(id, input, { complete }) {
  const role = ROLES[id]
  if (!role) throw new AgentError(`Unknown agent "${id}".`, 404)
  const sent = role.input(input)
  const { data, meta } = await complete({ task: role.task, system: role.system, messages: [{ role: 'user', content: JSON.stringify(sent) }], maxTokens: role.maxTokens })
  const out = role.clean(data, input)
  return {
    out,
    meta: {
      agent: id,
      prompt_version: PROMPT_VERSION,
      provider: meta?.provider ?? null,
      model: meta?.model ?? null,
      ms: meta?.ms ?? null,
      // numbers the agent wrote that were not in the data it was given
      warnings: ungrounded(role.text(out).join(' '), sent).map((n) => `${n} is not in the simulation figures`),
    },
  }
}

/** The text a founder may see when something fails: never provider names, keys or raw responses. */
export function publicError(e) {
  if (e instanceof AgentError) return e.message
  return 'The AI provider did not answer. Check the API key in server/.env and try again.'
}

/**
 * The AI Council. Analysts that fail are reported and skipped; the judge still runs on whoever answered.
 * Returns the shape the Council screen already reads: { analysts, judge }, plus an audit list.
 */
export async function runCouncil(ctx, { complete, log = () => {} }) {
  const settled = await Promise.allSettled(ANALYSTS.map((id) => runAgent(id, ctx, { complete })))
  const analysts = {}
  const agents = []
  settled.forEach((r, i) => {
    const id = ANALYSTS[i]
    if (r.status === 'fulfilled') {
      analysts[id] = r.value.out
      agents.push({ ...r.value.meta, ok: true })
      log(r.value.meta)
    } else {
      console.warn(`[agents] ${id} failed:`, r.reason?.message)
      agents.push({ agent: id, ok: false, error: publicError(r.reason) })
    }
  })
  if (Object.keys(analysts).length === 0) throw new AgentError('No analyst produced a usable answer. Check the API key in server/.env.')

  let judge = null
  try {
    const summary = Object.fromEntries(Object.entries(analysts).map(([id, a]) => [id, { headline: a.headline, points: a.points }]))
    const r = await runAgent('judge', { ...ctx, analysts: summary }, { complete })
    judge = r.out
    agents.push({ ...r.meta, ok: true })
    log(r.meta)
  } catch (e) {
    console.warn('[agents] judge failed:', e.message)
    agents.push({ agent: 'judge', ok: false, error: publicError(e) })
  }

  return {
    analysts,
    judge,
    engine_verdict: ctx.engine_verdict,
    complete: ANALYSTS.every((id) => analysts[id]) && Boolean(judge), // the screen only swaps in a council with all five voices
    agents,
  }
}

/** The Model Builder. `req` is the validated founder request. */
export function runBuilder(req, { complete }) {
  return runAgent('builder', req, { complete })
}
