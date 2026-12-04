import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUp, Square, Database, RotateCcw } from 'lucide-react'
import { Card, Button, Badge, cx } from '@/components/ui/index.jsx'
import Mark from '@/components/Mark.jsx'
import { streamChat } from '@/lib/api.js'
import { useTx } from '@/lib/store.jsx'
import { llmContext, summarize, inr, dateLabel } from '@/lib/insights.js'

const GENERAL = ['Explain SIP vs lump sum simply', 'How much emergency fund should I keep?', 'What is a good savings rate in India?']
const GROUNDED = ['Where did most of my money go?', 'Is anything in my statement suspicious?', 'How much did I spend on food each month?', 'Which subscriptions could I cut?']

// tiny markdown: **bold**, bullet lines, paragraphs — enough for chat answers
function Rich({ text }) {
  return text.split(/\n{2,}/).map((block, i) => {
    const lines = block.split('\n')
    const bold = (s) => s.split(/(\*\*[^*]+\*\*)/g).map((p, j) => (p.startsWith('**') ? <strong key={j} className="font-semibold">{p.slice(2, -2)}</strong> : p))
    if (lines.every((l) => /^\s*([-*•]|\d+\.)\s/.test(l)))
      return <ul key={i} className="my-1.5 list-disc space-y-1 pl-5">{lines.map((l, j) => <li key={j}>{bold(l.replace(/^\s*([-*•]|\d+\.)\s/, ''))}</li>)}</ul>
    return <p key={i} className="my-1.5 first:mt-0 last:mb-0">{lines.map((l, j) => <span key={j}>{bold(l)}{j < lines.length - 1 && <br />}</span>)}</p>
  })
}

export default function Assistant() {
  const { tx } = useTx()
  const ctx = useMemo(() => llmContext(tx), [tx])
  const s = useMemo(() => summarize(tx), [tx])
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [meta, setMeta] = useState(null)
  const abort = useRef(null)
  const end = useRef(null)

  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages])

  async function send(text) {
    const content = (text ?? input).trim()
    if (!content || busy) return
    const next = [...messages, { role: 'user', content }]
    setMessages([...next, { role: 'assistant', content: '' }])
    setInput(''); setBusy(true)
    abort.current = new AbortController()
    try {
      const m = await streamChat(
        { messages: next.slice(-12), task: 'chat', context: ctx || undefined },
        (tok) => setMessages((ms) => { const c = [...ms]; c[c.length - 1] = { ...c.at(-1), content: c.at(-1).content + tok }; return c }),
        abort.current.signal
      )
      setMeta(m)
    } catch (e) {
      if (e.name !== 'AbortError')
        setMessages((ms) => [...ms.slice(0, -1), { role: 'assistant', error: true, content: 'I couldn’t reach an AI model. Start the API server and add at least one key (Groq or Gemini) to server/.env — Settings → System status shows what’s missing.' }])
    } finally { setBusy(false) }
  }

  return (
    <div className="grid h-full min-h-0 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="flex min-h-[70vh] flex-col p-0">
        <div className="flex items-center gap-3 border-b border-rule px-5 py-3.5">
          <span className={cx('flex items-center gap-2 text-[13px]', ctx ? 'text-ink' : 'text-ink-3')}>
            <Database size={15} />
            {ctx ? <>Answering from <strong className="font-medium">{s.count} transactions</strong> · {dateLabel(s.from)} – {dateLabel(s.to)}</> : 'No statement imported — answers are general'}
          </span>
          {meta && <Badge tone="soft" className="ml-auto">{meta.provider} · {meta.model} · {meta.ms} ms</Badge>}
          {messages.length > 0 && <button onClick={() => { setMessages([]); setMeta(null) }} className={cx('text-ink-3 hover:text-ink', !meta && 'ml-auto')} aria-label="New chat"><RotateCcw size={15} /></button>}
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-6">
          {messages.length === 0 && (
            <div className="grid h-full place-items-center py-8 text-center">
              <div className="max-w-lg">
                <span className="mx-auto mb-5 grid size-12 place-items-center rounded-full bg-ink text-white"><Mark size={18} /></span>
                <h2 className="text-[26px] tracking-[-.035em]">{ctx ? 'Ask about your money.' : 'Ask anything about money.'}</h2>
                <p className="mt-1.5 text-[14px] text-ink-3">{ctx ? 'Every number in the answer comes from your statement.' : <>For answers about your own spending, <Link to="/app/import" className="text-ink underline underline-offset-4">import a statement</Link> first.</>}</p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  {(ctx ? GROUNDED : GENERAL).map((q) => (
                    <button key={q} onClick={() => send(q)} className="rounded-full bg-sheet px-4 py-2 text-[13px] shadow-[inset_0_0_0_1px_var(--color-rule-2)] transition hover:shadow-[inset_0_0_0_1px_var(--color-ink-3)]">{q}</button>
                  ))}
                </div>
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={cx('flex gap-3', m.role === 'user' && 'justify-end')}>
              {m.role === 'assistant' && <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-ink text-white"><Mark size={11} /></span>}
              <div className={cx('max-w-[78%] text-[14.5px] leading-relaxed',
                m.role === 'user' ? 'rounded-[20px] rounded-br-md bg-ink px-4 py-2.5 text-white' : m.error ? 'rounded-xl bg-[#f9ebe9] px-4 py-3 text-[#8f342b]' : 'pt-0.5')}>
                {m.content ? (m.role === 'assistant' ? <Rich text={m.content} /> : m.content) : <span className="inline-flex gap-1 pt-2">{[0, 1, 2].map((d) => <i key={d} className="size-1.5 animate-pulse rounded-full bg-ink-3" style={{ animationDelay: `${d * 150}ms` }} />)}</span>}
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>

        <form onSubmit={(e) => { e.preventDefault(); send() }} className="m-4 mt-0 flex items-end gap-2 rounded-[22px] bg-sheet p-2 pl-4 shadow-[inset_0_0_0_1px_var(--color-rule-2)] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-ink)]">
          <textarea
            rows={1} value={input} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            placeholder={ctx ? 'Ask about your spending, a payee, a month…' : 'Ask a money question…'}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2.5 text-[14.5px] outline-none placeholder:text-ink-3"
          />
          {busy
            ? <Button type="button" onClick={() => abort.current?.abort()} className="size-10 !px-0" aria-label="Stop"><Square size={13} /></Button>
            : <Button type="submit" className="size-10 !px-0" disabled={!input.trim()} aria-label="Send"><ArrowUp size={17} /></Button>}
        </form>
      </Card>

      <aside className="hidden content-start gap-4 xl:grid">
        <Card>
          <p className="text-[12px] uppercase tracking-[.08em] text-ink-3">What the assistant sees</p>
          {s ? (
            <dl className="mt-3 grid gap-2.5 text-[13.5px]">
              {[['Money in', inr(s.inflow, { compact: true })], ['Money out', inr(s.outflow, { compact: true })], ['Top category', s.categories[0]?.name], ['Flagged', `${s.flagged.length} transactions`]].map(([l, v]) => (
                <div key={l} className="flex justify-between"><dt className="text-ink-3">{l}</dt><dd className="num">{v}</dd></div>
              ))}
            </dl>
          ) : <p className="mt-2 text-[13.5px] text-ink-3">Nothing yet.</p>}
          <p className="mt-4 border-t border-rule pt-3 text-[12px] leading-relaxed text-ink-3">Only totals, categories, flagged items and the 25 latest transactions are sent — never your full statement.</p>
        </Card>
      </aside>
    </div>
  )
}
