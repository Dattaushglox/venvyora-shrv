import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowUpRight } from 'lucide-react'
import Mark from '../../components/Mark.jsx'
import Device from './Device.jsx'
import { SortViz, OutlierViz, ForecastViz, ScoreViz, RouterViz, PrivacyViz } from './Diagrams.jsx'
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
  { tag: 'Import', title: 'Drop in a statement.', body: 'A CSV from any Indian bank, or rows from your own app. Debit and credit columns are matched for you.' },
  { tag: 'Sort', title: 'Every rupee gets a place.', body: 'Each transaction is given a category and a confidence. Anything under 60% is left for you to confirm, never guessed.' },
  { tag: 'Flag', title: 'The odd one stands out.', body: 'A model learns what normal looks like for this account. A payment that does not fit is held for review, with the reason shown.' },
  { tag: 'Explain', title: 'Ask, and get a straight answer.', body: 'The assistant reads your actual numbers before it replies. If it does not have the data, it says so.' },
]

const TILES = [
  { viz: SortViz, size: 'wide', title: 'Categories you can trust.', body: 'Every label comes with how sure it is. Low-confidence rows wait for you instead of polluting your reports.' },
  { viz: OutlierViz, title: 'Unusual, explained.', body: 'Isolation-forest scoring flags payments that break the pattern, and says by how much.' },
  { viz: ForecastViz, title: 'The next three months.', body: 'A forecast with an honest range, not a single confident line.' },
  { viz: ScoreViz, title: 'A score you can argue with.', body: 'A 300–900 health score where every point is traced to a reason you can read.' },
  { viz: PrivacyViz, title: 'Your rows. Only yours.', body: 'Row-level security in the database itself. Another account cannot read your data, even by mistake.' },
  { viz: RouterViz, size: 'full', title: 'Answers that don’t go down.', body: 'Requests route across several AI providers. If one is slow or out, the next one answers, and the app tells you which.' },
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

  useEffect(() => {
    document.title = 'Venvyora — money, understood'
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
          .from(q('.vy-hero__sub, .vy-hero__ctas, .vy-hero__meta'), { autoAlpha: 0, y: 18, stagger: 0.08, duration: 1.1 }, '-=1.1')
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
            onUpdate: () => (el.textContent = Math.round(o.v)),
          })
        })
      })
    }, root)
    document.fonts?.ready.then(() => ScrollTrigger.refresh())
    return () => { mm?.revert(); ctx.revert() }
  }, [])

  return (
    <div className="vy grain" ref={root}>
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
        <section className="vy-hero" aria-labelledby="hero-title">
          <div className="vy-hero__copy">
            <h1 id="hero-title" className="vy-display">
              <Lines lines={['Money,', ['understood.', true]]} />
            </h1>
            <p className="vy-hero__sub">
              Venvyora reads your statements, puts every rupee in its place, flags what looks wrong and answers in plain words.
            </p>
            <div className="vy-hero__ctas">
              <Link to={user ? '/app' : '/login'} className="vy-btn vy-btn--primary">
                {user ? 'Open dashboard' : 'Sign in'} <ArrowUpRight size={16} />
              </Link>
              <a href="#story" className="vy-btn vy-btn--ghost">See how it works</a>
            </div>
            <p className="vy-hero__meta"><i /> Live preview — this is the real interface, running on sample data.</p>
          </div>
          <div className="vy-hero__device"><Device auto /></div>
        </section>

        {/* 2 · story on one device */}
        <section className="vy-story" id="story" aria-labelledby="story-title">
          <h2 id="story-title" className="vy-h2" data-rise>
            <Lines lines={['From a messy statement', ['to a straight answer.', true]]} />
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
        <section className="vy-how" id="features" aria-labelledby="how-title">
          <h2 id="how-title" className="vy-h2" data-rise>
            <Lines lines={['Built to be right,', ['and to say when it isn’t.', true]]} />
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
        <section className="vy-proof" id="under" aria-labelledby="proof-title">
          <div className="vy-proof__head">
            <h2 id="proof-title">Under the hood</h2>
            <p>React · Express · Supabase · FastAPI. Everything below ships in this build.</p>
          </div>
          <dl className="vy-stats">
            <div><dt>AI providers in the fallback chain</dt><dd className="num"><span data-count="6">6</span></dd></div>
            <div><dt>models in the ML service</dt><dd className="num"><span data-count="5">5</span></dd></div>
            <div><dt>score range, every point explained</dt><dd className="num">300–900</dd></div>
            <div className="is-ok"><dt>rows another account can read</dt><dd className="num"><span data-count="0">0</span></dd></div>
          </dl>
        </section>

        {/* 5 · close */}
        <section className="vy-end" aria-labelledby="end-title">
          <h2 id="end-title" className="vy-display vy-end__title" data-rise>
            <Lines lines={['Know where', ['it went.', true]]} />
          </h2>
          <div className="vy-hero__ctas vy-end__ctas">
            <Link to="/login?mode=signup" className="vy-btn vy-btn--primary vy-btn--lg">Create an account <ArrowUpRight size={18} /></Link>
            <Link to="/login" className="vy-btn vy-btn--ghost vy-btn--lg">I already have one</Link>
          </div>
        </section>
      </main>

      <footer className="vy-foot">
        <span className="vy-brand"><Mark size={18} /> Venvyora</span>
        <p>Built by team Midnight Syntax for the FinTech &amp; Business Innovation track.</p>
        <nav aria-label="Footer">
          <a href="#story">How it works</a>
          <a href="#features">Features</a>
          <Link to="/login">Sign in</Link>
        </nav>
      </footer>
    </div>
  )
}
