import { lazy } from 'react'
import { Sparkles } from 'lucide-react'

export default {
  disabled: true, // replaced by the AI Council; turn back on by deleting this line
  id: 'assistant',
  path: 'assistant',
  label: 'Advisor',
  icon: Sparkles,
  section: 'workspace',
  order: 60,
  page: lazy(() => import('./Assistant.jsx')),
}
