import { lazy } from 'react'
import { Activity } from 'lucide-react'

export default {
  id: 'status',
  path: 'settings',
  label: 'System status',
  icon: Activity,
  section: 'system',
  order: 900,
  page: lazy(() => import('./Status.jsx')),
}
