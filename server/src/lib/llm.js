/**
 * ─────────────────────────────────────────────────────────────
 *  LLM ROUTER — one function to call any model, with fallback.
 * ─────────────────────────────────────────────────────────────
 *  • Groq, Gemini, OpenAI, OpenRouter, Ollama → all OpenAI-compatible, one code path.
 *  • Anthropic → native Messages API.
 *  • A "task" (chat | reason | json | fast) maps to an ORDERED list of provider:model.
 *    If a provider has no key, it's skipped. If a call fails or times out, the next one is tried.
 *  • Change routes from .env without touching code:
 *      LLM_ROUTE_CHAT=groq:llama-3.3-70b-versatile,gemini:gemini-3.6-flash
 *
 *  Usage:
 *    const { text, provider, model } = await complete({ task: 'chat', messages })
 *    const obj = await completeJSON({ task: 'json', system, messages })   // parsed object
 *    for await (const tok of stream({ task: 'chat', messages })) res.write(tok)
 *
 *  Images: put a content array in a message —
 *    { role: 'user', content: [{ type: 'text', text: '…' }, { type: 'image', mime: 'image/png', data: '<base64>' }] }
 *  It is converted to each provider's format automatically. Use task 'vision'.
 */

const PROVIDERS = {
  groq:       { kind: 'openai', base: 'https://api.groq.com/openai/v1', key: () => process.env.GROQ_API_KEY },
  gemini:     { kind: 'openai', base: 'https://generativelanguage.googleapis.com/v1beta/openai', key: () => process.env.GEMINI_API_KEY },
  openai:     { kind: 'openai', base: 'https://api.openai.com/v1', key: () => process.env.OPENAI_API_KEY },
  openrouter: { kind: 'openai', base: 'https://openrouter.ai/api/v1', key: () => process.env.OPENROUTER_API_KEY },
  ollama:     { kind: 'openai', base: (process.env.OLLAMA_URL || 'http://localhost:11434') + '/v1', key: () => (process.env.OLLAMA_ENABLED === 'true' ? 'ollama' : null) },
  anthropic:  { kind: 'anthropic', base: 'https://api.anthropic.com/v1', key: () => process.env.ANTHROPIC_API_KEY },
}

// Defaults: free/fast first (Groq, Gemini), paid last. Model IDs change often —
// verify on each provider's models page the morning of, and override in .env.
const DEFAULT_ROUTES = {
  fast:   'groq:llama-3.3-70b-versatile,gemini:gemini-3.6-flash',
  chat:   'groq:llama-3.3-70b-versatile,gemini:gemini-3.6-flash,openrouter:openrouter/auto',
  reason: 'gemini:gemini-3.6-flash,anthropic:claude-sonnet-5-5,groq:openai/gpt-oss-120b',
  json:   'gemini:gemini-3.6-flash,groq:llama-3.3-70b-versatile',
  vision: 'gemini:gemini-3.6-flash,anthropic:claude-sonnet-5-5', // must accept image input
}

const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 30000)

export function getRoute(task = 'chat') {
  const raw = process.env[`LLM_ROUTE_${task.toUpperCase()}`] || DEFAULT_ROUTES[task] || DEFAULT_ROUTES.chat
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf(':')
      return { provider: s.slice(0, i), model: s.slice(i + 1) }
    })
    .filter(({ provider }) => PROVIDERS[provider]?.key())
}

export function availableProviders() {
  return Object.entries(PROVIDERS).map(([name, p]) => ({ name, enabled: Boolean(p.key()) }))
}

// ── request builders ────────────────────────────────────────
// Neutral content parts → provider format
function toOpenAIContent(c) {
  if (!Array.isArray(c)) return c
  return c.map((p) => (p.type === 'image' ? { type: 'image_url', image_url: { url: `data:${p.mime};base64,${p.data}` } } : p))
}
function toAnthropicContent(c) {
  if (!Array.isArray(c)) return c
  return c.map((p) => (p.type === 'image' ? { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.data } } : p))
}

