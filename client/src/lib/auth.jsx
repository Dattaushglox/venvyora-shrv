import { createContext, useContext, useEffect, useState } from 'react'
import { supabase, isDemo } from './supabase.js'

/*
 * Username + password auth.
 * Supabase Auth is email-based, so a username maps to a stable synthetic email
 * (`<username>@users.venvyora.app`). The real username is kept in user_metadata.
 * If you'd rather use real emails, pass anything containing "@" and it's used as-is.
 *
 * DEMO mode (no Supabase env): accounts live in localStorage so the login flow
 * still works end-to-end for the demo. Seeded account: demo / demo123
 */
const AuthCtx = createContext(null)
const DOMAIN = 'users.venvyora.app'
const toEmail = (u) => (u.includes('@') ? u.trim() : `${u.trim().toLowerCase()}@${DOMAIN}`)

const LS_USERS = 'vy.demo.users'
const LS_SESSION = 'vy.demo.session'
const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const demoUsers = () => ({ demo: { password: 'demo123', full_name: 'Demo User' }, ...readJSON(LS_USERS, {}) })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (isDemo) {
      setUser(readJSON(LS_SESSION, null))
      setLoading(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null))
    return () => sub.subscription.unsubscribe()
  }, [])

  async function signIn(username, password) {
    if (isDemo) {
      await new Promise((r) => setTimeout(r, 650)) // feel like a real round-trip
      const u = demoUsers()[username.trim().toLowerCase()]
      if (!u || u.password !== password) return { error: { message: 'That username and password don’t match.' } }
      const session = { id: `demo-${username}`, email: toEmail(username), user_metadata: { username, full_name: u.full_name } }
      localStorage.setItem(LS_SESSION, JSON.stringify(session))
      setUser(session)
      return { error: null }
    }
    const { error } = await supabase.auth.signInWithPassword({ email: toEmail(username), password })
    return { error: error && { message: error.message === 'Invalid login credentials' ? 'That username and password don’t match.' : error.message } }
  }

  async function signUp(username, password, full_name) {
    if (isDemo) {
      await new Promise((r) => setTimeout(r, 650))
      const key = username.trim().toLowerCase()
      if (demoUsers()[key]) return { error: { message: 'That username is taken.' } }
      localStorage.setItem(LS_USERS, JSON.stringify({ ...readJSON(LS_USERS, {}), [key]: { password, full_name } }))
      return signIn(key, password)
    }
    const { error } = await supabase.auth.signUp({
      email: toEmail(username),
      password,
      options: { data: { username, full_name } },
    })
    return { error }
  }

  function signOut() {
    if (isDemo) { localStorage.removeItem(LS_SESSION); setUser(null); return }
    return supabase.auth.signOut()
  }

  const name = user?.user_metadata?.full_name || user?.user_metadata?.username || user?.email?.split('@')[0]
  return (
    <AuthCtx.Provider value={{ user, name, loading, demo: isDemo, signIn, signUp, signOut }}>
      {children}
    </AuthCtx.Provider>
  )
}

export const useAuth = () => useContext(AuthCtx)
