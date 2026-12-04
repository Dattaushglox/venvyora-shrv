import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Check, Loader2, AlertCircle } from 'lucide-react'
import Mark from '../components/Mark.jsx'
import { useAuth } from '../lib/auth.jsx'
import './login.css'

const USER_RE = /^[a-z0-9_.]{3,20}$/

function greeting(d = new Date()) {
  const h = d.getHours()
  return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function strength(pw) {
  let s = 0
  if (pw.length >= 8) s++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
  if (/\d/.test(pw)) s++
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 14) s++
  return { score: s, label: ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][s] }
}

// the left panel: simulated futures arriving one by one — gentle, believable motion
const FEED = [
  ['Future #1,204', 'break-even month 5'], ['Future #1,205', 'cash out, month 4'], ['Future #1,206', 'break-even month 7'],
  ['Future #1,207', 'break-even month 6'], ['Future #1,208', 'capacity full, month 11'], ['Future #1,209', 'break-even month 4'],
  ['Future #1,210', 'cash out, month 3'], ['Future #1,211', 'break-even month 6'], ['Future #1,212', 'break-even month 8'], ['Future #1,213', 'break-even month 5'],
]
function useFeed() {
  const [rows, setRows] = useState(() => FEED.slice(0, 5).map((r, i) => ({ k: i, r })))
  useEffect(() => {
    let n = 5
    const t = setInterval(() => {
      setRows((rs) => [{ k: n, r: FEED[n % FEED.length] }, ...rs].slice(0, 5))
      n++
    }, 2600)
    return () => clearInterval(t)
  }, [])
  return rows
}