function buildRequest({ provider, model }, { messages, system, temperature = 0.4, maxTokens = 1024, json, stream }) {
  const p = PROVIDERS[provider]
  if (p.kind === 'anthropic') {
    return {
      url: `${p.base}/messages`,
      headers: { 'x-api-key': p.key(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: {
        model,
        max_tokens: maxTokens,
        temperature,
        stream,
        system: [system, json && 'Respond with ONLY a valid JSON object, no prose, no code fences.'].filter(Boolean).join('\n\n') || undefined,
        messages: messages.filter((m) => m.role !== 'system').map((m) => ({ ...m, content: toAnthropicContent(m.content) })),
      },
    }
  }
  const conv = messages.map((m) => ({ ...m, content: toOpenAIContent(m.content) }))
  const msgs = system ? [{ role: 'system', content: system }, ...conv] : conv
  return {
    url: `${p.base}/chat/completions`,
    headers: { Authorization: `Bearer ${p.key()}`, 'Content-Type': 'application/json' },
    body: {
      model,
      messages: msgs,
      temperature,
      max_tokens: maxTokens,
      stream,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    },
  }
}

async function post(target, opts) {
  const req = buildRequest(target, opts)
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body), signal: ctrl.signal })
    if (!res.ok) throw new Error(`${target.provider} ${res.status}: ${(await res.text()).slice(0, 300)}`)
    return res
  } finally {
    clearTimeout(t)
  }
}

// ── public API ──────────────────────────────────────────────
export async function complete(opts) {
  const route = getRoute(opts.task)
  if (!route.length) throw new Error('No LLM provider configured — add at least one API key to server/.env')
  const errors = []
  for (const target of route) {
    const t0 = Date.now()
    try {
      const res = await post(target, { ...opts, stream: false })
      const data = await res.json()
      const text = PROVIDERS[target.provider].kind === 'anthropic'
        ? data.content?.map((c) => c.text).join('') ?? ''
        : data.choices?.[0]?.message?.content ?? ''
      return { text, ...target, ms: Date.now() - t0, usage: data.usage }
    } catch (e) {
      errors.push(e.message)
      console.warn(`[llm] ${target.provider}:${target.model} failed → trying next.`, e.message)
    }
  }
  throw new Error('All LLM providers failed: ' + errors.join(' | '))
}

/** Returns a parsed JS object. Retries once with a "fix your JSON" nudge if parsing fails. */
export async function completeJSON(opts) {
  const run = async (o) => {
    const r = await complete({ task: 'json', ...o, json: true })
    const cleaned = r.text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim()
    return { data: JSON.parse(cleaned), meta: r }
  }
  try {
    return await run(opts)
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e
    return run({ ...opts, messages: [...opts.messages, { role: 'user', content: 'Your last reply was not valid JSON. Reply again with ONLY the JSON object.' }] })
  }
}

/** Async generator yielding text tokens. Falls back to the next provider only if the FIRST byte fails. */
export async function* stream(opts, onMeta) {
  const route = getRoute(opts.task)
  if (!route.length) throw new Error('No LLM provider configured — add at least one API key to server/.env')
  let lastErr
  for (const target of route) {
    const t0 = Date.now()
    let res
    try {
      res = await post(target, { ...opts, stream: true })
    } catch (e) {
      lastErr = e
      console.warn(`[llm] stream ${target.provider} failed → next.`, e.message)
      continue
    }
    const anthropic = PROVIDERS[target.provider].kind === 'anthropic'
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let buf = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      const lines = buf.split('\n')
      buf = lines.pop()
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        try {
          const j = JSON.parse(payload)
          const tok = anthropic
            ? (j.type === 'content_block_delta' ? j.delta?.text : '')
            : j.choices?.[0]?.delta?.content
          if (tok) yield tok
        } catch { /* partial / keep-alive line */ }
      }
    }
    onMeta?.({ ...target, ms: Date.now() - t0 })
    return
  }
  throw lastErr || new Error('All providers failed')
}
