import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { UploadCloud, FileSpreadsheet, Check, Loader2, Minus, ShieldAlert, ArrowUpRight, Sparkles, X } from 'lucide-react'
import { Card, CardHead, Button, Badge, Circle, cx } from '@/components/ui/index.jsx'
import { STEPS, runImport } from './pipeline.js'
import { summarize, inr, dateLabel } from '@/lib/insights.js'
import { useTx } from '@/lib/store.jsx'

const SAMPLE = { url: './samples/sample_statement_hdfc.csv', name: 'sample_statement_hdfc.csv' }

function StepRow({ i, label, s = {} }) {
  const icon = {
    running: <Loader2 size={15} className="animate-spin" />,
    done: <Check size={15} />,
    skipped: <Minus size={15} />,
  }[s.state] || <span className="num text-[12px]">{i + 1}</span>
  return (
    <li className={cx('flex items-start gap-3 py-3 transition-opacity', !s.state && 'opacity-45')}>
      <span className={cx('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full',
        s.state === 'done' ? 'bg-ink text-white' : s.state === 'running' ? 'bg-ink/10 text-ink' : 'bg-wash text-ink-3 shadow-[inset_0_0_0_1px_var(--color-rule)]')}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[14px]">{label}</span>
          {s.ms !== undefined && <span className="num text-[12px] text-ink-3">{s.ms < 1000 ? `${s.ms} ms` : `${(s.ms / 1000).toFixed(1)} s`}</span>}
        </div>
        {(s.engine || s.detail) && (
          <p className="mt-0.5 text-[12.5px] text-ink-3">
            {s.engine && <span className="text-ink-2">{s.engine}</span>}{s.engine && s.detail && ' · '}{s.detail}
          </p>
        )}
      </div>
    </li>
  )
}

