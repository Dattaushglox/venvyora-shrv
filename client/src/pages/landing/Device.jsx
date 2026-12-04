import { useEffect, useState } from 'react'

/*
 * A miniature of the real product, told in four chapters:
 *   0 import  → statement rows arrive
 *   1 sort    → every row gets a category + confidence
 *   2 flag    → the one that doesn't fit is highlighted
 *   3 explain → the assistant answers in plain words
 * `auto` cycles the chapters (hero); otherwise the scroll story drives `chapter`.
 */
const ROWS = [
  { m: 'Razorpay payout', d: '02 Dec', a: 48250, c: 'Revenue', p: 0.98 },
  { m: 'AWS India', d: '02 Dec', a: -8420, c: 'Cloud', p: 0.97 },
  { m: 'Swiggy', d: '01 Dec', a: -2310, c: 'Food', p: 0.94 },
  { m: 'Transfer · 0xA3F…91', d: '29 Nov', a: -99000, c: 'Transfer', p: 0.41, flag: true },
  { m: 'Figma', d: '28 Nov', a: -1650, c: 'Software', p: 0.99 },
]
const ANSWER =
  'You spent ₹1,11,380 since 28 Nov. One transfer of ₹99,000 went to a wallet you have never paid before, at 02:14 — that is 11× your usual transfer. I have held it for review.'

const inr = (n) => (n < 0 ? '−' : '+') + '₹' + Math.abs(n).toLocaleString('en-IN')
const LABEL = ['Importing statement', 'Sorting 128 rows', '1 transfer needs review', 'Answer ready']

function useTyped(text, on) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!on) { setN(0); return }
    let i = 0
    const t = setInterval(() => { i += 3; setN(Math.min(i, text.length)); if (i >= text.length) clearInterval(t) }, 22)
    return () => clearInterval(t)
  }, [on, text])
  return text.slice(0, n)
}

export default function Device({ chapter: controlled = 0, auto = false }) {
  const [own, setOwn] = useState(0)
  const chapter = auto ? own : controlled

  useEffect(() => {
    if (!auto) return
    const t = setInterval(() => setOwn((c) => (c + 1) % 4), 3600)
    return () => clearInterval(t)
  }, [auto])

  const typed = useTyped(ANSWER, chapter === 3)
  const visibleRows = chapter === 0 ? 3 : ROWS.length

  return (
    <div className="vy-dev" data-chapter={chapter} aria-label="Preview of the Venvyora app" role="img">
      <div className="vy-dev__top">
        <span className="vy-dev__acct">
          <i />HDFC Savings ··4417
        </span>
        <span className={'vy-dev__state s' + chapter}>
          <b />{LABEL[chapter]}
        </span>
      </div>

      <div className="vy-dev__bal">
        <span>Balance</span>
        <strong className="num">₹8,42,300</strong>
        <em className="num">+12.4% this month</em>
      </div>

      <div className="vy-dev__progress"><i style={{ transform: `scaleX(${chapter === 0 ? 0.62 : 1})` }} /></div>

      <ul className="vy-dev__rows">
        {ROWS.slice(0, visibleRows).map((r, i) => (
          <li key={r.m} className={(r.flag && chapter >= 2 ? 'is-flag ' : '') + (chapter >= 2 && !r.flag ? 'is-dim' : '')} style={{ '--i': i }}>
            <span className="vy-dev__av">{r.m[0]}</span>
            <span className="vy-dev__m">
              {r.m}
              <small>{r.d}</small>
            </span>
            <span className={'vy-dev__cat' + (chapter >= 1 ? ' on' : '')}>
              {r.c}
              <small className="num">{Math.round(r.p * 100)}%</small>
            </span>
            <span className={'vy-dev__amt num' + (r.a > 0 ? ' up' : '')}>{inr(r.a)}</span>
          </li>
        ))}
      </ul>

      <div className={'vy-dev__ai' + (chapter === 3 ? ' on' : '')}>
        <span className="vy-dev__ask">Where did my money go this week?</span>
        <p>{typed}<i className="vy-caret" /></p>
      </div>
    </div>
  )
}
