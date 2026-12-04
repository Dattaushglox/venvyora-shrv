/*
 * validated(schema, fn): one Express handler per endpoint, with the request and the response both checked by Zod.
 *
 *   schema   { input, output }: Zod schemas from contract.js
 *   fn       async (input, req) => ({ data, meta? }), given the parsed request. It owns its AI fallback, so it only
 *            throws for a bad request (AgentError 400) or a bug.
 *
 *   bad request (Zod or AgentError 400)   -> 400 { error: "<field>: <problem>" }
 *   data that breaks the output schema    -> 500, logged on the server with the exact problem. This is our bug, never
 *                                            the founder's, and it stops undeclared fields from reaching the browser.
 *   anything else thrown                  -> its status (or 500) with a plain message, never provider detail
 */
import { ZodError } from 'zod'
import { issuesOf } from './schemas.js'
import { AgentError } from './validate.js'

const firstIssue = (e) => {
  const i = e.issues[0]
  const where = i.path.filter((p) => typeof p === 'string').join('.')
  return where ? `${where}: ${i.message}` : i.message
}

export function validated({ input, output }, fn) {
  return async (req, res) => {
    let parsed
    try {
      parsed = input.parse(req.body ?? {})
    } catch (e) {
      if (e instanceof ZodError) return res.status(400).json({ error: firstIssue(e) })
      if (e instanceof AgentError) return res.status(e.status).json({ error: e.message })
      console.error('[model] request check failed:', e)
      return res.status(500).json({ error: 'Server error while reading the request.' })
    }

    let result
    try {
      result = await fn(parsed, req)
    } catch (e) {
      if (e instanceof AgentError) return res.status(e.status).json({ error: e.message })
      console.error('[model]', e)
      return res.status(500).json({ error: 'Server error. Try again; if it repeats, report it.' })
    }

    const checked = output.safeParse(result.data)
    if (!checked.success) {
      console.error(`[model] ${req.path} response broke its contract: ${issuesOf(checked.error)}`)
      return res.status(500).json({ error: 'The server built an answer that does not match its contract. This is a bug: please report it.' })
    }
    res.json(result.meta ? { data: checked.data, meta: result.meta } : { data: checked.data })
  }
}
