import { lazy } from 'react'
import { ArrowLeftRight } from 'lucide-react'

export default {
  id: 'transactions',
  path: 'transactions',
  label: 'Transactions',
  icon: ArrowLeftRight,
  section: 'workspace',
  order: 30,
  page: lazy(() => import('./Transactions.jsx')),
}
