import { lazy } from 'react'
import { Gavel } from 'lucide-react'

export default {
  id: 'council',
  path: 'council',
  label: 'AI Council',
  icon: Gavel,
  section: 'workspace',
  order: 55,
  page: lazy(() => import('./Council.jsx')),
}
