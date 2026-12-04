import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Sparkles, Loader2, Upload } from 'lucide-react'
import { Card, Button, Badge, Empty, Segmented } from '@/components/ui/index.jsx'
import Mark from '@/components/Mark.jsx'
import { useTx } from '@/lib/store.jsx'
import { useAuth } from '@/lib/auth.jsx'
import { api } from '@/lib/api.js'
import { summarize, llmContext, inr, monthLabel, dateLabel } from '@/lib/insights.js'
import './report.css'

/** Deterministic summary used when no AI is configured — same shape as the AI one. */
function localSummary(s) {
  const top = s.categories[0]
  const best = [...s.months].sort((a, b) => b.net - a.net)[0]
  return {
    headline: `You kept ${Math.round(s.savingsRate * 100)}% of what came in between ${dateLabel(s.from)} and ${dateLabel(s.to)}.`,
    summary: `${inr(s.inflow)} came in and ${inr(s.outflow)} went out across ${s.count} transactions. ${top.name} was the largest spending category at ${inr(top.amount)} (${Math.round(top.share * 100)}% of spending). ${best ? `${monthLabel(best.month)} was the strongest month, with ${inr(best.net)} left over.` : ''} ${s.flagged.length ? `${s.flagged.length} transactions were flagged for review.` : 'Nothing was flagged.'}`,
    observations: s.flagged.slice(0, 3).map((f) => ({ title: `${f.payee || f.merchant} · ${inr(f.amount)}`, detail: f.reasons.join('; ') })),
    actions: [`Review the ${s.flagged.length} flagged transactions and confirm or dispute each one.`, `Set a monthly limit for ${top.name}.`],
  }
}

function Bars({ months }) {
  const max = Math.max(...months.flatMap((m) => [m.in, m.out]))
  const W = 640, H = 180, pad = 24, bw = (W - pad * 2) / months.length
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} className="w-full" role="img" aria-label="Money in and out by month">
      {[0.25, 0.5, 0.75, 1].map((g) => <line key={g} x1={pad} x2={W - pad} y1={H - H * g * 0.9} y2={H - H * g * 0.9} stroke="#e7e7eb" />)}
      {months.map((m, i) => {
        const x = pad + i * bw + bw * 0.18, w = bw * 0.28
        const hi = (m.in / max) * H * 0.9, ho = (m.out / max) * H * 0.9
        return (
          <g key={m.month}>
            <rect x={x} y={H - hi} width={w} height={hi} rx="3" fill="#0e0e10" />
            <rect x={x + w + 4} y={H - ho} width={w} height={ho} rx="3" fill="#b9b9c0" />
            <text x={x + w + 2} y={H + 16} textAnchor="middle" fontSize="11" fill="#8b8b94">{monthLabel(m.month)}</text>
          </g>
        )
      })}
    </svg>
  )
}

