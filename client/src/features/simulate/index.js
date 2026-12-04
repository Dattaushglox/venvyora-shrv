import { lazy } from 'react'
import { SlidersHorizontal } from 'lucide-react'

export default {
  id: 'simulate',
  path: 'simulate',
  label: 'Simulator',
  icon: SlidersHorizontal,
  section: 'workspace',
  order: 30,
  page: lazy(() => import('./Simulator.jsx')),
}
