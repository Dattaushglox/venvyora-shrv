/*
 * F2 · the AI Council. Four analysts run in parallel; each has one persona, a fixed JSON answer and one forcing question.
 * An analyst that fails twice is skipped with a visible note and the others still answer. Output matches the v2 BusinessModel
 * contract: `council` (with a status per agent) and `competitors`. Everything here is an AI guess, never a fact.
 */
import { COUNCIL } from './agents.js'
import { audienceLibrary } from './audiences.js'
import { callAgent, publicError } from './run.js'
import { AgentError } from './validate.js'

const KEY = { executioner: 'executioner', customer: 'customer', positioning: 'positioning', pricing: 'pricing' }

export async function runCouncil(ctx, template, { complete, log = () => {} }) {
  const withLibrary = { ...ctx, library: audienceLibrary(template).map(({ id, name }) => ({ id, name })) }
  const settled = await Promise.allSettled(COUNCIL.map((def) => callAgent(def, withLibrary, { complete })))

  const council = { status: {} }
  const cards = []
  const agents = []
  settled.forEach((r, i) => {
    const def = COUNCIL[i]
    if (r.status === 'fulfilled') {
      council[KEY[def.id]] = r.value.out
      council.status[def.id] = 'ok'
      cards.push({ id: def.id, name: def.name, status: 'ok', verdict: r.value.out.verdict, finding: r.value.out.finding, tag: 'AI guess, please confirm' })
      agents.push({ ...r.value.meta, ok: true })
      log(r.value.meta)
    } else {
      console.warn(`[model] ${def.id} skipped:`, r.reason?.message)
      council.status[def.id] = 'skipped'
      cards.push({ id: def.id, name: def.name, status: 'skipped', note: publicError(r.reason) })
      agents.push({ agent: def.id, ok: false, error: publicError(r.reason) })
    }
  })
  if (!Object.values(council.status).includes('ok')) throw new AgentError('The council could not answer. Check the API key in server/.env and try again.')

  return { council, competitors: council.positioning?.competitors ?? [], cards, agents, complete: Object.values(council.status).every((s) => s === 'ok') }
}
