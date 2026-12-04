import { useEffect, useState } from 'react'

/*
 * A miniature of the real product, told in four chapters:
 *   0 describe → the idea becomes an assumption sheet, every number a range
 *   1 source   → each assumption shows where it came from and how much it matters
 *   2 stress   → the riskiest untested guess is highlighted
 *   3 explain  → the advisor says what to test first
 * `auto` cycles the chapters (hero); otherwise the scroll story drives `chapter`.
 */
const ROWS = [
  { m: 'Price per bowl', d: '₹199 – ₹269', a: '₹229', c: 'You', p: 0.22 },
  { m: 'Cost to win a customer', d: '₹120 – ₹400', a: '₹220', c: 'AI guess', p: 0.15, flag: true },
  { m: 'Orders per customer', d: '2 – 5 a month', a: '3.2×', c: 'AI guess', p: 0.12 },
  { m: 'Customers lost monthly', d: '12% – 28%', a: '18%', c: 'AI guess', p: 0.1 },
  { m: 'Kitchen capacity', d: '4,500 – 7,500 a month', a: '6,000', c: 'You', p: 0.08 },
]
const ANSWER =
  'Your plan is 29% evidence and 71% guesswork. The guess that matters most is the cost to win a customer, ₹220. Run a ₹5,000 ad test this week: it costs less than two days of rent and turns that guess into a fact.'
const SURVIVAL = ['—', '69%', '51%', '69%']
const SUB = ['drafting assumptions…', '2,000 simulated futures', 'with a competitor price cut', '29% evidence · 71% guesswork']

const LABEL = ['Reading the idea', 'Ranges and sources', 'Riskiest guess found', 'Advice ready']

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
    <div className="vy-dev" data-chapter={chapter} aria-label="Preview of the Venvyora app testing a cloud kitchen idea" role="img">
      <div className="vy-dev__top">
        <span className="vy-dev__acct">
          <i />Millet bowl kitchen · Chennai
        </span>
        <span className={'vy-dev__state s' + chapter}>
          <b />{LABEL[chapter]}
        </span>
      </div>

      <div className="vy-dev__bal">
        <span>Survives three years</span>
        <strong className="num">{SURVIVAL[chapter]}</strong>
        <em className={'num' + (chapter === 2 ? ' is-down' : '')}>{SUB[chapter]}</em>
      </div>

      <div className="vy-dev__progress"><i style={{ transform: `scaleX(${chapter === 0 ? 0.62 : 1})` }} /></div>

      <ul className="vy-dev__rows">
        {ROWS.slice(0, visibleRows).map((r, i) => (
          <li key={r.m} className={(r.flag && chapter >= 2 ? 'is-flag ' : '') + (chapter >= 2 && !r.flag ? 'is-dim' : '')} style={{ '--i': i }}>
            <span className="vy-dev__av">{r.m[0]}</span>
            <span className="vy-dev__m">
              {r.m}
              <small className="num">{r.d}</small>
            </span>
            <span className={'vy-dev__cat' + (chapter >= 1 ? ' on' : '')}>
              {r.c}
              <small className="num">{Math.round(r.p * 100)}%</small>
            </span>
            <span className="vy-dev__amt num">{r.a}</span>
          </li>
        ))}
      </ul>

      <div className={'vy-dev__ai' + (chapter === 3 ? ' on' : '')}>
        <span className="vy-dev__ask">What should I test first?</span>
        <p>{typed}<i className="vy-caret" /></p>
      </div>
    </div>
  )
}
