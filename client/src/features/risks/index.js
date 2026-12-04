import { lazy } from 'react'
import { Siren } from 'lucide-react'

export default {
  id: 'risks',
  path: 'risks',
  label: 'What kills you',
  icon: Siren,
  section: 'workspace',
  order: 40,
  page: lazy(() => import('./Risks.jsx')),
}
