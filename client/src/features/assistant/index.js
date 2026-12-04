import { lazy } from 'react'
import { Sparkles } from 'lucide-react'

export default {
  id: 'assistant',
  path: 'assistant',
  label: 'Advisor',
  icon: Sparkles,
  section: 'workspace',
  order: 60,
  page: lazy(() => import('./Assistant.jsx')),
}
