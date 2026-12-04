import { Router } from 'express'
import multer from 'multer'
import { complete, completeJSON, stream, availableProviders, getRoute } from '../lib/llm.js'
import { PROMPTS } from '../lib/prompts.js'
import { supabaseAdmin } from '../lib/supabase.js'
import { optionalAuth } from '../middleware/auth.js'

const r = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } })

// best-effort usage log (judges love an "AI usage" panel)
function log(req, meta, task) {
  if (!supabaseAdmin || !meta) return
  supabaseAdmin.from('ai_logs').insert({
    user_id: req.user?.id ?? null, task, provider: meta.provider, model: meta.model, latency_ms: meta.ms,
  }).then(() => {}, () => {})
}

// GET /api/ai/providers → which keys are set + resolved routes (debug panel)
r.get('/providers', (_req, res) => {
  res.json({
    providers: availableProviders(),
    routes: Object.fromEntries(['fast', 'chat', 'reason', 'json', 'vision'].map((t) => [t, getRoute(t)])),
  })
})

// POST /api/ai/chat  { messages, task?, system? } → { text, provider, model, ms }
r.post('/chat', optionalAuth, async (req, res, next) => {
  try {
    const { messages, task = 'chat', system = PROMPTS.chat } = req.body
    const out = await complete({ task, system, messages })
    log(req, out, task)
    res.json(out)
  } catch (e) { next(e) }
})

// POST /api/ai/stream → Server-Sent Events: {token} … {meta}
r.post('/stream', optionalAuth, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders?.()
  const send = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`)
  try {
    const { messages, task = 'chat', system = PROMPTS.chat, context } = req.body
    // `context` = any JSON you want the model grounded in (user's transactions, ML output…)
    const sys = context ? `${system}\n\nUSER DATA (JSON):\n${JSON.stringify(context).slice(0, 12000)}` : system
    let meta
    for await (const token of stream({ task, system: sys, messages }, (m) => (meta = m))) send({ token })
    send({ meta })
    log(req, meta, task)
  } catch (e) {
    send({ error: e.message })
  }
  res.end()
})

// POST /api/ai/structured { prompt: 'categorize'|'insights'|'extract'|<custom system>, input }
r.post('/structured', optionalAuth, async (req, res, next) => {
  try {
    const { prompt, input } = req.body
    const system = PROMPTS[prompt] || prompt
    const { data, meta } = await completeJSON({
      system,
      messages: [{ role: 'user', content: typeof input === 'string' ? input : JSON.stringify(input) }],
    })
    log(req, meta, 'json')
    res.json({ data, provider: meta.provider, model: meta.model, ms: meta.ms })
  } catch (e) { next(e) }
})

// POST /api/ai/vision  multipart: file=<image>, prompt=extract|<custom>  → { data }
// Reads receipts, invoices, cheques, screenshots of statements.
r.post('/vision', optionalAuth, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Attach an image as "file"' })
    if (!/^image\/(png|jpe?g|webp|heic|heif)$/.test(req.file.mimetype))
      return res.status(415).json({ error: 'Use a PNG, JPG or WEBP image (take a screenshot of a PDF page)' })
    const system = PROMPTS[req.body.prompt || 'extract'] || req.body.prompt
    const { data, meta } = await completeJSON({
      task: 'vision',
      system,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Extract the data from this image.' },
          { type: 'image', mime: req.file.mimetype, data: req.file.buffer.toString('base64') },
        ],
      }],
      maxTokens: 1500,
    })
    log(req, meta, 'vision')
    res.json({ data, provider: meta.provider, model: meta.model, ms: meta.ms })
  } catch (e) { next(e) }
})

export default r