export default function Reports() {
  const { tx } = useTx()
  const { name } = useAuth()
  const s = useMemo(() => summarize(tx), [tx])
  const [ai, setAi] = useState(null)
  const [writing, setWriting] = useState(false)
  const [source, setSource] = useState('')
  const [view, setView] = useState('Full report')

  useEffect(() => { if (s && !ai) { setAi(localSummary(s)); setSource('Written from the figures (no AI)') } }, [s])

  async function writeWithAI() {
    setWriting(true)
    try {
      const { recent, ...figures } = llmContext(tx)
      const res = await api('/ai/structured', { method: 'POST', body: { prompt: 'report', input: figures } })
      setAi(res.data); setSource(`Written by ${res.provider} · ${res.model} from the figures above`)
    } catch {
      setSource('AI not available — kept the summary written from the figures')
    }
    setWriting(false)
  }

  if (!s)
    return (
      <Card className="p-10">
        <Empty title="Nothing to report yet" hint="Import a statement and a report is built from it automatically." />
        <div className="mt-4 text-center"><Link to="/app/import"><Button><Upload size={15} /> Import a statement</Button></Link></div>
      </Card>
    )

  const maxCat = s.categories[0]?.amount || 1
  return (
    <div className="report-page">
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Segmented options={['Full report', 'Summary only']} value={view} onChange={setView} />
        <span className="ml-auto" />
        <Button variant="white" onClick={writeWithAI} disabled={writing}>
          {writing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {writing ? 'Writing' : 'Rewrite summary with AI'}
        </Button>
        <Button onClick={() => window.print()}><Download size={15} /> Download PDF</Button>
      </div>

      <article className="report card mx-auto max-w-[860px] p-10">
        <header className="flex items-start justify-between border-b border-ink pb-6">
          <div>
            <span className="flex items-center gap-2 text-[14px] font-semibold"><Mark size={16} /> Venvyora</span>
            <h1 className="mt-6 text-[34px] leading-none tracking-[-.04em]">Money report</h1>
            <p className="mt-2 text-[14px] text-ink-2">{dateLabel(s.from)} – {dateLabel(s.to)} · prepared for {name}</p>
          </div>
          <div className="text-right text-[12px] text-ink-3">
            <p>Generated {dateLabel(new Date())}</p>
            <p className="num">{s.count} transactions</p>
          </div>
        </header>

        <section className="grid grid-cols-4 border-b border-rule">
          {[['Money in', inr(s.inflow)], ['Money out', inr(s.outflow)], ['Left over', inr(s.net)], ['Savings rate', `${Math.round(s.savingsRate * 100)}%`]].map(([l, v], i) => (
            <div key={l} className={'py-5 ' + (i ? 'border-l border-rule pl-5' : '')}>
              <p className="text-[12px] text-ink-3">{l}</p>
              <p className="num mt-1 text-[22px] tracking-[-.03em]">{v}</p>
            </div>
          ))}
        </section>

        {ai && (
          <section className="avoid-break border-b border-rule py-7">
            <h2 className="report-h">Summary</h2>
            <p className="mt-3 text-[19px] leading-snug tracking-[-.015em]">{ai.headline}</p>
            <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{ai.summary}</p>
            {ai.actions?.length > 0 && (
              <ul className="mt-4 space-y-1.5 text-[14px]">
                {ai.actions.map((a) => <li key={a} className="flex gap-2.5"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-ink" />{a}</li>)}
              </ul>
            )}
            <p className="mt-4 text-[11.5px] text-ink-3">{source}</p>
          </section>
        )}

        {view === 'Full report' && (
          <>
            <section className="avoid-break border-b border-rule py-7">
              <div className="flex items-baseline justify-between">
                <h2 className="report-h">Month by month</h2>
                <span className="flex gap-4 text-[12px] text-ink-3"><span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-ink" />In</span><span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-[#b9b9c0]" />Out</span></span>
              </div>
              <div className="mt-4"><Bars months={s.months} /></div>
            </section>

            <section className="grid grid-cols-2 gap-10 border-b border-rule py-7">
              <div className="avoid-break">
                <h2 className="report-h">Where it went</h2>
                <ul className="mt-4 space-y-2.5">
                  {s.categories.slice(0, 9).map((c) => (
                    <li key={c.name} className="text-[13px]">
                      <div className="flex justify-between"><span>{c.name}</span><span className="num">{inr(c.amount)}</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-rule"><div className="h-full rounded-full bg-ink" style={{ width: `${(c.amount / maxCat) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="avoid-break">
                <h2 className="report-h">Biggest payees</h2>
                <table className="mt-3 w-full text-[13px]">
                  <tbody>
                    {s.payees.map((p) => (
                      <tr key={p.payee} className="border-b border-rule last:border-0">
                        <td className="py-2 pr-2">{p.payee}</td>
                        <td className="num py-2 text-right text-ink-3">{p.count}×</td>
                        <td className="num py-2 pl-3 text-right">{inr(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="py-7">
              <div className="flex items-baseline justify-between">
                <h2 className="report-h">Flagged for review</h2>
                <Badge tone={s.flagged.length ? 'warn' : 'up'}>{s.flagged.length}</Badge>
              </div>
              {s.flagged.length ? (
                <table className="mt-3 w-full text-[13px]">
                  <thead><tr className="text-left text-[11.5px] text-ink-3"><th className="py-2 font-normal">Date</th><th className="font-normal">Payee</th><th className="font-normal">Why</th><th className="text-right font-normal">Amount</th></tr></thead>
                  <tbody>
                    {s.flagged.map((f) => (
                      <tr key={f.id} className="avoid-break border-t border-rule align-top">
                        <td className="num whitespace-nowrap py-2.5 pr-3 text-ink-2">{dateLabel(f.date)}{f.time && <span className="block text-[11px] text-ink-3">{f.time}</span>}</td>
                        <td className="py-2.5 pr-3">{f.payee || f.merchant}</td>
                        <td className="py-2.5 pr-3 text-ink-2">{f.reasons.join('; ')}</td>
                        <td className="num whitespace-nowrap py-2.5 text-right">{inr(f.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="mt-3 text-[13.5px] text-ink-3">Nothing unusual in this period.</p>}
            </section>
          </>
        )}

        <footer className="mt-4 flex justify-between border-t border-rule pt-4 text-[11px] text-ink-3">
          <span>Venvyora · built by Midnight Syntax</span>
          <span>Figures are computed from your imported statement. This report is not financial advice.</span>
        </footer>
      </article>
    </div>
  )
}