export default function Login() {
  const { user, demo, signIn, signUp } = useAuth()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const loc = useLocation()
  const mode = params.get('mode') === 'signup' ? 'signup' : 'signin'

  const [form, setForm] = useState({ name: '', username: '', password: '' })
  const [touched, setTouched] = useState({})
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const [remember, setRemember] = useState(true)
  const [status, setStatus] = useState('idle') // idle | loading | error | success
  const [error, setError] = useState('')
  const [pwFocus, setPwFocus] = useState(false)
  const [now, setNow] = useState(new Date())
  const formRef = useRef(null)
  const feed = useFeed()

  useEffect(() => { document.title = (mode === 'signup' ? 'Create account' : 'Sign in') + ' · Venvyora' }, [mode])
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => { setError(''); setStatus('idle'); setTouched({}) }, [mode])

  const uname = form.username.trim().toLowerCase()
  const errs = useMemo(() => ({
    name: mode === 'signup' && form.name.trim().length < 2 ? 'Tell us what to call you.' : '',
    username: !uname ? 'Enter your username.' : mode === 'signup' && !USER_RE.test(uname) ? '3–20 characters: letters, numbers, _ or .' : '',
    password: !form.password ? 'Enter your password.' : mode === 'signup' && form.password.length < 8 ? 'Use at least 8 characters.' : '',
  }), [form, mode, uname])
  const pw = strength(form.password)
  const valid = !errs.name && !errs.username && !errs.password

  if (user && status !== 'success') return <Navigate to="/app" replace />

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); if (status === 'error') setStatus('idle') }
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }))
  const checkCaps = (e) => setCaps(e.getModifierState?.('CapsLock'))

  async function submit(e) {
    e.preventDefault()
    setTouched({ name: true, username: true, password: true })
    if (!valid) { shake(); return }
    setStatus('loading'); setError('')
    const { error } = mode === 'signin'
      ? await signIn(uname, form.password)
      : await signUp(uname, form.password, form.name.trim())
    if (error) { setStatus('error'); setError(error.message); shake(); return }
    if (!remember) sessionStorage.setItem('vy.forget', '1')
    setStatus('success')
    setTimeout(() => nav(loc.state?.from || '/app', { replace: true }), 900)
  }

  function shake() {
    formRef.current?.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }],
      { duration: 380, easing: 'cubic-bezier(.36,.07,.19,.97)' }
    )
  }

  const switchMode = (m) => setParams(m === 'signup' ? { mode: 'signup' } : {}, { replace: true })
  const fillDemo = () => { setForm((f) => ({ ...f, username: 'demo', password: 'demo123' })); switchMode('signin') }
  const show_ = (k) => touched[k] && errs[k]
  const raw = (form.name.trim() || uname || '').split(/[ ._]/)[0]
  const first = raw ? raw[0].toUpperCase() + raw.slice(1) : ''

  return (
    <div className="lg">
      {/* ── left: the stage ── */}
      <aside className="lg-stage grain" aria-hidden="true">
        <Link to="/" className="lg-brand"><Mark size={20} /> Venvyora</Link>

        <div className="lg-hello">
          <p className="lg-time mono">
            {now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1>
            {greeting(now)}{first ? ',' : '.'}
            <span key={first} className="lg-name">{first ? <em>{first}.</em> : null}</span>
          </h1>
        </div>

        <div className={'lg-ledger' + (pwFocus ? ' is-private' : '')}>
          <div className="lg-ledger__head">
            <span>Millet bowl kitchen · survives three years</span>
            <strong className="num">69%</strong>
            <small>{pwFocus ? 'Hidden while you type your password' : 'Sample idea · 2,000 simulated futures'}</small>
          </div>
          <ul>
            {feed.map(({ k, r: [m, a] }) => (
              <li key={k}>
                <span className="num">{m}</span>
                <span className={a.startsWith('break') ? 'up' : a.startsWith('cash') ? 'down' : ''}>{a}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="lg-foot">Your ideas are stored with row-level security. Only your account can read them.</p>
      </aside>

      {/* ── right: the form ── */}
      <main className="lg-main">
        <Link to="/" className="lg-back"><ArrowLeft size={16} /> Back to home</Link>

        <div className="lg-card">
          <div className="lg-tabs" role="tablist" data-mode={mode}>
            <button role="tab" aria-selected={mode === 'signin'} onClick={() => switchMode('signin')}>Sign in</button>
            <button role="tab" aria-selected={mode === 'signup'} onClick={() => switchMode('signup')}>Create account</button>
            <i />
          </div>

          <header className="lg-head">
            <h2>{mode === 'signin' ? 'Welcome back' : 'Start with a username'}</h2>
            <p>{mode === 'signin' ? 'Sign in to keep testing your ideas.' : 'No email needed for the demo. Pick a username and a password.'}</p>
          </header>

          <form ref={formRef} onSubmit={submit} noValidate className="lg-form">
            {mode === 'signup' && (
              <Field label="Full name" error={show_('name') && errs.name}>
                <input autoComplete="name" placeholder="Hritik Sabarish" value={form.name} onChange={set('name')} onBlur={blur('name')} />
              </Field>
            )}

            <Field label="Username" error={show_('username') && errs.username} ok={mode === 'signup' && USER_RE.test(uname)}>
              <span className="lg-prefix">@</span>
              <input
                autoComplete="username" autoCapitalize="none" spellCheck="false" placeholder="yourname"
                value={form.username} onChange={set('username')} onBlur={blur('username')} autoFocus
              />
            </Field>

            <Field
              label="Password"
              error={show_('password') && errs.password}
              aside={mode === 'signin' ? <button type="button" className="lg-link" onClick={() => setError('Ask an admin to reset it in Supabase → Authentication.')}>Forgot?</button> : null}
            >
              <input
                type={show ? 'text' : 'password'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                placeholder={mode === 'signin' ? 'Your password' : 'At least 8 characters'}
                value={form.password} onChange={set('password')}
                onBlur={(e) => { blur('password')(e); setPwFocus(false) }}
                onFocus={() => setPwFocus(true)}
                onKeyDown={checkCaps} onKeyUp={checkCaps}
              />
              <button type="button" className="lg-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </Field>

            {caps && pwFocus && <p className="lg-caps">Caps Lock is on</p>}

            {mode === 'signup' && form.password && (
              <div className="lg-meter" data-score={pw.score}>
                <span><i /><i /><i /><i /></span>
                <small>{pw.label}</small>
              </div>
            )}

            {mode === 'signin' && (
              <label className="lg-check">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                <span><Check size={12} strokeWidth={3} /></span>
                Keep me signed in on this device
              </label>
            )}

            {error && <p className="lg-error" role="alert"><AlertCircle size={16} /> {error}</p>}

            <button className="lg-submit" data-status={status} disabled={status === 'loading' || status === 'success'}>
              {status === 'loading' && <><Loader2 size={18} className="lg-spin" /> {mode === 'signin' ? 'Signing in' : 'Creating account'}</>}
              {status === 'success' && <><Check size={18} /> {mode === 'signin' ? `Welcome back${first ? ', ' + first : ''}` : 'Account created'}</>}
              {(status === 'idle' || status === 'error') && <>{mode === 'signin' ? 'Sign in' : 'Create account'} <ArrowRight size={18} /></>}
            </button>
          </form>

          {demo && (
            <button type="button" className="lg-demo" onClick={fillDemo}>
              <span>Demo account</span>
              <code>demo</code> / <code>demo123</code>
              <em>Fill in</em>
            </button>
          )}
        </div>

        <p className="lg-switch">
          {mode === 'signin' ? 'New to Venvyora? ' : 'Already have an account? '}
          <button className="lg-link" onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}>
            {mode === 'signin' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </main>
    </div>
  )
}

function Field({ label, error, ok, aside, children }) {
  return (
    <label className={'lg-field' + (error ? ' has-error' : '') + (ok ? ' is-ok' : '')}>
      <span className="lg-label">{label}{aside}</span>
      <span className="lg-input">{children}{ok && !error && <Check size={16} className="lg-okmark" />}</span>
      <span className="lg-msg" aria-live="polite">{error || ''}</span>
    </label>
  )
}
