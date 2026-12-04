// Pieces for the new features: burn bar, cost breakdown, what runs out first. Data comes from @/lib/sim/next.js.
import { lakh, pct } from '@/lib/venture.jsx'
import { cx } from '@/components/ui/index.jsx'

/** 36 thin bars: red when the month burns cash, green when it adds cash. */
export function BurnBar({ burn, height = 96 }) {
  const max = Math.max(1, ...burn.months.map((x) => Math.abs(x.net)))
  return (
    <div>
      <div className="flex items-center gap-[3px]" style={{ height }} role="img" aria-label={`Monthly cash flow: burns cash for ${burn.burnMonths} months, peak burn ${lakh(-burn.peak)}`}>
        {burn.months.map((x) => (
          <div key={x.m} className="relative h-full flex-1" title={`Month ${x.m}: ${x.net < 0 ? 'burns' : 'adds'} ${lakh(Math.abs(x.net))}`}>
            <span
              className={cx('absolute inset-x-0 rounded-[2px]', x.net < 0 ? 'top-1/2 bg-down/75' : 'bottom-1/2 bg-up/75')}
              style={{ height: `${(Math.abs(x.net) / max) * 50}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-ink-3"><span>M1</span><span>M12</span><span>M24</span><span>M36</span></div>
    </div>
  )
}

/** Startup cost against monthly costs at month 12. */
export function CostBreakdown({ costs }) {
  const max = Math.max(costs.startup, costs.monthlyTotal)
  return (
    <div className="space-y-4">
      <div>
        <div className="flex justify-between text-[12.5px]"><span className="text-ink-2">Launch, one time</span><span className="num">{lakh(costs.startup)}</span></div>
        <div className="mt-1.5 h-3 rounded-full bg-rule"><div className="h-full rounded-full bg-ink" style={{ width: `${(costs.startup / max) * 100}%` }} /></div>
        <p className="mt-1 text-[11.5px] text-ink-3">{pct(costs.startup / costs.capital)} of the {lakh(costs.capital)} you have</p>
      </div>
      <div>
        <div className="flex justify-between text-[12.5px]"><span className="text-ink-2">Every month, at month 12</span><span className="num">{lakh(costs.monthlyTotal)}</span></div>
        <div className="mt-1.5 flex h-3 overflow-hidden rounded-full bg-rule" style={{ width: `${(costs.monthlyTotal / max) * 100}%` }}>
          {costs.monthly.map((c, i) => <span key={c.key} className="h-full" style={{ width: `${(c.value / costs.monthlyTotal) * 100}%`, background: 'var(--color-ink)', opacity: 1 - i * 0.22 }} />)}
        </div>
        <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
          {costs.monthly.map((c, i) => (
            <li key={c.key} className="flex items-center gap-2">
              <i className="size-2 shrink-0 rounded-[2px] bg-ink" style={{ opacity: 1 - i * 0.22 }} />
              <span className="min-w-0 flex-1 truncate text-ink-2">{c.label}</span><span className="num">{lakh(c.value)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** Which limit each future hits first: cash, capacity, reachable market, or none. */
export function RunsOutFirst({ failures }) {
  const tone = { cash: 'bg-down', capacity: 'bg-warn', market: 'bg-ink-2', none: 'bg-up' }
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-rule">
        {failures.first.filter((x) => x.share > 0).map((x) => <span key={x.key} className={tone[x.key]} style={{ width: pct(x.share, 1) }} title={`${x.label}: ${pct(x.share)}`} />)}
      </div>
      <ul className="mt-3 space-y-2">
        {failures.first.filter((x) => x.share > 0 || x.key === 'none').map((x) => (
          <li key={x.key} className="flex items-start gap-2.5 text-[12.5px]">
            <i className={cx('mt-1 size-2 shrink-0 rounded-full', tone[x.key])} />
            <span className="min-w-0 flex-1"><span className="font-medium">{x.label}</span><span className="text-ink-3"> · {x.key === 'none' ? x.detail : `${x.detail}${x.month ? ` Typically month ${x.month}.` : ''}`}</span></span>
            <span className="num">{pct(x.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
