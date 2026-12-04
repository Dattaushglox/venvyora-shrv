import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowUpRight } from 'lucide-react'
import Mark from '../../components/Mark.jsx'
import Device from './Device.jsx'
import LedgerField from './futures/LedgerField.jsx'
import { SheetViz, FanViz, TornadoViz, EvidenceViz, StressViz, StrategyViz, PanelViz, CouncilViz } from './Diagrams.jsx'
import { useAuth } from '../../lib/auth.jsx'
import './landing.css'

gsap.registerPlugin(ScrollTrigger)

/** Heading whose lines rise out of a mask. Pass serif=true lines as [text, true]. */
function Lines({ lines }) {
  return lines.map((l) => {
    const [text, serif] = Array.isArray(l) ? l : [l, false]
    return (
      <span className="vy-line" key={text}>
        <span className={'vy-line__in' + (serif ? ' vy-serif' : '')}>{text}</span>
      </span>
    )
  })
}

const STEPS = [
  { tag: 'Describe', title: 'Start with a paragraph.', body: 'Who it is for, what you sell, how. The AI drafts every number the business depends on — price, cost to win a customer, repeat rate, capacity — as a range, not a guess dressed up as a fact.' },
  { tag: 'Source', title: 'Every number shows where it came from.', body: 'Your estimate, a benchmark, an AI guess or a tested fact. And beside each one: how much it actually moves the outcome.' },
  { tag: 'Stress', title: 'Two thousand futures, then the bad ones.', body: 'A Monte Carlo engine runs the business month by month for three years. Switch on a price war or a downturn, compare six strategies on the same futures, and watch survival move.' },
  { tag: 'Validate', title: 'Test the guess that matters most.', body: 'The AI Council names the assumption that kills you; a cheap real experiment tests it. Enter the result, the range narrows, and your Evidence Score climbs.' },
]

const TILES = [
  { viz: SheetViz, size: 'wide', title: 'An assumption sheet you can argue with.', body: 'Every input is low / likely / high with a source. Nothing reaches the results without passing through it — the AI drafts, it never calculates.' },
  { viz: FanViz, title: 'A range, not one confident line.', body: 'Cash over 36 months across 2,000 simulated futures, with P10, P50 and P90.' },
  { viz: PanelViz, title: 'Price it before they see your price.', body: 'A customer panel answers four Van Westendorp questions. The curves give the range people accept.' },
  { viz: TornadoViz, title: 'What kills you, ranked.', body: 'Sensitivity, failure causes and what runs out first: cash, capacity or market.' },
  { viz: StressViz, title: 'A stress lab for bad news.', body: 'Price wars, supply costs, slumps, late funding, plus Downturn and Boom markets.' },
  { viz: StrategyViz, size: 'wide', title: 'Six strategies, the same futures.', body: 'Lean, aggressive, premium, value, raise — each runs on identical simulated futures, so the recommended plan wins on the plan, not on luck.' },
  { viz: EvidenceViz, title: 'The Evidence Score.', body: 'High survival on guesses reads “Unproven”. Each real experiment moves the score.' },
  { viz: CouncilViz, size: 'full', title: 'AI analysts argue. The simulation keeps score.', body: 'Four AI analysts attack the idea from every side, and an investment committee writes the verdict — never more optimistic than the 2,000 futures allow. It runs across several AI providers, and the sample startups answer instantly from cache.' },
]

function useActiveStep(count) {
  const [active, setActive] = useState(0)
  const refs = useRef([])
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number(e.target.dataset.step))),
      { rootMargin: '-45% 0px -45% 0px' }
    )
    refs.current.slice(0, count).forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [count])
  return { active, refs }
}

