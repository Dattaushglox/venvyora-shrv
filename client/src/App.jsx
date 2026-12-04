import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Landing from './pages/landing/Landing.jsx'
import Login from './pages/Login.jsx'
import AppShell from './components/layout/AppShell.jsx'
import { FEATURES } from './features/registry.js'
import { TxProvider } from './lib/store.jsx'
import { VentureProvider } from './lib/venture.jsx'
import { useAuth } from './lib/auth.jsx'

function Protected({ children }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/app" element={<Protected><TxProvider><VentureProvider><AppShell /></VentureProvider></TxProvider></Protected>}>
        {/* every folder in src/features registers itself here */}
        {FEATURES.map(({ id, path, page: Page }) =>
          path ? <Route key={id} path={path} element={<Page />} /> : <Route key={id} index element={<Page />} />
        )}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
