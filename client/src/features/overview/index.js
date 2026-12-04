import { lazy } from 'react'
import { LayoutGrid } from 'lucide-react'

export default {
  // the dashboard is the app's home: path '' = /app
  id: 'overview',
  path: '',
  label: 'Overview',
  icon: LayoutGrid,
  section: 'workspace',
  order: 10,
  page: lazy(() => import('./Dashboard.jsx')),
}
