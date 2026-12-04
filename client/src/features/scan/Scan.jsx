import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, Loader2, Check, Plus, Trash2, ScanLine, AlertCircle } from 'lucide-react'
import { Card, CardHead, Button, Badge, Circle, cx } from '@/components/ui/index.jsx'
import { useTx } from '@/lib/store.jsx'
import { CATEGORIES } from '@/lib/localml.js'
import { inr } from '@/lib/insights.js'

const BASE = import.meta.env.VITE_API_URL || ''
const SAMPLE = './samples/receipt_sample.jpg'

function Field({ label, children, wide }) {
  return (
    <label className={cx('grid gap-1.5', wide && 'col-span-2')}>
      <span className="text-[12px] text-ink-3">{label}</span>
      {children}
    </label>
  )
}
const inputCls = 'h-10 rounded-xl bg-sheet px-3 text-[14px] shadow-[inset_0_0_0_1px_var(--color-rule-2)] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-ink)]'

export default function Scan() {
  const { add } = useTx()
  const [img, setImg] = useState(null) // { file, url }
  const [state, setState] = useState('idle') // idle | reading | done | error | saved
  const [data, setData] = useState(null)
  const [meta, setMeta] = useState(null)
  const [error, setError] = useState('')
  const input = useRef(null)

  function pick(file) {
    if (!file) return
    if (!file.type.startsWith('image/')) { setError('Use a photo or screenshot (PNG, JPG or WEBP). For a PDF, screenshot the page.'); setState('error'); return }
    setImg({ file, url: URL.createObjectURL(file) }); setData(null); setState('idle'); setError('')
  }
  async function sample() {
    const b = await (await fetch(SAMPLE)).blob()
    pick(new File([b], 'receipt_sample.jpg', { type: 'image/jpeg' }))
  }

  async function read() {
    setState('reading'); setError('')
    try {
      const fd = new FormData()
      fd.append('file', img.file)
      fd.append('prompt', 'extract')
      const r = await fetch(`${BASE}/api/ai/vision`, { method: 'POST', body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || `The server answered ${r.status}`)
      setData({ ...j.data, line_items: j.data.line_items || [] })
      setMeta({ provider: j.provider, model: j.model, ms: j.ms })
      setState('done')
    } catch (e) {
      setError(/No LLM provider|All LLM providers failed|Failed to fetch|500|502|503|504/.test(e.message)
        ? 'Reading receipts needs the API server running with an image-capable model. Add GEMINI_API_KEY to server/.env, then check Settings → System status.'
        : e.message)
      setState('error')
    }
  }

  const set = (k) => (e) => setData((d) => ({ ...d, [k]: e.target.type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value }))
  const setItem = (i, k) => (e) => setData((d) => ({ ...d, line_items: d.line_items.map((it, j) => (j === i ? { ...it, [k]: k === 'description' ? e.target.value : Number(e.target.value) } : it)) }))
  const itemsTotal = data?.line_items?.reduce((s, it) => s + (Number(it.amount) || 0), 0) || 0
  const mismatch = data?.subtotal && Math.abs(itemsTotal - data.subtotal) > 1

  async function save() {
    await add({
      date: data.date || new Date().toISOString().slice(0, 10),
      time: null,
      merchant: `RECEIPT-${(data.vendor || 'Unknown').toUpperCase()}`,
      payee: data.vendor || 'Unknown',
      category: data.category || 'Other',
      confidence: data.confidence ?? 0.8,
      amount: -Math.abs(Number(data.total) || 0),
      status: 'cleared',
      reasons: [],
      source: 'receipt',
      extra: { gstin: data.gstin, invoice_no: data.invoice_no, tax: data.tax, items: data.line_items },
    })
    setState('saved')
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
      <Card className="p-6">
        <CardHead title="Scan a receipt or invoice" meta="A photo is enough. Fields are read by AI and you check them before anything is saved." />
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]) }}
          className="relative grid min-h-[380px] w-full place-items-center overflow-hidden rounded-[18px] border border-dashed border-rule-2 bg-wash transition hover:border-ink-3"
        >
          {img ? (
            <>
              <img src={img.url} alt="Receipt to scan" className="max-h-[520px] w-auto object-contain" />
              {state === 'reading' && <span className="absolute inset-x-0 top-0 h-1/3 animate-[scan_1.6s_ease-in-out_infinite] bg-gradient-to-b from-transparent via-ink/10 to-transparent" />}
            </>
          ) : (
            <span className="grid place-items-center gap-3 p-8 text-center">
              <Circle ink size={48}><Camera size={20} /></Circle>
              <span className="text-[15px] font-medium">Drop a photo, or click to choose</span>
              <span className="text-[13px] text-ink-3">PNG, JPG or WEBP · up to 8 MB</span>
            </span>
          )}
        </button>
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files[0])} />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button onClick={sample} className="text-[13px] font-medium underline decoration-rule-2 underline-offset-4 hover:decoration-ink">Use the sample receipt</button>
          <Button disabled={!img || state === 'reading'} onClick={read}>
            {state === 'reading' ? <><Loader2 size={16} className="animate-spin" /> Reading</> : <><ScanLine size={16} /> Read receipt</>}
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        {state === 'error' && (
          <div className="flex gap-3 rounded-xl bg-[#f9ebe9] p-4 text-[13.5px] text-[#8f342b]">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span>{error} {error.includes('Settings') && <Link to="/app/settings" className="font-medium underline">Open status</Link>}</span>
          </div>
        )}
        {!data && state !== 'error' && (
          <div className="grid h-full min-h-[380px] place-items-center text-center">
            <div className="max-w-xs">
              <p className="text-[15px] font-medium">Extracted fields appear here</p>
              <p className="mt-1 text-[13.5px] text-ink-3">Vendor, date, GSTIN, tax and every line item, ready to edit and save as a transaction.</p>
            </div>
          </div>
        )}
        {data && (
          <>
            <CardHead title={data.vendor || 'Receipt'} meta={meta && `Read by ${meta.provider} · ${meta.model} · ${(meta.ms / 1000).toFixed(1)} s`}>
              {data.confidence !== undefined && <Badge tone={data.confidence >= 0.8 ? 'up' : 'warn'}>{Math.round(data.confidence * 100)}% sure</Badge>}
            </CardHead>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Vendor" wide><input className={inputCls} value={data.vendor || ''} onChange={set('vendor')} /></Field>
              <Field label="Date"><input type="date" className={inputCls} value={data.date || ''} onChange={set('date')} /></Field>
              <Field label="Category">
                <select className={inputCls} value={data.category || 'Other'} onChange={set('category')}>
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Invoice no."><input className={inputCls} value={data.invoice_no || ''} onChange={set('invoice_no')} /></Field>
              <Field label="GSTIN"><input className={cx(inputCls, 'mono')} value={data.gstin || ''} onChange={set('gstin')} /></Field>
            </div>

            <div className="mt-5 rounded-2xl shadow-[inset_0_0_0_1px_var(--color-rule)]">
              <div className="grid grid-cols-[1fr_56px_100px_32px] gap-2 border-b border-rule px-3 py-2 text-[12px] text-ink-3"><span>Item</span><span>Qty</span><span className="text-right">Amount</span><span /></div>
              {data.line_items.map((it, i) => (
                <div key={i} className="grid grid-cols-[1fr_56px_100px_32px] items-center gap-2 px-3 py-1.5">
                  <input className="h-8 bg-transparent text-[13.5px] outline-none" value={it.description || ''} onChange={setItem(i, 'description')} />
                  <input type="number" className="num h-8 bg-transparent text-[13.5px] outline-none" value={it.qty ?? ''} onChange={setItem(i, 'qty')} />
                  <input type="number" className="num h-8 bg-transparent text-right text-[13.5px] outline-none" value={it.amount ?? ''} onChange={setItem(i, 'amount')} />
                  <button className="grid place-items-center text-ink-3 hover:text-down" onClick={() => setData((d) => ({ ...d, line_items: d.line_items.filter((_, j) => j !== i) }))} aria-label="Remove item"><Trash2 size={14} /></button>
                </div>
              ))}
              <button className="flex w-full items-center gap-2 border-t border-rule px-3 py-2.5 text-[13px] text-ink-2 hover:text-ink" onClick={() => setData((d) => ({ ...d, line_items: [...d.line_items, { description: '', qty: 1, amount: 0 }] }))}>
                <Plus size={14} /> Add item
              </button>
            </div>

            <dl className="mt-4 grid gap-1.5 text-[13.5px]">
              <div className="flex justify-between"><dt className="text-ink-3">Items add up to</dt><dd className={cx('num', mismatch && 'text-warn')}>{inr(itemsTotal)}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-ink-3">Subtotal</dt><dd><input type="number" className="num w-28 bg-transparent text-right outline-none" value={data.subtotal ?? ''} onChange={set('subtotal')} /></dd></div>
              <div className="flex items-center justify-between"><dt className="text-ink-3">Tax (GST)</dt><dd><input type="number" className="num w-28 bg-transparent text-right outline-none" value={data.tax ?? ''} onChange={set('tax')} /></dd></div>
              <div className="flex items-center justify-between border-t border-rule pt-2 text-[16px]"><dt>Total</dt><dd><input type="number" className="num w-32 bg-transparent text-right font-medium outline-none" value={data.total ?? ''} onChange={set('total')} /></dd></div>
            </dl>
            {mismatch && <p className="mt-2 text-[12.5px] text-warn">Line items don't add up to the subtotal. Check the amounts before saving.</p>}

            <div className="mt-5 flex justify-end gap-2">
              {state === 'saved'
                ? <Link to="/app/transactions"><Button variant="white"><Check size={15} /> Saved · view transactions</Button></Link>
                : <Button onClick={save} disabled={!data.total}><Plus size={15} /> Add as transaction</Button>}
            </div>
          </>
        )}
      </Card>
    </div>
  )
}
