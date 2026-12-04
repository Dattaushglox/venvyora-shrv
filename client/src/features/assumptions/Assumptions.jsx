import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { RotateCcw, Info } from 'lucide-react'
import { Card, Badge, Button, PageHeader, Segmented, cx } from '@/components/ui/index.jsx'
import { useVenture, pct, fmtValue } from '@/lib/venture.jsx'
import { SOURCES, TEMPLATES } from '@/lib/sim/templates.js'

const toShow = (a, v) => (a.unit === '%' ? +(v * 100).toFixed(2) : v)
const fromShow = (a, v) => (a.unit === '%' ? v / 100 : v)

function NumCell({ a, field, onChange }) {
  const [draft, setDraft] = useState(null)
  const shown = draft ?? String(toShow(a, a[field]))
  return (
    <label className="flex h-9 items-center gap-1 rounded-full bg-sheet px-3 shadow-[inset_0_0_0_1px_var(--color-rule-2)] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-ink)]">
      {a.unit === '₹' && <span className="text-[12px] text-ink-3">₹</span>}
      <input
        inputMode="decimal" value={shown} aria-label={`${a.label} ${field}`}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { const n = Number(draft); if (draft !== null && Number.isFinite(n) && n >= 0) onChange(field, fromShow(a, n)); setDraft(null) }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className={cx('num w-full min-w-0 bg-transparent text-[13px] outline-none', field === 'likely' && 'font-medium')}
      />
      {a.unit === '%' && <span className="text-[12px] text-ink-3">%</span>}
    </label>
  )
}

export default function Assumptions() {
  const { venture, results, update } = useVenture()
  const [view, setView] = useState('By impact')
  const share = useMemo(() => Object.fromEntries(results?.sens.rows.map((r) => [r.key, r.share]) || []), [results])
  if (!venture) return null

  const rows = view === 'By impact'
    ? [...venture.assumptions].sort((a, b) => (share[b.key] || 0) - (share[a.key] || 0))
    : venture.assumptions

  const set = (key, patch) => update((v) => ({
    assumptions: v.assumptions.map((a) => {
      if (a.key !== key) return a
      const n = { ...a, ...patch }
      // keep low ≤ likely ≤ high whichever field moved
      if ('low' in patch) { n.likely = Math.max(n.likely, n.low); n.high = Math.max(n.high, n.likely) }
      if ('high' in patch) { n.likely = Math.min(n.likely, n.high); n.low = Math.min(n.low, n.likely) }
      if ('likely' in patch) { n.low = Math.min(n.low, n.likely); n.high = Math.max(n.high, n.likely) }
      if (('low' in patch || 'likely' in patch || 'high' in patch) && (a.source === 'ai' || a.source === 'sample')) n.source = 'user'
      return n
    }),
  }))

  const template = TEMPLATES.find((t) => t.id === venture.template)
  const counts = venture.assumptions.reduce((c, a) => ({ ...c, [a.source]: (c[a.source] || 0) + 1 }), {})

  return (
    <div>
      <PageHeader
        subtitle="Every number the simulator uses, as a range with a source. Nothing reaches the results without passing through this sheet."
        actions={<>
          <Segmented options={['By impact', 'As listed']} value={view} onChange={setView} />
          {template && <Button variant="ghost" onClick={() => update({ assumptions: template.assumptions.map((a) => ({ ...a })) })}><RotateCcw size={14} /> Reset</Button>}
        </>}
      />

      <div className="mb-4 flex flex-wrap gap-2 text-[12.5px]">
        {Object.entries(SOURCES).map(([k, s]) => (
          <span key={k} title={s.help} className="flex items-center gap-1.5"><Badge tone={s.tone}>{s.label}</Badge><span className="num text-ink-3">{counts[k] || 0}</span></span>
        ))}
        <span className="ml-auto flex items-center gap-1.5 text-ink-3"><Info size={13} /> Changing an AI guess marks it as yours. Only experiments mark it as tested.</span>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[920px] text-[13px]">
          <thead>
            <tr className="border-b border-rule text-left text-[11.5px] uppercase tracking-[.06em] text-ink-3">
              <th className="py-3 pl-5 font-normal">Assumption</th>
              <th className="w-[120px] font-normal">Low</th>
              <th className="w-[120px] font-normal">Most likely</th>
              <th className="w-[120px] font-normal">High</th>
              <th className="w-[120px] pl-3 font-normal">Source</th>
              <th className="w-[110px] pr-5 text-right font-normal">Drives outcome</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.key} className="border-b border-rule align-top last:border-0">
                <td className="py-3 pl-5 pr-4">
                  <div className="font-medium">{a.label}{a.per && <span className="font-normal text-ink-3"> / {a.per === 'unit' ? venture.unit : a.per}</span>}</div>
                  <div className="mt-0.5 max-w-[46ch] text-[12px] text-ink-3">{a.note || a.hint}{a.url && a.source === 'benchmark' && <> · <a href={a.url} target="_blank" rel="noreferrer" className="underline decoration-rule-2 underline-offset-2 hover:text-ink">source</a></>}</div>
                </td>
                {['low', 'likely', 'high'].map((f) => (
                  <td key={f} className="py-2.5 pr-2"><NumCell a={a} field={f} onChange={(field, val) => set(a.key, { [field]: val })} /></td>
                ))}
                <td className="py-2.5 pl-3">
                  {a.source === 'test'
                    ? <Badge tone="up">Tested</Badge>
                    : (
                      <select value={a.source} onChange={(e) => set(a.key, { source: e.target.value })} className="h-9 rounded-full bg-sheet px-3 text-[12.5px] shadow-[inset_0_0_0_1px_var(--color-rule-2)] outline-none" aria-label={`${a.label} source`}>
                        {['user', 'ai', 'benchmark', 'sample'].map((s) => <option key={s} value={s}>{SOURCES[s].label}</option>)}
                      </select>
                    )}
                </td>
                <td className="py-3 pr-5 text-right">
                  <div className="num">{pct(share[a.key] || 0)}</div>
                  <div className="mt-1 ml-auto h-1 w-16 rounded-full bg-rule"><div className="h-full rounded-full bg-ink" style={{ width: `${Math.min(100, (share[a.key] || 0) * 250)}%` }} /></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-[13px] text-ink-3">
        <span>Likely values now: {venture.assumptions.slice(0, 4).map((a) => `${a.label.toLowerCase()} ${fmtValue(a, a.likely)}`).join(' · ')}</span>
        <Link to="/app/simulate" className="ml-auto"><Button>Run the simulation</Button></Link>
      </div>
    </div>
  )
}
