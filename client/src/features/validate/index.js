import { lazy } from 'react'
import { FlaskConical } from 'lucide-react'

export default {
  id: 'validate',
  path: 'validate',
  label: 'Validation',
  icon: FlaskConical,
  section: 'workspace',
  order: 50,
  page: lazy(() => import('./Validation.jsx')),
}
