import { lazy } from 'react'
import { FileBarChart } from 'lucide-react'

export default {
  id: 'reports',
  path: 'reports',
  label: 'Investor report',
  icon: FileBarChart,
  section: 'workspace',
  order: 70,
  page: lazy(() => import('./Reports.jsx')),
}
