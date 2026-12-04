import { lazy } from 'react'
import { Sparkles } from 'lucide-react'

export default {
  id: 'assistant',
  path: 'assistant',
  label: 'Assistant',
  icon: Sparkles,
  section: 'workspace',
  order: 20,
  page: lazy(() => import('./Assistant.jsx')),
}