export default function Import() {
  const { replaceAll, tx } = useTx()
  const [file, setFile] = useState(null)
  const [steps, setSteps] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [drag, setDrag] = useState(false)
  const input = useRef(null)

  async function useSample() {
    const r = await fetch(SAMPLE.url)
    const blob = await r.blob()
    pick(new File([blob], SAMPLE.name, { type: 'text/csv' }))
  }
  function pick(f) {
    if (!f) return
    if (!/\.csv$/i.test(f.name)) { setError('Use a .csv export from your bank. Most banks offer it under “Download statement”.'); return }
    setFile(f); setError(''); setSteps({}); setResult(null)
  }

  async function start() {
    setBusy(true); setError(''); setResult(null); setSteps({})
    try {
      const rows = await runImport(file, {
        onStep: (k, patch) => setSteps((s) => ({ ...s, [k]: { ...s[k], ...patch } })),
        save: replaceAll,
      })
      setResult(summarize(rows))
    } catch (e) {
      setError(e.message)
      setSteps((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.state === 'running' ? { ...v, state: undefined } : v])))
    }
    setBusy(false)
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="grid content-start gap-4">
        <Card className="p-6">
          <CardHead title="Import a statement" meta="CSV from any Indian bank. Debit and credit columns are matched automatically." />
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]) }}
            className={cx('grid w-full place-items-center gap-3 rounded-[18px] border border-dashed px-6 py-10 text-center transition',
              drag ? 'border-ink bg-wash' : 'border-rule-2 hover:border-ink-3 hover:bg-wash')}
          >
            <Circle ink size={48}><UploadCloud size={20} /></Circle>
            <span className="text-[15px] font-medium">Drop a CSV here, or click to choose</span>
            <span className="text-[13px] text-ink-3">Nothing leaves your account. Max 10 MB.</span>
          </button>
          <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => pick(e.target.files[0])} />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {file ? (
              <span className="flex min-w-0 items-center gap-2.5 rounded-full bg-wash py-1.5 pl-2 pr-3 text-[13px] shadow-[inset_0_0_0_1px_var(--color-rule)]">
                <span className="grid h-7 w-6 place-items-center rounded-md bg-ink text-white"><FileSpreadsheet size={12} /></span>
                <span className="truncate">{file.name}</span>
                <span className="num text-ink-3">{(file.size / 1024).toFixed(0)} KB</span>
                {!busy && <button onClick={() => setFile(null)} aria-label="Remove file" className="text-ink-3 hover:text-ink"><X size={14} /></button>}
              </span>
            ) : (
              <button onClick={useSample} className="text-[13px] font-medium underline decoration-rule-2 underline-offset-4 hover:decoration-ink">
                Use the sample statement (961 rows, 6 months)
              </button>
            )}
            <Button disabled={!file || busy} onClick={start}>
              {busy ? <><Loader2 size={16} className="animate-spin" /> Importing</> : 'Import'}
            </Button>
          </div>
          {error && <p className="mt-4 rounded-xl bg-[#f9ebe9] px-4 py-3 text-[13.5px] text-[#8f342b]">{error}</p>}
          {tx.length > 0 && !result && <p className="mt-4 text-[12.5px] text-ink-3">Importing replaces the {tx.length} transactions already in your account.</p>}
        </Card>

        <Card className="p-6">
          <CardHead title="What happens" meta="Each step uses the real service when it's running and falls back to your browser when it isn't." />
          <ol className="divide-y divide-rule">
            {STEPS.map((s, i) => <StepRow key={s.key} i={i} label={s.label} s={steps[s.key]} />)}
          </ol>
        </Card>
      </div>

      <div>
        {!result ? (
          <Card className="grid h-full min-h-[420px] place-items-center p-10 text-center">
            <div className="max-w-sm">
              <p className="text-[15px] font-medium">Results appear here</p>
              <p className="mt-1 text-[13.5px] text-ink-3">Money in and out, where it went, and anything that looks wrong, with the reason it was flagged.</p>
            </div>
          </Card>
        ) : (
          <div className="grid gap-4">
            <Card className="p-6">
              <CardHead title="Imported" meta={`${dateLabel(result.from)} – ${dateLabel(result.to)} · ${result.count} transactions`}>
                <Badge tone="up"><Check size={12} /> Saved</Badge>
              </CardHead>
              <dl className="grid grid-cols-3 gap-4 border-t border-rule pt-4">
                {[['Money in', inr(result.inflow, { compact: true })], ['Money out', inr(result.outflow, { compact: true })], ['Saved', `${Math.round(result.savingsRate * 100)}%`]].map(([l, v]) => (
                  <div key={l}><dt className="text-[12.5px] text-ink-3">{l}</dt><dd className="num mt-1 text-[24px] tracking-[-.03em]">{v}</dd></div>
                ))}
              </dl>
              <div className="mt-6">
                <div className="flex h-2.5 overflow-hidden rounded-full">
                  {result.categories.slice(0, 6).map((c, i) => (
                    <i key={c.name} style={{ width: `${c.share * 100}%`, opacity: 1 - i * 0.14 }} className="block bg-ink first:rounded-l-full" title={c.name} />
                  ))}
                  <i className="block flex-1 bg-rule" />
                </div>
                <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px]">
                  {result.categories.slice(0, 6).map((c, i) => (
                    <li key={c.name} className="flex items-center gap-2">
                      <i className="size-2 rounded-full bg-ink" style={{ opacity: 1 - i * 0.14 }} />
                      <span className="text-ink-2">{c.name}</span>
                      <span className="num ml-auto">{inr(c.amount, { compact: true })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>

            <Card className="p-6">
              <CardHead title={`${result.flagged.length} flagged for review`} meta="Each one says why. Nothing is blocked automatically.">
                <Circle size={34}><ShieldAlert size={15} /></Circle>
              </CardHead>
              <ul className="divide-y divide-rule">
                {result.flagged.slice(0, 6).map((f) => (
                  <li key={f.id} className="flex items-start gap-3 py-3">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warn" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[14px]">{f.payee || f.merchant}</span>
                        <span className="num text-[14px]">{inr(f.amount)}</span>
                      </div>
                      <p className="text-[12.5px] text-ink-3">{dateLabel(f.date)}{f.time && ` · ${f.time}`} — {f.reasons[0]}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/app/transactions?filter=flagged"><Button variant="white" size="sm">Review all <ArrowUpRight size={14} /></Button></Link>
                <Link to="/app/assistant"><Button size="sm"><Sparkles size={14} /> Ask about this statement</Button></Link>
                <Link to="/app/reports"><Button variant="ghost" size="sm">Build a report</Button></Link>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}
