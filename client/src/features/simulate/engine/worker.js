/*
 * Web Worker wrapper: takes { id, model, opts }, posts back { id, ok, result } with the summary only, never raw runs.
 * handle() is the same logic without the worker plumbing, so Node tests can call it. Debounce slider calls about 100 ms.
 *   const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
 *   w.postMessage({ id: 1, model, opts: { include: [] } })
 */
import { analyse } from './index.js'

export function handle(msg) {
  try {
    return { id: msg?.id ?? null, ok: true, result: analyse(msg.model, msg.opts) }
  } catch (e) {
    return { id: msg?.id ?? null, ok: false, error: e?.issues ? e.issues.map((i) => i.message).join('; ') : String(e?.message ?? e) }
  }
}

if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined' && typeof process === 'undefined') {
  self.onmessage = (e) => self.postMessage(handle(e.data))
}