export default function Landing() {
  const root = useRef(null)
  const { user } = useAuth()
  const { active, refs } = useActiveStep(STEPS.length)
  const [scrolled, setScrolled] = useState(false)
  const [war, setWar] = useState(false)
  const [tally, setTally] = useState({ run: 0, alive: 0 })
  const [section, setSection] = useState('hero')
  useEffect(() => {
    // which section is in the middle of the screen drives the background sheet
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => { if (e.isIntersecting) setSection(e.target.dataset.scene) }),
      { rootMargin: '-50% 0px -50% 0px' },
    )
    root.current?.querySelectorAll('[data-scene]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
  const scene = section === 'story' ? `story-${active}` : section

  useEffect(() => {
    document.title = 'Venvyora — test the idea before the money'
    const on = () => setScrolled(window.scrollY > 12)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  useLayoutEffect(() => {
    let mm
    const ctx = gsap.context(() => {
      mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const q = gsap.utils.selector(root)
        gsap.timeline({ defaults: { ease: 'expo.out', duration: 1.5 } })
          .from(q('.vy-hero .vy-line__in'), { yPercent: 115, stagger: 0.12 })
          .from(q('.vy-hero__sub, .vy-hero__ctas, .vy-sheet'), { autoAlpha: 0, y: 18, stagger: 0.08, duration: 1.1 }, '-=1.1')
          .from(q('.vy-hero__device'), { autoAlpha: 0, y: 48, duration: 1.4 }, '-=1.15')
          .from(q('.vy-nav'), { autoAlpha: 0, y: -10, duration: 1 }, 0.15)

        q('[data-rise]').forEach((el) =>
          gsap.from(el.querySelectorAll('.vy-line__in'), {
            yPercent: 110, stagger: 0.1, duration: 1.3, ease: 'expo.out',
            scrollTrigger: { trigger: el, start: 'top 84%', once: true },
          })
        )
        gsap.from(q('.vy-tile'), {
          autoAlpha: 0, y: 32, duration: 1.1, ease: 'expo.out', stagger: 0.07,
          scrollTrigger: { trigger: q('.vy-bento')[0], start: 'top 80%', once: true },
        })
        q('[data-count]').forEach((el) => {
          const end = Number(el.dataset.count)
          const o = { v: 0 }
          gsap.to(o, {
            v: end, duration: 1.6, ease: 'power3.out',
            scrollTrigger: { trigger: el, start: 'top 90%', once: true },
            onUpdate: () => (el.textContent = Math.round(o.v).toLocaleString('en-IN')),
          })
        })
      })
    }, root)
    document.fonts?.ready.then(() => ScrollTrigger.refresh())
    return () => { mm?.revert(); ctx.revert() }
  }, [])

  return (
    <div className="vy grain" ref={root}>
      <LedgerField scene={scene} war={war} onTally={setTally} />
      <a className="vy-skip" href="#main">Skip to content</a>

      <header className={'vy-nav' + (scrolled ? ' is-scrolled' : '')}>
        <Link to="/" className="vy-brand" aria-label="Venvyora home">
          <Mark size={20} />
          <span>Venvyora</span>
          <span className="vy-brand__by">by Midnight Syntax</span>
        </Link>
        <nav aria-label="Primary">
          <ul>
            <li><a href="#story">How it works</a></li>
            <li><a href="#features">Features</a></li>
            <li><a href="#under">Under the hood</a></li>
            {user
              ? <li><Link to="/app" className="vy-nav__cta">Open dashboard</Link></li>
              : <>
                  <li><Link to="/login">Sign in</Link></li>
                  <li><Link to="/login?mode=signup" className="vy-nav__cta">Get started</Link></li>
                </>}
          </ul>
        </nav>
      </header>

      <main id="main">
        {/* 1 · hero */}
        <section className="vy-hero" data-scene="hero" aria-labelledby="hero-title">
          <div className="vy-hero__copy">
            <h1 id="hero-title" className="vy-display">
              <Lines lines={['Test the idea,', ['before the money.', true]]} />
            </h1>
            <p className="vy-hero__sub">
              Venvyora turns a startup idea into an assumption sheet, simulates two thousand futures, compares six strategies, and tells you which guess to test before you spend real money.
            </p>
            <div className="vy-hero__ctas">
              <Link to={user ? '/app' : '/login'} className="vy-btn vy-btn--primary">
                {user ? 'Open dashboard' : 'Sign in'} <ArrowUpRight size={16} />
              </Link>
              <a href="#story" className="vy-btn vy-btn--ghost">See how it works</a>
            </div>
          </div>
          <aside className="vy-sheet" aria-label="Live demo: simulated futures">
            <div className="vy-sheet__top">
              <div>
                <p className="vy-sheet__label">Survive three years</p>
                <p className="vy-sheet__big num">{tally.run ? `${Math.round((tally.alive / tally.run) * 100)}%` : '—'}</p>
              </div>
              <button type="button" className="vy-switch" role="switch" aria-checked={war} onClick={() => setWar((x) => !x)}>
                <span className="vy-switch__track"><span className="vy-switch__knob" /></span>
                <span>Price war {war ? 'on' : 'off'}</span>
              </button>
            </div>
            <p className="vy-sheet__hint">
              The sheet behind this page is the sample cloud kitchen, run by the real engine: every row is one future, green for each year it survives, red when the cash runs out.
              Sweep across it, then start a price war. <span className="num">{tally.run.toLocaleString('en-IN')}</span> futures run.
            </p>
          </aside>
          <div className="vy-hero__device"><Device auto /></div>
        </section>

        {/* 2 · story on one device */}
        <section className="vy-story" data-scene="story" id="story" aria-labelledby="story-title">
          <h2 id="story-title" className="vy-h2" data-rise>
            <Lines lines={['From a paragraph', ['to a plan you can defend.', true]]} />
          </h2>
          <div className="vy-story__grid">
            <ol className="vy-story__steps">
              {STEPS.map((s, i) => (
                <li key={s.tag} data-step={i} ref={(el) => (refs.current[i] = el)} className={'vy-step' + (i === active ? ' is-on' : '')}>
                  <span className="vy-step__tag"><b className="num">0{i + 1}</b>{s.tag}</span>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </li>
              ))}
            </ol>
            <div className="vy-story__device">
              <Device chapter={active} />
              <ol className="vy-story__dots" aria-hidden="true">
                {STEPS.map((s, i) => <li key={s.tag} className={i === active ? 'is-on' : ''} />)}
              </ol>
            </div>
          </div>
        </section>

        {/* 3 · bento */}
        <section className="vy-how" data-scene="features" id="features" aria-labelledby="how-title">
          <h2 id="how-title" className="vy-h2" data-rise>
            <Lines lines={['Honest about what', ['you don’t know yet.', true]]} />
          </h2>
          <div className="vy-bento">
            {TILES.map(({ viz: Viz, ...t }) => (
              <article key={t.title} className={'vy-tile' + (t.size ? ' is-' + t.size : '')}>
                <div className="vy-tile__viz"><Viz /></div>
                <h3>{t.title}</h3>
                <p>{t.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 4 · under the hood: facts about the build, not invented traction */}
        <section className="vy-proof" data-scene="under" id="under" aria-labelledby="proof-title">
          <div className="vy-proof__head">
            <h2 id="proof-title">Under the hood</h2>
            <p>React · Express · Supabase · FastAPI. Everything below ships in this build.</p>
          </div>
          <dl className="vy-stats">
            <div><dt>simulated futures per run</dt><dd className="num"><span data-count="2000">2,000</span></dd></div>
            <div><dt>months modelled, month by month</dt><dd className="num"><span data-count="36">36</span></dd></div>
            <div><dt>AI providers in the fallback chain</dt><dd className="num"><span data-count="6">6</span></dd></div>
            <div className="is-ok"><dt>numbers the AI makes up</dt><dd className="num"><span data-count="0">0</span></dd></div>
          </dl>
        </section>

        {/* 5 · close */}
        <section className="vy-end" data-scene="end" aria-labelledby="end-title">
          <h2 id="end-title" className="vy-display vy-end__title" data-rise>
            <Lines lines={['Fail on paper,', ['not in real life.', true]]} />
          </h2>
          <div className="vy-hero__ctas vy-end__ctas">
            <Link to="/login?mode=signup" className="vy-btn vy-btn--primary vy-btn--lg">Test your idea <ArrowUpRight size={18} /></Link>
            <Link to="/login" className="vy-btn vy-btn--ghost vy-btn--lg">I already have one</Link>
          </div>
        </section>
      </main>

      <footer className="vy-foot">
        <span className="vy-brand"><Mark size={18} /> Venvyora</span>
        <p>Built by team Midnight Syntax for the FinTech &amp; Business Innovation track — AI startup validation and market simulation.</p>
        <nav aria-label="Footer">
          <a href="#story">How it works</a>
          <a href="#features">Features</a>
          <Link to="/login">Sign in</Link>
        </nav>
      </footer>
    </div>
  )
}
