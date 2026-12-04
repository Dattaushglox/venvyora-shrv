// Some embedded viewers block browser storage. Fall back to memory so demo mode still works there.
try { localStorage.setItem('vy.t', '1'); localStorage.removeItem('vy.t') } catch {
  const mem = {}
  const store = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v) }, removeItem: (k) => { delete mem[k] }, clear: () => { for (const k in mem) delete mem[k] } }
  try { Object.defineProperty(window, 'localStorage', { value: store }) } catch { /* nothing else we can do */ }
}

import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import App from './App.jsx'
import { AuthProvider } from './lib/auth.jsx'
import './styles/index.css'

// HashRouter works on static hosting, Electron (file://) and Capacitor without server rewrites.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </HashRouter>
  </React.StrictMode>
)
