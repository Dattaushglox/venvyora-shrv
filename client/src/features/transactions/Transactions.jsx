import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, Download, Upload } from 'lucide-react'
import { Card, Input, Badge, Button, Segmented, Empty, cx } from '@/components/ui/index.jsx'
import { useTx } from '@/lib/store.jsx'
import { inr, dateLabel } from '@/lib/insights.js'

const PAGE = 50

function toCSV(rows) {
  const head = ['date', 'time', 'payee', 'narration', 'category', 'amount', 'status', 'reasons']
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  return [head.join(','), ...rows.map((r) => [r.date, r.time, r.payee, r.merchant, r.category, r.amount, r.status, (r.reasons || []).join(' | ')].map(esc).join(','))].join('\n')
}

export default function Transactions() {
  const { tx, loading } = useTx()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const filter = params.get('filter') === 'flagged' ? 'Flagged' : params.get('filter') === 'in' ? 'Money in' : params.get('filter') === 'out' ? 'Money out' : 'All'

  const rows = useMemo(() => {
    const s = q.toLowerCase()
    return [...tx]
      .filter((t) => filter === 'All' || (filter === 'Flagged' ? t.status === 'flagged' : filter === 'Money in' ? t.amount > 0 : t.amount < 0))
      .filter((t) => !s || `${t.payee} ${t.merchant} ${t.category}`.toLowerCase().includes(s))
      .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')))
  }, [tx, q, filter])

  function exportCSV() {
    const url = URL.createObjectURL(new Blob([toCSV(rows)], { type: 'text/csv' }))
    Object.assign(document.createElement('a'), { href: url, download: 'venvyora_transactions.csv' }).click()
    URL.revokeObjectURL(url)
  }

  if (!loading && !tx.length)
    return (
      <Card className="p-10">
        <Empty title="No transactions yet" hint="Import a bank statement and they'll appear here, categorised and checked." />
        <div className="mt-4 text-center"><Link to="/app/import"><Button><Upload size={15} /> Import a statement</Button></Link></div>
      </Card>
    )

  const flaggedCount = tx.filter((t) => t.status === 'flagged').length
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-rule p-4">
        <Segmented
          options={['All', 'Money in', 'Money out', 'Flagged']}
          value={filter}
          onChange={(v) => { setPage(1); setParams(v === 'All' ? {} : { filter: { Flagged: 'flagged', 'Money in': 'in', 'Money out': 'out' }[v] }) }}
        />
        {flaggedCount > 0 && filter !== 'Flagged' && <Badge tone="warn">{flaggedCount} to review</Badge>}
        <Input icon={Search} placeholder="Search payee or category" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} className="ml-auto w-full sm:w-72" />
        <Button variant="white" size="md" onClick={exportCSV}><Download size={15} /> Export</Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13.5px]">
          <thead className="text-[12px] text-ink-3">
            <tr>
              {['Date', 'Payee', 'Category', 'Status', 'Amount'].map((h, i) => (
                <th key={h} className={cx('px-4 py-3 font-normal', i === 4 && 'text-right')}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, page * PAGE).map((t) => (
              <tr key={t.id} className={cx('border-t border-rule align-top hover:bg-wash', t.status === 'flagged' && 'bg-[#fdf8f0]')}>
                <td className="whitespace-nowrap px-4 py-3 text-ink-2">
                  {dateLabel(t.date)}<span className="num block text-[11.5px] text-ink-3">{t.time}</span>
                </td>
                <td className="max-w-[340px] px-4 py-3">
                  <span className="block truncate">{t.payee || t.merchant}</span>
                  <span className="block truncate text-[11.5px] text-ink-3">{t.merchant}</span>
                  {t.status === 'flagged' && t.reasons?.map((r) => <span key={r} className="mt-1 block text-[12px] text-warn">{r}</span>)}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  {t.category}
                  {t.confidence !== undefined && t.confidence !== null && t.confidence < 0.6 && <span className="ml-1.5 text-[11px] text-ink-3">unsure</span>}
                </td>
                <td className="px-4 py-3">
                  <Badge tone={t.status === 'flagged' ? 'warn' : 'soft'}>{t.status === 'flagged' ? 'Review' : 'Cleared'}</Badge>
                </td>
                <td className={cx('num whitespace-nowrap px-4 py-3 text-right', t.amount > 0 && 'text-up')}>{inr(t.amount, { sign: true })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-rule px-4 py-3 text-[12.5px] text-ink-3">
        <span className="num">Showing {Math.min(rows.length, page * PAGE)} of {rows.length}</span>
        {rows.length > page * PAGE && <Button variant="white" size="sm" onClick={() => setPage((p) => p + 1)}>Show more</Button>}
      </div>
    </Card>
  )
}
