import { lazy } from 'react'
import { Route } from 'lucide-react'

export default {
  id: 'strategies',
  path: 'strategies',
  label: 'Strategies',
  icon: Route,
  section: 'workspace',
  order: 35,
  page: lazy(() => import('./Strategies.jsx')),
}
