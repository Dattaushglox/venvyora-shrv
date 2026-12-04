import { lazy } from 'react'
import { Lightbulb } from 'lucide-react'

export default {
  id: 'idea',
  path: 'new',
  label: 'New idea',
  icon: Lightbulb,
  section: 'workspace',
  order: 5,
  nav: false,
  page: lazy(() => import('./NewIdea.jsx')),
}
