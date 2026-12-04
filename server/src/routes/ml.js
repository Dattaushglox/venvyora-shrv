import { Router } from 'express'
import multer from 'multer'
import { optionalAuth } from '../middleware/auth.js'

// Thin proxy to the Python FastAPI service so the client only ever talks to Express.
// POST /api/ml/<anything>  → ML_SERVICE_URL/<anything>
const ML = () => process.env.ML_SERVICE_URL || 'http://localhost:8000'
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } })
const r = Router()

r.get('/health', async (_req, res) => {
  try {
    const out = await fetch(`${ML()}/health`).then((x) => x.json())
    res.json(out)
  } catch {
    res.status(503).json({ ok: false, error: 'ML service not reachable' })
  }
})

// file upload (CSV statement, image, PDF) → forwarded as multipart
r.post('/upload/:endpoint', optionalAuth, upload.single('file'), async (req, res, next) => {
  try {
    const fd = new FormData()
    fd.append('file', new Blob([req.file.buffer], { type: req.file.mimetype }), req.file.originalname)
    const out = await fetch(`${ML()}/${req.params.endpoint}`, { method: 'POST', body: fd })
    res.status(out.status).json(await out.json())
  } catch (e) { next(e) }
})

// any path: /api/ml/anomaly → ML/anomaly, /api/ml/forecast/simulate → ML/forecast/simulate
r.post('/*path', optionalAuth, async (req, res, next) => {
  try {
    const sub = [].concat(req.params.path).join('/')
    const out = await fetch(`${ML()}/${sub}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
    })
    res.status(out.status).json(await out.json())
  } catch (e) {
    e.status = 503
    e.message = `ML service error: ${e.message}`
    next(e)
  }
})

export default r
