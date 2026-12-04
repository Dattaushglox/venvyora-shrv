import { lazy } from 'react'
import { ListChecks } from 'lucide-react'

export default {
  id: 'assumptions',
  path: 'assumptions',
  label: 'Assumptions',
  icon: ListChecks,
  section: 'workspace',
  order: 20,
  page: lazy(() => import('./Assumptions.jsx')),
}
