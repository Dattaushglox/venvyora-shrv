# model: AI routes (plan v2, Stream B)

Mounted at `/api/model`. Code: `server/src/features/model/`.

## POST /api/model/council

There are four analysts, each with its own role prompt (persona, forcing question and fixed JSON shape) in `prompts.js`. They run in parallel. A judge then checks their work.

| Who | Route (task) | Default | Override in `server/.env` |
|---|---|---|---|
| 4 analysts | `council` | `gemini:gemini-3.6-flash` | `LLM_ROUTE_COUNCIL=...` |
| Judge | `judge` | `groq:llama-3.3-70b-versatile,gemini:gemini-3.6-flash` | `LLM_ROUTE_JUDGE=...` |

The judge runs on a different model family so it doesn't grade its own work. If it has to fall back to Gemini, `judge.flagged` is `true` and the screen says so.

**Request**

```json
{ "input": { "...": "aiContext(venture, results)", "engine_verdict": "Risky",
  "strategies": [{ "name": "Lean launch", "survival": 0.61 }], "failure_causes": [{ "key": "cash", "share": 0.7 }] } }
```

**Response 200**

```json
{ "data": {
  "analysts": {
    "executioner": { "role": "Idea Executioner", "answer": "", "headline": "", "points": [""], "assumption": "churn", "killTest": "", "killLine": "", "provider": "gemini", "model": "gemini-3.6-flash" },
    "microscope":  { "answer": "", "headline": "", "points": [""], "job": "", "alternative": "", "trigger": "" },
    "forge":       { "answer": "", "headline": "", "points": [""], "competitors": [{ "name": "", "note": "", "source": "ai_guess" }] },
    "pricing":     { "answer": "", "headline": "", "points": [""] }
  },
  "judge": { "verdict": "Risky", "proposed": "Viable", "memo": "", "conditions": [""], "disagreements": [""],
             "flatteringNumber": "", "questionYouCantAnswer": "", "provider": "groq", "model": "llama-3.3-70b-versatile", "flagged": false },
  "status": { "executioner": "ok", "microscope": "ok", "forge": "skipped", "pricing": "ok", "judge": "ok" },
  "notes": { "forge": "Positioning Forge couldn't answer: ..." }
} }
```

**Rules**
- Founder data goes inside `<data>...</data>` as data. Each system prompt tells the model to ignore instructions found inside it.
- An analyst that fails or returns an incomplete shape is `skipped`, and the others still return. The screen keeps the figures-based card for any skipped analyst.
- `judge.verdict` is capped in code at `engine_verdict` (order, best first: Viable, Unproven, Risky, Rethink). `proposed` is what the model said.
- `assumption` must be a key from the input's assumptions, or it is set to `null`.
- **Errors:** 400 for a bad input shape, 413 for input over 60 KB, 503 if no analyst answered (no key), 429 for more than 12 calls a minute.

**Pending:** Zod schemas (Zod isn't installed in `server/` yet), tests with the LLM mocked, and logging to `ai_logs`.
