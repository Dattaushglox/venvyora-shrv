import { useEffect, useState } from 'react'
import { RefreshCw, Check, X, Minus, Loader2, ExternalLink, Zap } from 'lucide-react'
import { Card, CardHead, Button, Badge, cx } from '@/components/ui/index.jsx'
import { isDemo } from '@/lib/supabase.js'
import { useVenture } from '@/lib/venture.jsx'
import { engineV2On } from '../simulate/engine/flag.js'

const BASE = import.meta.env.VITE_API_URL || ''
const get = async (p) => {
  const r = await fetch(`${BASE}/api${p}`)
  const j = await r.json().catch(() => null)
  if (!r.ok || !j) throw new Error(j?.error || `HTTP ${r.status}`)
  return j
}

function Row({ state, title, detail, fix }) {
  const icon = { ok: <Check size={14} />, bad: <X size={14} />, off: <Minus size={14} />, wait: <Loader2 size={14} className="animate-spin" /> }[state]
  return (
    <li className="flex items-start gap-3 py-3.5">
      <span className={cx('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full',
        state === 'ok' ? 'bg-up text-white' : state === 'bad' ? 'bg-down text-white' : 'bg-wash text-ink-3 shadow-[inset_0_0_0_1px_var(--color-rule)]')}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px]">{title}</p>
        {detail && <p className="mt-0.5 text-[12.5px] text-ink-3">{detail}</p>}
        {fix && state !== 'ok' && <p className="mt-1.5 rounded-lg bg-wash px-2.5 py-1.5 text-[12.5px] text-ink-2">{fix}</p>}
      </div>
    </li>
  )
}

const KEYS = [
  ['Supabase', 'https://supabase.com/dashboard', 'Project Settings → API: URL, anon key, service_role key'],
  ['Groq', 'https://console.groq.com/keys', 'Free, very fast — chat and categorising'],
  ['Google AI Studio (Gemini)', 'https://aistudio.google.com/apikey', 'Free tier — JSON tasks and the receipt scanner'],
]

export default function Status() {
  const { ventures, results } = useVenture()
  const [s, setS] = useState({})
  const [test, setTest] = useState(null)

  async function check() {
    setS({ api: 'wait', db: 'wait', ai: 'wait', ml: 'wait' }); setTest(null)
    let health
    try { health = await get('/health'); setS((x) => ({ ...x, api: 'ok', health })) }
    catch (e) { setS({ api: 'bad', db: 'off', ai: 'off', ml: 'off', apiErr: e.message }); return }
    setS((x) => ({ ...x, db: health.supabase ? 'ok' : 'off' }))
    try { const p = await get('/ai/providers'); setS((x) => ({ ...x, ai: p.providers.some((q) => q.enabled) ? 'ok' : 'bad', providers: p })) }
    catch { setS((x) => ({ ...x, ai: 'bad' })) }
    try { await get('/ml/health'); setS((x) => ({ ...x, ml: 'ok' })) }
    catch { setS((x) => ({ ...x, ml: 'bad' })) }
  }
  useEffect(() => { check() }, [])

  async function testAI() {
    setTest({ state: 'wait' })
    const t0 = performance.now()
    try {
      const r = await fetch(`${BASE}/api/ai/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Reply with exactly: OK' }], task: 'fast', system: 'You are a health check.' }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error)
      setTest({ state: 'ok', text: `${j.provider} · ${j.model} answered “${j.text.trim().slice(0, 40)}” in ${Math.round(performance.now() - t0)} ms` })
    } catch (e) { setTest({ state: 'bad', text: e.message.slice(0, 220) }) }
  }

  const enabled = s.providers?.providers.filter((p) => p.enabled).map((p) => p.name) || []
  const routes = s.providers?.routes || {}
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)]">
      <Card className="p-6">
        <CardHead title="System status" meta="Run this after adding keys, and again right before the demo.">
          <Button variant="white" size="sm" onClick={check}><RefreshCw size={14} /> Check again</Button>
        </CardHead>
        <ul className="divide-y divide-rule">
          <Row state={isDemo ? 'off' : 'ok'} title={isDemo ? 'Frontend: demo mode' : 'Frontend: connected to Supabase'}
            detail={isDemo ? 'Logins and data live in this browser only.' : 'Logins and data are stored in your Supabase project.'}
            fix="Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to client/.env, then restart the frontend." />
          <Row state={s.api} title="API server (Express, port 5000)" detail={s.api === 'ok' ? 'Reachable' : s.apiErr}
            fix="Run npm run dev from the venvyora folder (or npm --prefix server run dev)." />
          <Row state={s.db} title="Database (Supabase)" detail={s.db === 'ok' ? 'Server is using the service key' : 'Server has no Supabase keys'}
            fix="Add SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY to server/.env, and run supabase/schema.sql once." />
          <Row state={s.ai} title="AI providers" detail={enabled.length ? `Enabled: ${enabled.join(', ')}` : 'No keys found'}
            fix="Add GROQ_API_KEY and GEMINI_API_KEY to server/.env and restart the server. Both have free tiers." />
          <Row state={s.ml} title="ML service (FastAPI, port 8000)" detail={s.ml === 'ok' ? 'Reachable' : 'Imports still work in the browser, with rules only'}
            fix="Run setup.bat once, then npm run dev — it starts the ML service too." />
          <Row state={results ? 'ok' : 'off'} title="Simulation engine" detail={results ? `${engineV2On() ? 'In-browser engine v2 (flag on; localStorage vy.engine = v2)' : 'In-browser engine v1 (set localStorage vy.engine to v2 to try the new engine)'} · ${results.mc.runs.toLocaleString('en-IN')} runs · ${ventures.length} idea${ventures.length > 1 ? 's' : ''} saved in this browser` : 'Not running'} fix="Open New idea and pick a sample startup." />
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-rule pt-4">
          <Button onClick={testAI} disabled={s.ai !== 'ok' || test?.state === 'wait'}>
            {test?.state === 'wait' ? <Loader2 size={15} className="animate-spin" /> : <Zap size={15} />} Send a test prompt
          </Button>
          {test?.text && <span className={cx('text-[13px]', test.state === 'ok' ? 'text-up' : 'text-down')}>{test.text}</span>}
        </div>
      </Card>

      <div className="grid content-start gap-4">
        <Card className="p-6">
          <CardHead title="AI routing" meta="Tried in order. A provider without a key is skipped." />
          {Object.keys(routes).length ? (
            <dl className="grid gap-3 text-[13px]">
              {Object.entries(routes).map(([task, list]) => (
                <div key={task}>
                  <dt className="mb-1 text-[12px] uppercase tracking-[.08em] text-ink-3">{task}</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {list.length ? list.map((r, i) => <Badge key={i} tone={i === 0 ? 'ink' : 'soft'}>{r.provider} · {r.model}</Badge>) : <span className="text-down">no provider available</span>}
                  </dd>
                </div>
              ))}
            </dl>
          ) : <p className="text-[13.5px] text-ink-3">Start the API server to see routes.</p>}
        </Card>
        <Card className="p-6">
          <CardHead title="Where to get keys" />
          <ul className="grid gap-3">
            {KEYS.map(([n, url, d]) => (
              <li key={n}>
                <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[14px] font-medium hover:underline">{n} <ExternalLink size={13} /></a>
                <p className="text-[12.5px] text-ink-3">{d}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
