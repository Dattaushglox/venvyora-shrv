import { Card, CardHead, Badge } from '@/components/ui/index.jsx'
import { AUDIT_TONE, LEVEL_TONE, STANCE_TONE } from '../model-api/adapters.js'

const pct = (x) => `${Math.round(x * 100)}%`

/**
 * The final decision engine's report (POST /api/model/decide or /predict): the decision, who voted what, the prediction,
 * the seven-mistake audit and how far to trust it. Words carry every status; colour only repeats them.
 */
export default function DecisionReport({ report, withAgents }) {
  if (!report) return null
  const p = report.prediction
  const stances = Object.entries(report.votes.weightByStance)

  return (
    <Card as="section" aria-labelledby="decision-title" className="grid gap-7">
      <CardHead
        title="How the decision was made"
        meta={withAgents ? 'Weighs the simulation, the analysts, the buyer panel and the committee' : 'From the simulation and code checks. Convene the council to add the analysts.'}
      />
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div>
          <p id="decision-title" className="text-[12px] uppercase tracking-[.08em] text-ink-3">Decision</p>
          <p className="mt-2 text-[34px] leading-none tracking-[-.04em]">{report.decision}</p>
          <p className="mt-3 text-[13px] text-ink-2">{report.bindingRule}</p>
        </div>
        <div>
          <p className="text-[12px] uppercase tracking-[.08em] text-ink-3">Weight behind each stance</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">
            {stances.map(([s, w]) => (
              <li key={s} className="rounded-[14px] bg-wash p-3">
                <span className="block text-[12px] text-ink-3">{s}</span>
                <span className="num text-[18px] tracking-[-.02em]">{pct(w)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-ink-3">{report.votes.method}</p>
        </div>
      </div>

      <div>
        <p className="text-[12px] uppercase tracking-[.08em] text-ink-3">The prediction</p>
        <p className="mt-2 max-w-[78ch] text-[15px] leading-relaxed">{p.statement}</p>
        <p className="mt-2 max-w-[78ch] text-[12.5px] text-ink-3">{p.basis}</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <caption className="sr-only">Who voted what, and how much each vote counted</caption>
          <thead>
            <tr className="text-[11.5px] uppercase tracking-[.08em] text-ink-3">
              <th scope="col" className="pb-2 pr-3 font-medium">Voter</th><th scope="col" className="pb-2 pr-3 font-medium">Stance</th><th scope="col" className="pb-2 pr-3 font-medium">Confidence</th><th scope="col" className="pb-2 pr-3 font-medium">Weight</th><th scope="col" className="pb-2 font-medium">Why</th>
            </tr>
          </thead>
          <tbody>
            {report.votes.tally.map((t) => (
              <tr key={t.id} className="border-t border-rule align-top">
                <th scope="row" className="py-2 pr-3 font-medium">{t.voter}</th>
                <td className="py-2 pr-3"><Badge tone={STANCE_TONE[t.stance] ?? 'soft'}>{t.stance}</Badge></td>
                <td className="py-2 pr-3 text-ink-2">{t.confidence}</td>
                <td className="num py-2 pr-3">{t.weight}</td>
                <td className="py-2 text-ink-2">{t.reasons?.[0]}{t.notes?.length > 0 && <span className="block text-[12px] text-ink-3">{t.notes.join(' ')}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {report.votes.abstained.length > 0 && (
          <p className="mt-2 text-[12px] text-ink-3">Abstained: {report.votes.abstained.map((a) => a.voter).join(', ')}.</p>
        )}
      </div>

      {report.constraints.some((c) => c.applied) && (
        <div>
          <p className="text-[12px] uppercase tracking-[.08em] text-ink-3">Rules that held the decision back</p>
          <ul className="mt-2 space-y-1.5 text-[13.5px]">
            {report.constraints.filter((c) => c.applied).map((c) => <li key={c.id}>{c.why}</li>)}
          </ul>
        </div>
      )}

      <div>
        <p className="text-[12px] uppercase tracking-[.08em] text-ink-3">Seven classic mistakes, checked</p>
        <ul className="mt-2 divide-y divide-rule">
          {report.mistakeAudit.map((m) => (
            <li key={m.id} className="grid gap-1 py-2.5 sm:grid-cols-[110px_minmax(0,1fr)] sm:gap-4">
              <span><Badge tone={AUDIT_TONE[m.status] ?? 'soft'}>{m.status}</Badge></span>
              <span>
                <span className="block text-[13.5px]">{m.lesson}</span>
                <span className="block text-[13px] text-ink-2">{m.finding}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="flex flex-wrap items-center gap-2 text-[12px] uppercase tracking-[.08em] text-ink-3">How far to trust it <Badge tone={LEVEL_TONE[report.confidence.overall.level] ?? 'soft'}>{report.confidence.overall.level}</Badge></p>
        <p className="mt-2 text-[13.5px] text-ink-2">{report.confidence.overall.because}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {report.confidence.dimensions.map((d) => (
            <li key={d.id} className="rounded-[14px] bg-wash p-3 text-[13px]">
              <span className="flex items-center justify-between gap-2"><span className="font-medium">{d.title}</span><Badge tone={LEVEL_TONE[d.level] ?? 'soft'}>{d.level}</Badge></span>
              <span className="mt-1 block text-ink-2">{d.because}</span>
            </li>
          ))}
        </ul>
        {report.confidence.whatWouldRaiseIt.length > 0 && (
          <>
            <p className="mt-4 text-[12px] uppercase tracking-[.08em] text-ink-3">What would raise it</p>
            <ul className="mt-2 space-y-1 text-[13.5px]">{report.confidence.whatWouldRaiseIt.map((r) => <li key={r}>{r}</li>)}</ul>
          </>
        )}
      </div>

      {report.whatWouldProveThisWrong.length > 0 && (
        <div>
          <p className="text-[12px] uppercase tracking-[.08em] text-ink-3">What would prove this wrong</p>
          <ul className="mt-2 space-y-1.5 text-[13.5px]">{report.whatWouldProveThisWrong.map((w, i) => <li key={i}>{w.signal}: <span className="text-ink-2">{w.killLine}</span></li>)}</ul>
        </div>
      )}

      <p className="text-[12px] text-ink-3">{report.limits.join(' ')} {report.source}</p>
    </Card>
  )
}
